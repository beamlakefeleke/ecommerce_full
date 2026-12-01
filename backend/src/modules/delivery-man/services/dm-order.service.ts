import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Order, Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { SettingsService } from '../../../core/settings/settings.service';
import { OrderStateService, OrderStatus } from '../../order/order-state.service';
import { orderToWire } from '../../order/order.serializer';
import { storeToWire } from '../../store/store.serializer';
import { DispatchService } from '../../dispatch/dispatch.service';

const ACTIVE = ['handover', 'picked_up'];
const HISTORY = ['delivered', 'canceled', 'refunded'];

/** Status changes a driver may make. */
const DRIVER_ALLOWED: OrderStatus[] = ['picked_up', 'delivered'];

/**
 * Driver-side order handling: incoming offers, accept/decline (via DispatchService),
 * current and past orders, and status changes through the shared OrderStateService.
 * Delivery requires the customer OTP (when enabled) and a proof photo; on delivery the
 * state machine credits the driver wallet and records COD cash-in-hand. Completing an
 * order decrements the driver's active-order count so dispatch can offer the next one.
 */
@Injectable()
export class DmOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly state: OrderStateService,
    private readonly dispatch: DispatchService,
    private readonly settings: SettingsService,
  ) {}

  // ---- offers ----

  async incomingOffers(driverId: number): Promise<unknown[]> {
    const offers = await this.prisma.deliveryOffer.findMany({
      where: {
        deliveryManId: driverId,
        status: 'offered',
        expiresAt: { gt: new Date() },
      },
      orderBy: { id: 'desc' },
    });
    const orderIds = offers.map((o) => o.orderId);
    const orders = orderIds.length
      ? await this.prisma.order.findMany({ where: { id: { in: orderIds } } })
      : [];
    const storeIds = [
      ...new Set(orders.map((o) => o.storeId).filter((v): v is number => v != null)),
    ];
    const stores = storeIds.length
      ? await this.prisma.store.findMany({
          where: { id: { in: storeIds } },
          include: { discounts: { take: 1 }, schedules: true },
        })
      : [];
    const storeMap = new Map(stores.map((s) => [s.id, storeToWire(s)]));
    const orderMap = new Map(orders.map((o) => [o.id, o]));

    return offers.map((offer) => {
      const order = orderMap.get(offer.orderId);
      return {
        offer_id: offer.id,
        order_id: offer.orderId,
        distance_km: offer.distanceKm != null ? Number(offer.distanceKm) : null,
        expires_at: offer.expiresAt,
        order: order ? orderToWire(order) : null,
        store:
          order?.storeId != null ? (storeMap.get(order.storeId) ?? null) : null,
      };
    });
  }

  acceptOffer(driverId: number, orderId: number) {
    return this.dispatch.acceptOffer(driverId, orderId);
  }

  declineOffer(driverId: number, orderId: number) {
    return this.dispatch.declineOffer(driverId, orderId);
  }

  // ---- orders ----

  current(driverId: number, offset: number) {
    return this.paginated(driverId, { in: ACTIVE }, offset);
  }

  history(driverId: number, offset: number) {
    return this.paginated(driverId, { in: HISTORY }, offset);
  }

  async details(driverId: number, orderId: number): Promise<Record<string, unknown>> {
    const order = await this.ownOrder(driverId, orderId);
    const [details, store] = await Promise.all([
      this.prisma.orderDetail.findMany({ where: { orderId } }),
      order.storeId
        ? this.prisma.store.findUnique({
            where: { id: order.storeId },
            include: { discounts: { take: 1 }, schedules: true },
          })
        : null,
    ]);
    return {
      order: orderToWire(order, {
        store: store ? storeToWire(store) : null,
        detailsCount: details.length,
      }),
      details: details.map((d) => ({
        id: d.id,
        item_id: d.itemId,
        price: Number(d.price),
        quantity: d.quantity,
        item_snapshot: d.itemSnapshot ?? null,
      })),
    };
  }

  async updateStatus(
    driverId: number,
    orderId: number,
    status: string,
    opts: { otp?: string; orderProof?: string[] },
  ): Promise<{ message: string }> {
    const order = await this.ownOrder(driverId, orderId);
    if (!DRIVER_ALLOWED.includes(status as OrderStatus)) {
      throw new ForbiddenException({
        message: 'A driver cannot set this status',
        errors: [{ code: 'order_status', message: 'Not allowed' }],
      });
    }

    if (status === 'delivered') {
      const otpRequired = await this.settings.getBoolean(
        'order.delivery_otp_required',
        true,
      );
      if (otpRequired) {
        if (!opts.otp || opts.otp !== order.otp) {
          throw new BadRequestException({
            message: 'Incorrect delivery code',
            errors: [{ code: 'otp', message: 'Incorrect delivery code' }],
          });
        }
      }
    }

    await this.state.transition(
      orderId,
      status as OrderStatus,
      { type: 'delivery_man', id: driverId },
      { orderProof: opts.orderProof },
    );

    // Free the driver for the next order once this one is done.
    if (status === 'delivered') {
      await this.prisma.deliveryMan.update({
        where: { id: driverId },
        data: { activeOrderCount: { decrement: 1 } },
      });
    }
    return { message: 'Order updated' };
  }

  // ---- helpers ----

  private async paginated(
    driverId: number,
    statuses: Prisma.StringFilter,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.OrderWhereInput = {
      deliveryManId: driverId,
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
      offset,
      orders: orders.map((o) => orderToWire(o)),
    };
  }

  private async ownOrder(driverId: number, orderId: number): Promise<Order> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.deliveryManId !== driverId) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    return order;
  }
}
