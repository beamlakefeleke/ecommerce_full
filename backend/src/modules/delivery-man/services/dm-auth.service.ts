import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { DriverEarningType, Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { StorageService } from '../../../core/storage/storage.service';
import { MessagingService } from '../../messaging/messaging.service';
import { IssueMeta, TokenService } from '../../auth/services/token.service';
import { DmLoginDto, DmRegisterDto } from '../dto/dm-auth.dto';

export interface DmUploads {
  image?: Express.Multer.File;
  identityImages?: Express.Multer.File[];
  documents?: { code: string; files: Express.Multer.File[] }[];
}

/**
 * Driver authentication and onboarding. Registration creates a `pending` DeliveryMan,
 * saves the profile photo (public) and ID/licence files (private), and opens an
 * ApprovalRequest. A driver can log in to see status but cannot go online or receive
 * offers until an admin approves (enforced on login + by the token/guard + the dispatch
 * search, which only queries approved drivers).
 */
@Injectable()
export class DmAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly storage: StorageService,
    private readonly messaging: MessagingService,
  ) {}

  async register(
    dto: DmRegisterDto,
    uploads: DmUploads,
  ): Promise<{ message: string }> {
    const phone = dto.phone.trim();
    const email = dto.email?.trim().toLowerCase() || null;

    const clash = await this.prisma.deliveryMan.findFirst({
      where: {
        OR: [{ phone }, ...(email ? [{ email }] : [])],
      },
    });
    if (clash) {
      throw new ConflictException({
        message: 'A driver with this phone or email already exists',
        errors: [{ code: 'phone', message: 'Account already exists' }],
      });
    }

    const image = uploads.image
      ? (await this.savePublic(uploads.image, 'drivers/photo'))
      : null;
    const identityImages = uploads.identityImages?.length
      ? await Promise.all(
          uploads.identityImages.map((f) =>
            this.storage.save({
              buffer: f.buffer,
              originalName: f.originalname,
              mimeType: f.mimetype,
              folder: 'drivers/identity',
              visibility: 'private',
            }),
          ),
        )
      : [];

    const vehicle = await this.prisma.dmVehicle.findUnique({
      where: { id: Number(dto.vehicle_id) },
    });

    await this.prisma.$transaction(async (tx) => {
      const driver = await tx.deliveryMan.create({
        data: {
          fName: dto.f_name,
          lName: dto.l_name ?? null,
          phone,
          email,
          password: await argon2.hash(dto.password, { type: argon2.argon2id }),
          image,
          identityType: dto.identity_type ?? null,
          identityNumber: dto.identity_number ?? null,
          identityImages: identityImages.map((s) => s.key),
          earning:
            dto.earning === 'salary'
              ? DriverEarningType.salary
              : DriverEarningType.freelance,
          zoneId: Number(dto.zone_id),
          dmVehicleId: vehicle?.id ?? null,
          status: 'pending',
          isOnline: false,
        },
      });

      // Attach uploaded KYC documents.
      for (const doc of uploads.documents ?? []) {
        const type = await tx.documentType.findUnique({
          where: { code: doc.code },
        });
        if (!type || !doc.files.length) continue;
        const stored = await Promise.all(
          doc.files.map((f) =>
            this.storage.save({
              buffer: f.buffer,
              originalName: f.originalname,
              mimeType: f.mimetype,
              folder: `drivers/${driver.id}/documents`,
              visibility: 'private',
            }),
          ),
        );
        await tx.deliveryManDocument.create({
          data: {
            deliveryManId: driver.id,
            documentTypeId: type.id,
            files: stored.map((s) => s.key),
            status: 'pending',
          },
        });
      }

      await tx.approvalRequest.create({
        data: {
          subjectType: 'delivery_man',
          subjectId: driver.id,
          deliveryManId: driver.id,
          requestedByType: 'delivery_man',
          requestedById: driver.id,
          status: 'pending',
          actions: {
            create: {
              action: 'submitted',
              actorType: 'delivery_man',
              actorId: driver.id,
            },
          },
        },
      });
    });

    await this.messaging.sendSms({
      phone,
      purpose: 'driver_registration_received',
      message:
        'Your addismart driver application was received. We will review it shortly.',
    });

    return {
      message:
        'Registration submitted. Your account will be reviewed before you can go online.',
    };
  }

  async login(dto: DmLoginDto, meta: IssueMeta): Promise<unknown> {
    const driver = await this.prisma.deliveryMan.findUnique({
      where: { phone: dto.phone.trim() },
    });
    if (!driver || driver.deletedAt) {
      throw new UnauthorizedException(this.badCreds());
    }
    const ok = await argon2.verify(driver.password, dto.password);
    if (!ok) throw new UnauthorizedException(this.badCreds());

    this.assertUsable(driver.status, driver.rejectionReason);

    await this.prisma.deliveryMan.update({
      where: { id: driver.id },
      data: {
        lastLoginAt: new Date(),
        ...(dto.fcm_token ? { cmFirebaseToken: dto.fcm_token } : {}),
      },
    });

    const tokens = await this.tokens.issueFor(
      driver.id,
      { type: 'delivery_man', phone: driver.phone },
      meta,
    );
    return {
      token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      delivery_man_id: driver.id,
      is_approved: driver.status === 'approved',
      zone_wise_topic: driver.zoneId ? `zone_${driver.zoneId}_delivery_man` : null,
    };
  }

  async getApprovalStatus(driverId: number): Promise<Record<string, unknown>> {
    const driver = await this.prisma.deliveryMan.findUnique({
      where: { id: driverId },
    });
    const documents = await this.prisma.deliveryManDocument.findMany({
      where: { deliveryManId: driverId },
      include: { documentType: true },
    });
    return {
      status: driver?.status,
      rejection_reason: driver?.rejectionReason,
      documents: documents.map((d) => ({
        id: d.id,
        type: d.documentType.name,
        code: d.documentType.code,
        status: d.status,
        rejection_reason: d.rejectionReason,
        expires_at: d.expiresAt,
      })),
    };
  }

  // ---- helpers ----

  private assertUsable(status: string, rejectionReason: string | null): void {
    if (status === 'approved') return;
    if (status === 'pending') {
      throw new ForbiddenException({
        message: 'Your account is awaiting approval',
        errors: [{ code: 'pending', message: 'Awaiting approval' }],
      });
    }
    if (status === 'rejected') {
      throw new ForbiddenException({
        message: rejectionReason ?? 'Your application was rejected',
        errors: [{ code: 'rejected', message: rejectionReason ?? 'Rejected' }],
      });
    }
    throw new ForbiddenException({
      message: 'Your account is suspended',
      errors: [{ code: 'suspended', message: 'Suspended' }],
    });
  }

  private async savePublic(file: Express.Multer.File, folder: string) {
    const saved = await this.storage.save({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      folder,
      visibility: 'public',
    });
    return saved.key;
  }

  private badCreds(): Prisma.InputJsonObject {
    return {
      message: 'Invalid phone or password',
      errors: [{ code: 'auth', message: 'Invalid credentials' }],
    };
  }
}
