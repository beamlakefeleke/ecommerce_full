import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Order, Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import {
  OrderStateService,
  OrderStatus,
} from '../../order/order-state.service';
import { orderToWire } from '../../order/order.serializer';

const CURRENT_STATUSES = ['pending', 'confirmed', 'processing', 'handover', 'picked_up'];
const COMPLETED_STATUSES = ['delivered', 'canceled', 'refunded', 'failed'];

/** Vendor status changes the state machine allows a vendor to make. */
const VENDOR_ALLOWED: OrderStatus[] = [
  'confirmed',
  'processing',
  'handover',
  'canceled',
];

/**
 * Vendor-side order management. A vendor sees and acts on orders of their own store only.
 * Status changes go through the shared OrderStateService (one timeline, one money model),
 * restricted to the transitions a vendor is allowed to perform.
 */
@Injectable()
export class VendorOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly state: OrderStateService,
  ) {}

  async current(storeId: number, offset: number): Promise<Record<string, unknown>> {
    return this.paginated(storeId, { in: CURRENT_STATUSES }, offset, 20);
  }

  async completed(storeId: number, offset: number): Promise<Record<string, unknown>> {
    return this.paginated(storeId, { in: COMPLETED_STATUSES }, offset, 20);
  }

  /** Orders grouped by step for the vendor order board (progress view). */
  async board(storeId: number): Promise<Record<string, unknown>> {
    const grouped = await this.prisma.order.groupBy({
      by: ['orderStatus'],
      where: { storeId },
      _count: { _all: true },
    });
    const counts: Record<string, number> = {};
    for (const g of grouped) counts[g.orderStatus] = g._count._all;
    return {
      counts,
      current: counts.pending ?? 0,
      preparing: (counts.confirmed ?? 0) + (counts.processing ?? 0),
      ready: counts.handover ?? 0,
      on_the_way: counts.picked_up ?? 0,
      delivered: counts.delivered ?? 0,
    };
  }

  async details(storeId: number, orderId: number): Promise<Record<string, unknown>> {
    const order = await this.ownOrder(storeId, orderId);
    const [details, history, deliveryMan] = await Promise.all([
      this.prisma.orderDetail.findMany({ where: { orderId } }),
      this.prisma.orderStatusHistory.findMany({
        where: { orderId },
        orderBy: { id: 'asc' },
      }),
      order.deliveryManId
        ? this.prisma.deliveryMan.findUnique({ where: { id: order.deliveryManId } })
        : null,
    ]);
    return {
      order: orderToWire(order, {
        deliveryMan,
        detailsCount: details.length,
      }),
      details: details.map((d) => ({
        id: d.id,
        item_id: d.itemId,
        price: Number(d.price),
        quantity: d.quantity,
        variant: d.variant,
        item_snapshot: d.itemSnapshot ?? null,
      })),
      timeline: history.map((h) => ({
        order_status: h.orderStatus,
        delivery_status: h.deliveryStatus,
        by: h.actorType,
        note: h.note,
        created_at: h.createdAt,
      })),
    };
  }

  async updateStatus(
    storeId: number,
    actorId: number,
    actorType: 'vendor' | 'vendor_employee',
    orderId: number,
    status: string,
    processingTimeMinutes?: number,
  ): Promise<{ message: string }> {
    await this.ownOrder(storeId, orderId);
    if (!VENDOR_ALLOWED.includes(status as OrderStatus)) {
      throw new ForbiddenException({
        message: 'A store cannot set this status',
        errors: [{ code: 'order_status', message: 'Not allowed' }],
      });
    }
    await this.state.transition(orderId, status as OrderStatus, {
      type: actorType,
      id: actorId,
    }, { processingTimeMinutes });
    return { message: 'Order updated' };
  }

  // ---- helpers ----

  private async paginated(
    storeId: number,
    statuses: Prisma.StringFilter,
    offset: number,
    limit: number,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.OrderWhereInput = { storeId, orderStatus: statuses };
    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    const counts = await this.detailCounts(orders);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      orders: orders.map((o) =>
        orderToWire(o, { detailsCount: counts.get(o.id) ?? 0 }),
      ),
    };
  }

  private async detailCounts(orders: Order[]): Promise<Map<number, number>> {
    if (!orders.length) return new Map();
    const grouped = await this.prisma.orderDetail.groupBy({
      by: ['orderId'],
      where: { orderId: { in: orders.map((o) => o.id) } },
      _count: { _all: true },
    });
    return new Map(grouped.map((g) => [g.orderId, g._count._all]));
  }

  private async ownOrder(storeId: number, orderId: number): Promise<Order> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.storeId !== storeId) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    return order;
  }
}
