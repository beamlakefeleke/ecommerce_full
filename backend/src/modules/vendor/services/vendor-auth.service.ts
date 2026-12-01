import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { StorageService } from '../../../core/storage/storage.service';
import { MessagingService } from '../../messaging/messaging.service';
import {
  IssueMeta,
  TokenService,
} from '../../auth/services/token.service';
import {
  VendorEmployeeLoginDto,
  VendorLoginDto,
  VendorRegisterDto,
} from '../dto/vendor-auth.dto';

export interface VendorUploads {
  logo?: Express.Multer.File;
  coverPhoto?: Express.Multer.File;
  storeImages?: Express.Multer.File[];
  documents?: { code: string; files: Express.Multer.File[] }[];
}

/**
 * Vendor authentication and onboarding. Registration creates a `pending` Vendor and an
 * inactive, unapproved Store, saves the uploaded files (logo/cover public; KYC private),
 * and opens an ApprovalRequest for admin staff. The vendor can log in to see status but
 * cannot sell until an admin approves (enforced on login and by the ActorGuard/token).
 */
@Injectable()
export class VendorAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly storage: StorageService,
    private readonly messaging: MessagingService,
  ) {}

  async register(
    dto: VendorRegisterDto,
    uploads: VendorUploads,
  ): Promise<{ message: string }> {
    const phone = dto.phone.trim();
    const email = dto.email.trim().toLowerCase();

    const clash = await this.prisma.vendor.findFirst({
      where: { OR: [{ phone }, { email }] },
    });
    if (clash) {
      throw new ConflictException({
        message: 'An account with this phone or email already exists',
        errors: [{ code: 'email', message: 'Account already exists' }],
      });
    }

    const moduleId = Number(dto.module_id);
    const zoneId = Number(dto.zone_id);
    const { name, address } = this.resolveNameAddress(dto);

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    // Save public branding images.
    const logo = uploads.logo
      ? await this.savePublic(uploads.logo, 'vendors/logo')
      : null;
    const cover = uploads.coverPhoto
      ? await this.savePublic(uploads.coverPhoto, 'vendors/cover')
      : null;
    const gallery = uploads.storeImages?.length
      ? await Promise.all(
          uploads.storeImages.map((f) => this.savePublic(f, 'vendors/gallery')),
        )
      : [];

    const vendorId = await this.prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.create({
        data: {
          fName: dto.f_name,
          lName: dto.l_name ?? null,
          phone,
          email,
          password: passwordHash,
          status: 'pending',
        },
      });

      const store = await tx.store.create({
        data: {
          name,
          address,
          phone,
          email,
          logo,
          coverPhoto: cover,
          gallery,
          latitude: dto.latitude,
          longitude: dto.longitude,
          tax: dto.tax ? Number(dto.tax) : 0,
          deliveryTime:
            dto.minimum_delivery_time && dto.maximum_delivery_time
              ? `${dto.minimum_delivery_time}-${dto.maximum_delivery_time} ${dto.delivery_time_type ?? 'min'}`
              : null,
          zoneId,
          moduleId,
          vendorId: vendor.id,
          active: false,
          approvalStatus: 'pending',
        },
      });

      // Persist KYC documents privately and link them.
      for (const doc of uploads.documents ?? []) {
        const type = await tx.documentType.findUnique({
          where: { code: doc.code },
        });
        if (!type) continue;
        const stored = await Promise.all(
          doc.files.map((f) =>
            this.storage.save({
              buffer: f.buffer,
              originalName: f.originalname,
              mimeType: f.mimetype,
              folder: `vendors/${vendor.id}/documents`,
              visibility: 'private',
            }),
          ),
        );
        await tx.vendorDocument.create({
          data: {
            vendorId: vendor.id,
            storeId: store.id,
            documentTypeId: type.id,
            files: stored.map((s) => s.key),
            status: 'pending',
          },
        });
      }

      await tx.approvalRequest.create({
        data: {
          subjectType: 'vendor',
          subjectId: vendor.id,
          vendorId: vendor.id,
          storeId: store.id,
          requestedByType: 'vendor',
          requestedById: vendor.id,
          status: 'pending',
          actions: {
            create: {
              action: 'submitted',
              actorType: 'vendor',
              actorId: vendor.id,
            },
          },
        },
      });

      return vendor.id;
    });

    await this.messaging.sendSms({
      phone,
      purpose: 'vendor_registration_received',
      message:
        'Your addismart store application was received. We will review it shortly.',
    });

    void vendorId;
    return {
      message:
        'Registration submitted. Your store will be reviewed by our team before it goes live.',
    };
  }

  async login(dto: VendorLoginDto, meta: IssueMeta): Promise<unknown> {
    const email = dto.email.trim().toLowerCase();
    const vendor = await this.prisma.vendor.findUnique({ where: { email } });
    if (!vendor || vendor.deletedAt) {
      throw new UnauthorizedException(this.badCreds());
    }
    const ok = await argon2.verify(vendor.password, dto.password);
    if (!ok) throw new UnauthorizedException(this.badCreds());

    this.assertUsable(vendor.status, vendor.rejectionReason);

    const store = await this.prisma.store.findFirst({
      where: { vendorId: vendor.id, deletedAt: null },
      orderBy: { id: 'asc' },
    });

    if (dto.fcm_token) {
      await this.prisma.vendor.update({
        where: { id: vendor.id },
        data: { cmFirebaseToken: dto.fcm_token, lastLoginAt: new Date() },
      });
    } else {
      await this.prisma.vendor.update({
        where: { id: vendor.id },
        data: { lastLoginAt: new Date() },
      });
    }

    const tokens = await this.tokens.issueFor(
      vendor.id,
      { type: 'vendor', phone: vendor.phone, storeId: store?.id },
      meta,
    );
    return {
      token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      vendor_id: vendor.id,
      store_id: store?.id ?? null,
      is_approved: vendor.status === 'approved',
    };
  }

  async employeeLogin(
    dto: VendorEmployeeLoginDto,
    meta: IssueMeta,
  ): Promise<unknown> {
    const employee = await this.prisma.vendorEmployee.findUnique({
      where: { phone: dto.phone.trim() },
    });
    if (!employee || employee.deletedAt || !employee.status) {
      throw new UnauthorizedException(this.badCreds());
    }
    const ok = await argon2.verify(employee.password, dto.password);
    if (!ok) throw new UnauthorizedException(this.badCreds());

    const vendor = await this.prisma.vendor.findUnique({
      where: { id: employee.vendorId },
    });
    if (!vendor || vendor.status !== 'approved') {
      throw new ForbiddenException({
        message: 'This store is not active',
        errors: [{ code: 'forbidden', message: 'Store not active' }],
      });
    }

    if (dto.fcm_token) {
      await this.prisma.vendorEmployee.update({
        where: { id: employee.id },
        data: { cmFirebaseToken: dto.fcm_token, lastLoginAt: new Date() },
      });
    }

    const tokens = await this.tokens.issueFor(
      employee.id,
      {
        type: 'vendor_employee',
        phone: employee.phone,
        vendorId: employee.vendorId,
        storeId: employee.storeId ?? undefined,
        roleId: employee.vendorRoleId ?? undefined,
      },
      meta,
    );
    return {
      token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      vendor_id: employee.vendorId,
      store_id: employee.storeId ?? null,
    };
  }

  async getApprovalStatus(vendorId: number): Promise<Record<string, unknown>> {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
    });
    if (!vendor) {
      throw new BadRequestException({
        message: 'Vendor not found',
        errors: [{ code: 'not_found', message: 'Vendor not found' }],
      });
    }
    const documents = await this.prisma.vendorDocument.findMany({
      where: { vendorId },
      include: { documentType: true },
    });
    return {
      status: vendor.status,
      rejection_reason: vendor.rejectionReason,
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
        message: 'Your store is awaiting approval',
        errors: [{ code: 'pending', message: 'Awaiting approval' }],
      });
    }
    if (status === 'rejected') {
      throw new ForbiddenException({
        message: rejectionReason ?? 'Your store application was rejected',
        errors: [{ code: 'rejected', message: rejectionReason ?? 'Rejected' }],
      });
    }
    throw new ForbiddenException({
      message: 'Your store account is suspended',
      errors: [{ code: 'suspended', message: 'Suspended' }],
    });
  }

  private resolveNameAddress(dto: VendorRegisterDto): {
    name: string;
    address: string | null;
  } {
    if (dto.name) return { name: dto.name, address: dto.address ?? null };
    // Parse the client's translations array for a name/address.
    if (dto.translations) {
      try {
        const arr = JSON.parse(dto.translations) as {
          key: string;
          value: string;
        }[];
        const name = arr.find((t) => t.key === 'name')?.value;
        const address = arr.find((t) => t.key === 'address')?.value;
        if (name) return { name, address: address ?? null };
      } catch {
        /* ignore */
      }
    }
    return { name: `${dto.f_name}'s store`, address: dto.address ?? null };
  }

  private async savePublic(
    file: Express.Multer.File,
    folder: string,
  ): Promise<string> {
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
      message: 'Invalid email or password',
      errors: [{ code: 'auth', message: 'Invalid credentials' }],
    };
  }
}
