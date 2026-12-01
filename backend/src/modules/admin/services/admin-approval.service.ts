import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalRequest,
  ApprovalSubjectType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { StorageService } from '../../../core/storage/storage.service';
import { MessagingService } from '../../messaging/messaging.service';
import { AdminAuditService } from './admin-audit.service';

/**
 * The single admin approval queue. Handles vendors, drivers, items and paid ads with the
 * same three decisions: approve, reject (with reason), or request more documents. On
 * approval the subject is activated (store goes live, driver can go online, item is
 * published, ad enters its live window). Every decision is audited and the applicant is
 * notified by SMS + push.
 *
 * KYC documents attached to a vendor/driver request are exposed to the reviewer as
 * short-lived signed links (never public URLs), via StorageService.signedPrivatePath.
 */
@Injectable()
export class AdminApprovalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly messaging: MessagingService,
    private readonly audit: AdminAuditService,
  ) {}

  async queue(
    subjectType: ApprovalSubjectType | undefined,
    status: string,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ApprovalRequestWhereInput = {
      ...(subjectType ? { subjectType } : {}),
      status: status as never,
    };
    const [total, rows] = await Promise.all([
      this.prisma.approvalRequest.count({ where }),
      this.prisma.approvalRequest.findMany({
        where,
        orderBy: { submittedAt: 'asc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: await Promise.all(rows.map((r) => this.summary(r))),
    };
  }

  /** Full detail of one request, including signed document links for reviewers. */
  async detail(requestId: number): Promise<Record<string, unknown>> {
    const request = await this.prisma.approvalRequest.findUnique({
      where: { id: requestId },
      include: { actions: { orderBy: { id: 'asc' } } },
    });
    if (!request) {
      throw new NotFoundException({
        message: 'Request not found',
        errors: [{ code: 'not_found', message: 'Request not found' }],
      });
    }
    const subject = await this.loadSubject(request);
    const documents = await this.loadDocuments(request);
    return {
      id: request.id,
      subject_type: request.subjectType,
      subject_id: request.subjectId,
      status: request.status,
      decision_reason: request.decisionReason,
      payload: request.payload,
      submitted_at: request.submittedAt,
      subject,
      documents,
      history: request.actions.map((a) => ({
        action: a.action,
        by: a.actorType,
        note: a.note,
        created_at: a.createdAt,
      })),
    };
  }

  async approve(
    requestId: number,
    adminId: number,
    note: string | undefined,
  ): Promise<{ message: string }> {
    const request = await this.getPending(requestId);
    await this.prisma.$transaction(async (tx) => {
      await this.activateSubject(tx, request, adminId);
      await tx.approvalRequest.update({
        where: { id: requestId },
        data: {
          status: 'approved',
          reviewedById: adminId,
          reviewedAt: new Date(),
          actions: {
            create: { action: 'approved', actorType: 'admin', actorId: adminId, note },
          },
        },
      });
    });
    await this.notify(request, 'approved', note);
    await this.audit.record({
      adminId,
      action: `approve.${request.subjectType}`,
      subjectType: request.subjectType,
      subjectId: request.subjectId,
    });
    return { message: 'Approved' };
  }

  async reject(
    requestId: number,
    adminId: number,
    reason: string,
  ): Promise<{ message: string }> {
    const request = await this.getPending(requestId);
    await this.prisma.$transaction(async (tx) => {
      await this.rejectSubject(tx, request, reason);
      await tx.approvalRequest.update({
        where: { id: requestId },
        data: {
          status: 'rejected',
          decisionReason: reason,
          reviewedById: adminId,
          reviewedAt: new Date(),
          actions: {
            create: {
              action: 'rejected',
              actorType: 'admin',
              actorId: adminId,
              note: reason,
            },
          },
        },
      });
    });
    await this.notify(request, 'rejected', reason);
    await this.audit.record({
      adminId,
      action: `reject.${request.subjectType}`,
      subjectType: request.subjectType,
      subjectId: request.subjectId,
    });
    return { message: 'Rejected' };
  }

  async requestMoreInfo(
    requestId: number,
    adminId: number,
    note: string,
  ): Promise<{ message: string }> {
    const request = await this.getPending(requestId);
    await this.prisma.approvalRequest.update({
      where: { id: requestId },
      data: {
        status: 'more_info_requested',
        decisionReason: note,
        reviewedById: adminId,
        reviewedAt: new Date(),
        actions: {
          create: {
            action: 'more_info_requested',
            actorType: 'admin',
            actorId: adminId,
            note,
          },
        },
      },
    });
    await this.notify(request, 'more_info', note);
    return { message: 'More information requested' };
  }

  // ---- subject activation / rejection ----

  private async activateSubject(
    tx: Prisma.TransactionClient,
    request: ApprovalRequest,
    adminId: number,
  ): Promise<void> {
    switch (request.subjectType) {
      case 'vendor': {
        await tx.vendor.update({
          where: { id: request.subjectId },
          data: { status: 'approved', approvedById: adminId, approvedAt: new Date() },
        });
        if (request.storeId) {
          await tx.store.update({
            where: { id: request.storeId },
            data: {
              approvalStatus: 'approved',
              active: true,
              approvedById: adminId,
              approvedAt: new Date(),
            },
          });
        }
        await tx.vendorDocument.updateMany({
          where: { vendorId: request.subjectId, status: 'pending' },
          data: { status: 'approved', reviewedById: adminId, reviewedAt: new Date() },
        });
        break;
      }
      case 'delivery_man': {
        await tx.deliveryMan.update({
          where: { id: request.subjectId },
          data: { status: 'approved', approvedById: adminId, approvedAt: new Date() },
        });
        await tx.deliveryManDocument.updateMany({
          where: { deliveryManId: request.subjectId, status: 'pending' },
          data: { status: 'approved', reviewedById: adminId, reviewedAt: new Date() },
        });
        break;
      }
      case 'item': {
        await tx.item.update({
          where: { id: request.subjectId },
          data: { approvalStatus: 'approved', rejectionReason: null },
        });
        break;
      }
      case 'ad_purchase': {
        // Approve: activate the ad window and create the sponsored banner.
        const ad = await tx.adPurchase.update({
          where: { id: request.subjectId },
          data: { status: 'approved', reviewedById: adminId, reviewedAt: new Date() },
        });
        if (ad.kind === 'banner') {
          await tx.banner.create({
            data: {
              title: ad.title,
              type: 'store_wise',
              image: ad.image,
              moduleId: ad.moduleId,
              zoneId: ad.zoneId,
              storeId: ad.storeId,
              itemId: ad.itemId,
              isSponsored: true,
              placementCode: null,
              startsAt: ad.startDate,
              endsAt: ad.endDate,
              adPurchaseId: ad.id,
              status: true,
            },
          });
        }
        break;
      }
      case 'store_change': {
        // Apply the proposed changes stored in payload to the live store.
        if (request.storeId && request.payload) {
          await tx.store.update({
            where: { id: request.storeId },
            data: request.payload as Prisma.StoreUpdateInput,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  private async rejectSubject(
    tx: Prisma.TransactionClient,
    request: ApprovalRequest,
    reason: string,
  ): Promise<void> {
    switch (request.subjectType) {
      case 'vendor':
        await tx.vendor.update({
          where: { id: request.subjectId },
          data: { status: 'rejected', rejectionReason: reason },
        });
        break;
      case 'delivery_man':
        await tx.deliveryMan.update({
          where: { id: request.subjectId },
          data: { status: 'rejected', rejectionReason: reason },
        });
        break;
      case 'item':
        await tx.item.update({
          where: { id: request.subjectId },
          data: { approvalStatus: 'rejected', rejectionReason: reason, status: false },
        });
        break;
      case 'ad_purchase': {
        // Reject + refund any wallet payment back to the vendor.
        const ad = await tx.adPurchase.findUnique({
          where: { id: request.subjectId },
        });
        if (ad) {
          await tx.adPurchase.update({
            where: { id: ad.id },
            data: { status: 'rejected', rejectionReason: reason },
          });
          if (ad.paymentStatus === 'paid' && ad.paymentMethod === 'wallet') {
            const amount = Number(ad.totalAmount);
            const wallet = await tx.vendorWallet.findUnique({
              where: { vendorId: ad.vendorId },
            });
            const balance = wallet ? Number(wallet.balance) : 0;
            await tx.vendorWallet.update({
              where: { vendorId: ad.vendorId },
              data: { balance: { increment: new Prisma.Decimal(amount) } },
            });
            await tx.partnerWalletTransaction.create({
              data: {
                ownerType: 'vendor',
                vendorId: ad.vendorId,
                type: 'ad_refund',
                credit: new Prisma.Decimal(amount),
                balance: new Prisma.Decimal(balance + amount),
                adPurchaseId: ad.id,
                reference: `ad_refund_${ad.id}`,
              },
            });
          }
        }
        break;
      }
      default:
        break;
    }
  }

  // ---- helpers ----

  private async getPending(requestId: number): Promise<ApprovalRequest> {
    const request = await this.prisma.approvalRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException({
        message: 'Request not found',
        errors: [{ code: 'not_found', message: 'Request not found' }],
      });
    }
    if (!['pending', 'more_info_requested'].includes(request.status)) {
      throw new BadRequestException({
        message: 'This request has already been decided',
        errors: [{ code: 'approval', message: 'Already decided' }],
      });
    }
    return request;
  }

  private async summary(r: ApprovalRequest): Promise<Record<string, unknown>> {
    const subject = await this.loadSubject(r);
    return {
      id: r.id,
      subject_type: r.subjectType,
      subject_id: r.subjectId,
      status: r.status,
      submitted_at: r.submittedAt,
      subject,
    };
  }

  private async loadSubject(
    r: ApprovalRequest,
  ): Promise<Record<string, unknown> | null> {
    switch (r.subjectType) {
      case 'vendor':
      case 'store_change': {
        const vendor = r.vendorId
          ? await this.prisma.vendor.findUnique({ where: { id: r.vendorId } })
          : null;
        const store = r.storeId
          ? await this.prisma.store.findUnique({ where: { id: r.storeId } })
          : null;
        return vendor
          ? {
              name: store?.name ?? `${vendor.fName}'s store`,
              owner: `${vendor.fName} ${vendor.lName ?? ''}`.trim(),
              phone: vendor.phone,
              email: vendor.email,
              store_id: store?.id,
            }
          : null;
      }
      case 'delivery_man': {
        const dm = r.deliveryManId
          ? await this.prisma.deliveryMan.findUnique({ where: { id: r.deliveryManId } })
          : null;
        return dm
          ? {
              name: `${dm.fName} ${dm.lName ?? ''}`.trim(),
              phone: dm.phone,
              vehicle_id: dm.dmVehicleId,
              zone_id: dm.zoneId,
            }
          : null;
      }
      case 'item': {
        const item = await this.prisma.item.findUnique({
          where: { id: r.subjectId },
          select: { name: true, image: true, price: true, storeId: true },
        });
        return item
          ? {
              name: item.name,
              image: item.image,
              price: Number(item.price),
              store_id: item.storeId,
            }
          : null;
      }
      case 'ad_purchase': {
        const ad = await this.prisma.adPurchase.findUnique({
          where: { id: r.subjectId },
        });
        return ad
          ? {
              title: ad.title,
              image: ad.image,
              start_date: ad.startDate,
              end_date: ad.endDate,
              total_amount: Number(ad.totalAmount),
              payment_status: ad.paymentStatus,
            }
          : null;
      }
      default:
        return null;
    }
  }

  private async loadDocuments(r: ApprovalRequest): Promise<unknown[]> {
    if (r.subjectType === 'vendor' && r.vendorId) {
      const docs = await this.prisma.vendorDocument.findMany({
        where: { vendorId: r.vendorId },
        include: { documentType: true },
      });
      return docs.map((d) => this.docToWire(d.documentType.name, d.files, d.status, d.expiresAt));
    }
    if (r.subjectType === 'delivery_man' && r.deliveryManId) {
      const docs = await this.prisma.deliveryManDocument.findMany({
        where: { deliveryManId: r.deliveryManId },
        include: { documentType: true },
      });
      return docs.map((d) => this.docToWire(d.documentType.name, d.files, d.status, d.expiresAt));
    }
    return [];
  }

  private docToWire(
    name: string,
    keys: string[],
    status: string,
    expiresAt: Date | null,
  ): Record<string, unknown> {
    return {
      type: name,
      status,
      expires_at: expiresAt,
      // Short-lived signed links so staff can view private KYC files securely.
      files: keys.map((k) => this.storage.signedPrivatePath(k)),
    };
  }

  private async notify(
    request: ApprovalRequest,
    outcome: 'approved' | 'rejected' | 'more_info',
    note?: string,
  ): Promise<void> {
    const messages = {
      approved: {
        vendor: 'Your addismart store has been approved. You can start selling now.',
        delivery_man: 'Your addismart driver account has been approved. You can go online now.',
      },
      rejected: {
        vendor: `Your addismart store application was rejected. ${note ?? ''}`.trim(),
        delivery_man: `Your addismart driver application was rejected. ${note ?? ''}`.trim(),
      },
      more_info: {
        vendor: `Your addismart store application needs more documents. ${note ?? ''}`.trim(),
        delivery_man: `Your addismart driver application needs more documents. ${note ?? ''}`.trim(),
      },
    };

    if (request.subjectType === 'vendor' && request.vendorId) {
      const vendor = await this.prisma.vendor.findUnique({
        where: { id: request.vendorId },
      });
      if (vendor) {
        await this.messaging.sendSms({
          phone: vendor.phone,
          purpose: `vendor_${outcome}`,
          message: messages[outcome].vendor,
        });
        if (vendor.cmFirebaseToken) {
          await this.messaging.sendPush({
            token: vendor.cmFirebaseToken,
            title: 'addismart',
            body: messages[outcome].vendor,
            actorType: 'vendor',
            actorId: vendor.id,
          });
        }
      }
    } else if (request.subjectType === 'delivery_man' && request.deliveryManId) {
      const dm = await this.prisma.deliveryMan.findUnique({
        where: { id: request.deliveryManId },
      });
      if (dm) {
        await this.messaging.sendSms({
          phone: dm.phone,
          purpose: `driver_${outcome}`,
          message: messages[outcome].delivery_man,
        });
        if (dm.cmFirebaseToken) {
          await this.messaging.sendPush({
            token: dm.cmFirebaseToken,
            title: 'addismart',
            body: messages[outcome].delivery_man,
            actorType: 'delivery_man',
            actorId: dm.id,
          });
        }
      }
    }
  }
}
