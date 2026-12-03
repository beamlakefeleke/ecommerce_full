import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';

/**
 * Admin moderation + support: customer-reported listings, review moderation (hide), the
 * permanent delete of a trashed item (admin only), and support tickets. Permanent delete
 * removes the item's images from storage via the vendor-item path's soft-delete contract;
 * here we only hard-delete, keeping order history intact through the order-line snapshot.
 */
@Injectable()
export class AdminModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  // ---- reported listings ----

  async listReports(
    status: string | undefined,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ProductReportWhereInput = status
      ? { status: status as never }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.productReport.count({ where }),
      this.prisma.productReport.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: rows.map((r) => ({
        id: r.id,
        item_id: r.itemId,
        store_id: r.storeId,
        reason: r.reason,
        description: r.description,
        status: r.status,
        created_at: r.createdAt,
      })),
    };
  }

  async resolveReport(
    adminId: number,
    id: number,
    action: 'dismiss' | 'hide_item' | 'action_taken',
    resolution?: string,
  ): Promise<{ message: string }> {
    const report = await this.prisma.productReport.findUnique({ where: { id } });
    if (!report) {
      throw new NotFoundException({
        message: 'Report not found',
        errors: [{ code: 'not_found', message: 'Report not found' }],
      });
    }
    if (action === 'hide_item' && report.itemId) {
      await this.prisma.item.update({
        where: { id: report.itemId },
        data: { status: false },
      });
    }
    await this.prisma.productReport.update({
      where: { id },
      data: {
        status: action === 'dismiss' ? 'dismissed' : 'action_taken',
        resolution: resolution ?? null,
        handledById: adminId,
        handledAt: new Date(),
      },
    });
    await this.audit.record({
      adminId,
      action: `report.${action}`,
      subjectType: 'product_report',
      subjectId: id,
    });
    return { message: 'Report resolved' };
  }

  async hideReview(
    adminId: number,
    reviewId: number,
    hidden: boolean,
  ): Promise<{ message: string }> {
    await this.prisma.review.update({
      where: { id: reviewId },
      data: { isHidden: hidden },
    });
    await this.audit.record({
      adminId,
      action: hidden ? 'review.hide' : 'review.unhide',
      subjectType: 'review',
      subjectId: reviewId,
    });
    return { message: hidden ? 'Review hidden' : 'Review restored' };
  }

  /** Permanent delete of a trashed item (admin only). Order history survives via snapshot. */
  async permanentlyDeleteItem(
    adminId: number,
    itemId: number,
  ): Promise<{ message: string }> {
    const item = await this.prisma.item.findUnique({ where: { id: itemId } });
    if (!item) {
      throw new NotFoundException({
        message: 'Item not found',
        errors: [{ code: 'not_found', message: 'Item not found' }],
      });
    }
    await this.prisma.item.delete({ where: { id: itemId } });
    await this.audit.record({
      adminId,
      action: 'item.force_delete',
      subjectType: 'item',
      subjectId: itemId,
      before: { name: item.name, store_id: item.storeId },
    });
    return { message: 'Item permanently deleted' };
  }

  /** All items across stores, filterable by approval status, store, search and trash. */
  async listItems(
    filter: {
      approvalStatus?: string;
      storeId?: number;
      search?: string;
      trash?: boolean;
    },
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ItemWhereInput = {
      ...(filter.trash ? { deletedAt: { not: null } } : { deletedAt: null }),
      ...(filter.approvalStatus
        ? { approvalStatus: filter.approvalStatus as never }
        : {}),
      ...(filter.storeId ? { storeId: filter.storeId } : {}),
      ...(filter.search
        ? {
            OR: [
              { name: { contains: filter.search, mode: 'insensitive' } },
              { storeName: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
        include: { store: { select: { id: true, name: true } } },
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: rows.map((i) => ({
        id: i.id,
        name: i.name,
        image: i.image,
        price: Number(i.price),
        discount: Number(i.discount),
        stock: i.stock,
        low_stock: i.lowStockThreshold != null && i.stock <= i.lowStockThreshold,
        status: i.status,
        approval_status: i.approvalStatus,
        is_draft: i.isDraft,
        in_trash: i.deletedAt != null,
        store: i.store ? { id: i.store.id, name: i.store.name } : null,
        created_at: i.createdAt,
      })),
    };
  }

  /** Counts by approval / stock / trash — drives the products status board. */
  async itemStatusSummary(): Promise<Record<string, number>> {
    const [pending, approved, rejected, drafts, trash, outOfStock, active] =
      await Promise.all([
        this.prisma.item.count({ where: { approvalStatus: 'pending', deletedAt: null } }),
        this.prisma.item.count({ where: { approvalStatus: 'approved', deletedAt: null } }),
        this.prisma.item.count({ where: { approvalStatus: 'rejected', deletedAt: null } }),
        this.prisma.item.count({ where: { isDraft: true, deletedAt: null } }),
        this.prisma.item.count({ where: { deletedAt: { not: null } } }),
        this.prisma.item.count({ where: { stock: { lte: 0 }, deletedAt: null } }),
        this.prisma.item.count({ where: { status: true, deletedAt: null } }),
      ]);
    return { pending, approved, rejected, drafts, trash, out_of_stock: outOfStock, active };
  }

  /** Restore an item the vendor moved to trash. */
  async restoreItem(
    adminId: number,
    itemId: number,
  ): Promise<{ message: string }> {
    const item = await this.prisma.item.findUnique({ where: { id: itemId } });
    if (!item) {
      throw new NotFoundException({
        message: 'Item not found',
        errors: [{ code: 'not_found', message: 'Item not found' }],
      });
    }
    await this.prisma.item.update({
      where: { id: itemId },
      data: { deletedAt: null, deletedByType: null },
    });
    await this.audit.record({
      adminId,
      action: 'item.restore',
      subjectType: 'item',
      subjectId: itemId,
    });
    return { message: 'Item restored' };
  }

  // ---- support tickets ----

  async listTickets(
    status: string | undefined,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.SupportTicketWhereInput = status
      ? { status: status as never }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: rows.map((t) => ({
        id: t.id,
        ticket_number: t.ticketNumber,
        opener_type: t.openerType,
        type: t.type,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        order_id: t.orderId,
        created_at: t.createdAt,
      })),
    };
  }

  async ticketDetail(id: number): Promise<Record<string, unknown>> {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: { messages: { orderBy: { id: 'asc' } } },
    });
    if (!ticket) {
      throw new NotFoundException({
        message: 'Ticket not found',
        errors: [{ code: 'not_found', message: 'Ticket not found' }],
      });
    }
    return {
      id: ticket.id,
      ticket_number: ticket.ticketNumber,
      subject: ticket.subject,
      type: ticket.type,
      status: ticket.status,
      priority: ticket.priority,
      messages: ticket.messages.map((m) => ({
        id: m.id,
        sender_type: m.senderType,
        message: m.message,
        attachments: m.attachments,
        is_internal: m.isInternal,
        created_at: m.createdAt,
      })),
    };
  }

  async replyToTicket(
    adminId: number,
    ticketId: number,
    message: string,
    isInternal: boolean,
  ): Promise<{ message: string }> {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) {
      throw new NotFoundException({
        message: 'Ticket not found',
        errors: [{ code: 'not_found', message: 'Ticket not found' }],
      });
    }
    await this.prisma.supportTicketMessage.create({
      data: {
        ticketId,
        senderType: 'admin',
        senderId: adminId,
        message,
        isInternal,
      },
    });
    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: isInternal ? ticket.status : 'waiting_reply',
        assignedAdminId: adminId,
      },
    });
    return { message: 'Reply added' };
  }

  async setTicketStatus(
    adminId: number,
    ticketId: number,
    status: string,
  ): Promise<{ message: string }> {
    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: status as never,
        ...(status === 'closed' ? { closedAt: new Date() } : {}),
      },
    });
    await this.audit.record({
      adminId,
      action: 'support.status',
      subjectType: 'support_ticket',
      subjectId: ticketId,
      after: { status },
    });
    return { message: 'Ticket updated' };
  }
}
