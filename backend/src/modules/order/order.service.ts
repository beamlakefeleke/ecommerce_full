import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Order, OrderDetail, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { itemToWire } from '../item/item.serializer';
import { storeToWire } from '../store/store.serializer';
import { orderToWire } from './order.serializer';

export interface OrderOwner {
  customerId?: number;
  guestId?: string;
}

const RUNNING_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'handover',
  'picked_up',
];

/**
 * Order business logic. Reproduces the Flutter order data source:
 *   GET  /customer/order/running-orders  -> PaginatedOrderModel
 *   GET  /customer/order/list            -> PaginatedOrderModel (history)
 *   GET  /customer/order/details         -> OrderDetailsModel[]
 *   GET  /customer/order/track           -> OrderModel
 *   GET  /customer/order/cancellation-reasons -> { reasons: [...] }
 *   GET  /customer/order/refund-reasons  -> { refund_reasons: [...] }
 *   POST /customer/order/refund-request  -> { message }
 *   PUT  /customer/order/cancel          -> { message }
 *   PUT  /customer/order/payment-method  -> { message } (switch to COD)
 */
@Injectable()
export class OrderService {
  constructor(private readonly prisma: PrismaService) {}

  private ownerWhere(owner: OrderOwner): Prisma.OrderWhereInput {
    if (owner.customerId) return { customerId: owner.customerId };
    if (owner.guestId) return { guestId: owner.guestId };
    throw new BadRequestException({
      message: 'Missing authentication or guest_id',
      errors: [{ code: 'auth', message: 'Login or supply guest_id' }],
    });
  }

  /**
   * Builds the full OrderModel wire for a set of orders, batch-loading the embedded
   * store, delivery man and line-item count so there is no N+1 query. Uses the shared
   * order.serializer (fixes B1: all money keys present and numeric).
   */
  private async serializeOrders(
    orders: Order[],
  ): Promise<Record<string, unknown>[]> {
    if (orders.length === 0) return [];

    const storeIds = [
      ...new Set(orders.map((o) => o.storeId).filter((v): v is number => v != null)),
    ];
    const dmIds = [
      ...new Set(
        orders.map((o) => o.deliveryManId).filter((v): v is number => v != null),
      ),
    ];
    const orderIds = orders.map((o) => o.id);

    const [stores, deliveryMen, grouped] = await Promise.all([
      storeIds.length
        ? this.prisma.store.findMany({
            where: { id: { in: storeIds } },
            include: { discounts: { take: 1 }, schedules: true },
          })
        : Promise.resolve([]),
      dmIds.length
        ? this.prisma.deliveryMan.findMany({ where: { id: { in: dmIds } } })
        : Promise.resolve([]),
      this.prisma.orderDetail.groupBy({
        by: ['orderId'],
        where: { orderId: { in: orderIds } },
        _count: { _all: true },
      }),
    ]);

    const storeMap = new Map(stores.map((s) => [s.id, storeToWire(s)]));
    const dmMap = new Map(deliveryMen.map((d) => [d.id, d]));
    const countMap = new Map(grouped.map((g) => [g.orderId, g._count._all]));

    return orders.map((o) =>
      orderToWire(o, {
        store: o.storeId != null ? (storeMap.get(o.storeId) ?? null) : null,
        deliveryMan:
          o.deliveryManId != null ? (dmMap.get(o.deliveryManId) ?? null) : null,
        detailsCount: countMap.get(o.id) ?? 0,
      }),
    );
  }

  private detailToWire(
    d: OrderDetail,
    item: Record<string, unknown> | null,
  ): Record<string, unknown> {
    return {
      id: d.id,
      item_id: d.itemId,
      order_id: d.orderId,
      price: Number(d.price),
      item_details: item,
      discount_on_item: 0,
      discount_type: 'amount',
      quantity: d.quantity,
      tax_amount: 0,
      variant: d.variant,
      variation: d.variation ?? [],
      add_on_ids: d.addOnIds,
      add_on_qtys: d.addOnQtys,
      add_ons: d.addOns ?? [],
      item_campaign_id: d.itemCampaignId,
      total_add_on_price: 0,
      created_at: d.createdAt,
      updated_at: d.createdAt,
    };
  }

  private async paginated(
    owner: OrderOwner,
    statuses: { in?: string[]; notIn?: string[] },
    offset: number,
    limit: number,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.OrderWhereInput = {
      ...this.ownerWhere(owner),
      orderStatus: statuses,
    };
    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset: String(offset),
      orders: await this.serializeOrders(orders),
    };
  }

  getRunningOrders(owner: OrderOwner, offset: number) {
    return this.paginated(owner, { in: RUNNING_STATUSES }, offset, 50);
  }

  getHistoryOrders(owner: OrderOwner, offset: number) {
    return this.paginated(
      owner,
      { in: ['delivered', 'canceled', 'refunded', 'refund_requested', 'failed'] },
      offset,
      10,
    );
  }

  async getOrderDetails(owner: OrderOwner, orderId: number): Promise<unknown[]> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, ...this.ownerWhere(owner) },
      include: { details: true },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    const itemIds = order.details
      .map((d) => d.itemId)
      .filter((id): id is number => id != null);
    const items = itemIds.length
      ? await this.prisma.item.findMany({ where: { id: { in: itemIds } } })
      : [];
    const itemMap = new Map(items.map((i) => [i.id, itemToWire(i)]));
    return order.details.map((d) =>
      this.detailToWire(d, d.itemId != null ? (itemMap.get(d.itemId) ?? null) : null),
    );
  }

  async trackOrder(
    owner: OrderOwner,
    orderId: number,
  ): Promise<Record<string, unknown>> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, ...this.ownerWhere(owner) },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    const [wire] = await this.serializeOrders([order]);
    return wire;
  }

  // GET /customer/order/timeline?order_id= -> the shared status history (progress steps)
  async getTimeline(
    owner: OrderOwner,
    orderId: number,
  ): Promise<Record<string, unknown>> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, ...this.ownerWhere(owner) },
      select: { id: true, orderStatus: true, deliveryStatus: true },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    const history = await this.prisma.orderStatusHistory.findMany({
      where: { orderId },
      orderBy: { id: 'asc' },
    });
    return {
      order_id: order.id,
      order_status: order.orderStatus,
      delivery_status: order.deliveryStatus,
      timeline: history.map((h) => ({
        order_status: h.orderStatus,
        delivery_status: h.deliveryStatus,
        by: h.actorType,
        note: h.note,
        eta_minutes: h.etaMinutes,
        latitude: h.latitude,
        longitude: h.longitude,
        created_at: h.createdAt,
      })),
    };
  }

  async getCancelReasons(): Promise<{ reasons: unknown[] }> {
    const rows = await this.prisma.orderReason.findMany({
      where: { kind: 'cancel', status: true },
      orderBy: { id: 'asc' },
    });
    return { reasons: rows.map((r) => ({ id: r.id, reason: r.reason })) };
  }

  async getRefundReasons(): Promise<{ refund_reasons: unknown[] }> {
    const rows = await this.prisma.orderReason.findMany({
      where: { kind: 'refund', status: true },
      orderBy: { id: 'asc' },
    });
    return { refund_reasons: rows.map((r) => ({ id: r.id, reason: r.reason })) };
  }

  async cancelOrder(
    owner: OrderOwner,
    orderId: number,
    reason: string,
  ): Promise<{ message: string }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, ...this.ownerWhere(owner) },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    if (!RUNNING_STATUSES.includes(order.orderStatus)) {
      throw new BadRequestException({
        message: 'Order cannot be cancelled',
        errors: [{ code: 'order', message: 'Order cannot be cancelled' }],
      });
    }
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        orderStatus: 'canceled',
        canceledAt: new Date(),
        cancellationReason: reason,
      },
    });
    return { message: 'Order cancelled successfully' };
  }

  async switchToCOD(
    owner: OrderOwner,
    orderId: number,
  ): Promise<{ message: string }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, ...this.ownerWhere(owner) },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    await this.prisma.order.update({
      where: { id: orderId },
      data: { paymentMethod: 'cash_on_delivery' },
    });
    return { message: 'Payment method updated successfully' };
  }

  async submitRefund(
    owner: OrderOwner,
    orderId: number,
    reason: string,
    images: string[],
  ): Promise<{ message: string }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, ...this.ownerWhere(owner) },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        orderStatus: 'refund_requested',
        refundRequestedAt: new Date(),
        refundReason: reason,
        prescriptionImages: images.length ? images : order.prescriptionImages,
      },
    });
    return { message: 'Refund requested successfully' };
  }
}
