import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Order, OrderDetail, Prisma } from '@prisma/client';
import { PrismaService } from '@core/prisma/prisma.service';
import { itemToWire } from '@modules/item/item.serializer';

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

  private orderToWire(o: Order): Record<string, unknown> {
    return {
      id: o.id,
      user_id: o.customerId,
      order_amount: Number(o.orderAmount),
      coupon_discount_amount: Number(o.couponDiscount),
      coupon_discount_title: o.couponDiscountTitle,
      payment_status: o.paymentStatus,
      order_status: o.orderStatus,
      total_tax_amount: Number(o.taxAmount),
      payment_method: o.paymentMethod,
      coupon_code: o.couponCode,
      order_note: o.orderNote,
      order_type: o.orderType,
      created_at: o.createdAt,
      updated_at: o.updatedAt,
      delivery_charge: Number(o.deliveryCharge),
      schedule_at: o.scheduleAt,
      otp: o.otp,
      pending: o.pendingAt,
      accepted: o.acceptedAt,
      confirmed: o.confirmedAt,
      processing: o.processingAt,
      handover: o.handoverAt,
      picked_up: o.pickedUpAt,
      delivered: o.deliveredAt,
      canceled: o.canceledAt,
      refund_requested: o.refundRequestedAt,
      refunded: o.refundedAt,
      store_id: o.storeId,
      dm_tips: Number(o.dmTips),
      distance: Number(o.distance),
      delivery_address: {
        address: o.address,
        address_type: o.addressType,
        contact_person_name: o.contactPersonName,
        contact_person_number: o.contactPersonNumber,
        latitude: o.latitude,
        longitude: o.longitude,
      },
    };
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
      orders: orders.map((o) => this.orderToWire(o)),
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
    return this.orderToWire(order);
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
