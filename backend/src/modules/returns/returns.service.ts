import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReturnRequest } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { CreateReturnDto } from './dto/create-return.dto';

/**
 * Customer product returns. A return is allowed only when:
 *   - the order is delivered and belongs to the customer,
 *   - the order's module (or the item's category) allows returns, and
 *   - it is still inside the return window (days after delivery).
 *
 * The refund is issued by admin staff later (admin finance); this module records the
 * request and lets the customer see its status.
 */
@Injectable()
export class ReturnsService {
  constructor(private readonly prisma: PrismaService) {}

  private toWire(r: ReturnRequest): Record<string, unknown> {
    return {
      id: r.id,
      order_id: r.orderId,
      order_detail_id: r.orderDetailId,
      quantity: r.quantity,
      reason: r.reason,
      note: r.note,
      images: r.images ?? [],
      status: r.status,
      refund_amount: Number(r.refundAmount),
      refund_method: r.refundMethod,
      rejection_reason: r.rejectionReason,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    };
  }

  async list(customerId: number): Promise<unknown[]> {
    const rows = await this.prisma.returnRequest.findMany({
      where: { customerId },
      orderBy: { id: 'desc' },
    });
    return rows.map((r) => this.toWire(r));
  }

  async create(
    customerId: number,
    dto: CreateReturnDto,
    images: string[],
  ): Promise<{ message: string; return_id: number }> {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.order_id, customerId },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    if (order.orderStatus !== 'delivered' || !order.deliveredAt) {
      throw new BadRequestException({
        message: 'Only delivered orders can be returned',
        errors: [{ code: 'order', message: 'Order is not delivered' }],
      });
    }

    await this.assertReturnable(order.moduleId, dto.order_detail_id, order.deliveredAt);

    // Prevent duplicate open requests for the same line.
    const existing = await this.prisma.returnRequest.findFirst({
      where: {
        orderId: dto.order_id,
        orderDetailId: dto.order_detail_id ?? null,
        status: { in: ['requested', 'approved', 'picked_up', 'received'] },
      },
    });
    if (existing) {
      throw new BadRequestException({
        message: 'A return for this item is already in progress',
        errors: [{ code: 'return', message: 'Return already in progress' }],
      });
    }

    const created = await this.prisma.returnRequest.create({
      data: {
        orderId: dto.order_id,
        orderDetailId: dto.order_detail_id ?? null,
        customerId,
        quantity: dto.quantity ?? 1,
        reason: dto.reason,
        note: dto.note ?? null,
        images,
        status: 'requested',
      },
    });
    return { message: 'Return request submitted', return_id: created.id };
  }

  async cancel(
    customerId: number,
    returnId: number,
  ): Promise<{ message: string }> {
    const row = await this.prisma.returnRequest.findFirst({
      where: { id: returnId, customerId },
    });
    if (!row) {
      throw new NotFoundException({
        message: 'Return request not found',
        errors: [{ code: 'not_found', message: 'Return request not found' }],
      });
    }
    if (row.status !== 'requested') {
      throw new BadRequestException({
        message: 'This return can no longer be cancelled',
        errors: [{ code: 'return', message: 'Cannot cancel' }],
      });
    }
    await this.prisma.returnRequest.update({
      where: { id: returnId },
      data: { status: 'canceled' },
    });
    return { message: 'Return request cancelled' };
  }

  /**
   * Checks the return policy: the module must allow returns and the return window
   * (module.returnDays, or the item's category returnDays if set) must not have passed.
   */
  private async assertReturnable(
    moduleId: number | null,
    orderDetailId: number | undefined,
    deliveredAt: Date,
  ): Promise<void> {
    let returnDays = 0;
    if (moduleId != null) {
      const module = await this.prisma.module.findUnique({
        where: { id: moduleId },
        select: { supportsReturns: true, returnDays: true },
      });
      if (!module || !module.supportsReturns) {
        throw new BadRequestException({
          message: 'Returns are not available for this order',
          errors: [{ code: 'return', message: 'Returns not available' }],
        });
      }
      returnDays = module.returnDays;
    }

    // An item-level / category-level window overrides the module default when present.
    if (orderDetailId) {
      const detail = await this.prisma.orderDetail.findUnique({
        where: { id: orderDetailId },
        select: { itemId: true },
      });
      if (detail?.itemId) {
        const item = await this.prisma.item.findUnique({
          where: { id: detail.itemId },
          select: { returnDays: true, categoryId: true },
        });
        if (item?.returnDays != null) {
          returnDays = item.returnDays;
        } else if (item?.categoryId) {
          const category = await this.prisma.category.findUnique({
            where: { id: item.categoryId },
            select: { returnDays: true },
          });
          if (category?.returnDays != null) returnDays = category.returnDays;
        }
      }
    }

    if (returnDays <= 0) {
      throw new BadRequestException({
        message: 'Returns are not available for this item',
        errors: [{ code: 'return', message: 'Returns not available' }],
      });
    }
    const deadline = new Date(deliveredAt);
    deadline.setDate(deadline.getDate() + returnDays);
    if (new Date() > deadline) {
      throw new BadRequestException({
        message: `The return window of ${returnDays} day(s) has passed`,
        errors: [{ code: 'return', message: 'Return window passed' }],
      });
    }
  }
}
