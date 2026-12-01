import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Order, Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { OrderStateService, OrderStatus } from '../../order/order-state.service';
import { orderToWire } from '../../order/order.serializer';
import { storeToWire } from '../../store/store.serializer';
import { TrackingGateway } from '../../dispatch/tracking.gateway';
import { AdminAuditService } from './admin-audit.service';

/**
 * Admin oversight of every order: filtered lists, a live board, details + timeline,
 * status override, manual driver assignment (the fallback when customer-requested
 * dispatch finds no driver), and refunds. Status changes go through the shared
 * OrderStateService so the one timeline and money model stay authoritative.
 */
@Injectable()
export class AdminOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly state: OrderStateService,
    private readonly gateway: TrackingGateway,
    private readonly audit: AdminAuditService,
  ) {}

  async list(
    filter: {
      status?: string;
      deliveryStatus?: string;
      storeId?: number;
      zoneId?: number;
      moduleId?: number;
      search?: string;
    },
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.OrderWhereInput = {
      ...(filter.status ? { orderStatus: filter.status } : {}),
      ...(filter.deliveryStatus
        ? { deliveryStatus: filter.deliveryStatus as never }
        : {}),
      ...(filter.storeId ? { storeId: filter.storeId } : {}),
      ...(filter.zoneId ? { zoneId: filter.zoneId } : {}),
      ...(filter.moduleId ? { moduleId: filter.moduleId } : {}),
      ...(filter.search && /^\d+$/.test(filter.search)
        ? { id: Number(filter.search) }
        : {}),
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

  /** Active orders with store, driver and a delay flag — for the admin live board/map. */
  async live(zoneId: number | null): Promise<unknown[]> {
    const orders = await this.prisma.order.findMany({
      where: {
        orderStatus: { in: ['pending', 'confirmed', 'processing', 'handover', 'picked_up'] },
        ...(zoneId ? { zoneId } : {}),
      },
      orderBy: { id: 'desc' },
      take: 200,
    });
    const storeIds = [...new Set(orders.map((o) => o.storeId).filter((v): v is number => v != null))];
    const dmIds = [...new Set(orders.map((o) => o.deliveryManId).filter((v): v is number => v != null))];
    const [stores, drivers] = await Promise.all([
      storeIds.length
        ? this.prisma.store.findMany({ where: { id: { in: storeIds } } })
        : [],
      dmIds.length
        ? this.prisma.deliveryMan.findMany({ where: { id: { in: dmIds } } })
        : [],
    ]);
    const storeMap = new Map(stores.map((s) => [s.id, s]));
    const dmMap = new Map(drivers.map((d) => [d.id, d]));
    return orders.map((o) => ({
      id: o.id,
      order_status: o.orderStatus,
      delivery_status: o.deliveryStatus,
      store: o.storeId ? { id: o.storeId, name: storeMap.get(o.storeId)?.name } : null,
      delivery_man: o.deliveryManId
        ? {
            id: o.deliveryManId,
            name: dmMap.get(o.deliveryManId)?.fName,
            latitude: dmMap.get(o.deliveryManId)?.latitude,
            longitude: dmMap.get(o.deliveryManId)?.longitude,
          }
        : null,
      latitude: o.latitude,
      longitude: o.longitude,
      delayed: !!o.delayFlaggedAt,
      created_at: o.createdAt,
    }));
  }

  async details(orderId: number): Promise<Record<string, unknown>> {
    const order = await this.getOrder(orderId);
    const [details, history, store, driver] = await Promise.all([
      this.prisma.orderDetail.findMany({ where: { orderId } }),
      this.prisma.orderStatusHistory.findMany({
        where: { orderId },
        orderBy: { id: 'asc' },
      }),
      order.storeId
        ? this.prisma.store.findUnique({
            where: { id: order.storeId },
            include: { discounts: { take: 1 }, schedules: true },
          })
        : null,
      order.deliveryManId
        ? this.prisma.deliveryMan.findUnique({ where: { id: order.deliveryManId } })
        : null,
    ]);
    return {
      order: orderToWire(order, {
        store: store ? storeToWire(store) : null,
        deliveryMan: driver,
        detailsCount: details.length,
      }),
      details: details.map((d) => ({
        id: d.id,
        item_id: d.itemId,
        price: Number(d.price),
        quantity: d.quantity,
        item_snapshot: d.itemSnapshot ?? null,
      })),
      transaction: await this.prisma.orderTransaction.findUnique({
        where: { orderId },
      }),
      timeline: history.map((h) => ({
        order_status: h.orderStatus,
        delivery_status: h.deliveryStatus,
        by: h.actorType,
        note: h.note,
        created_at: h.createdAt,
      })),
    };
  }

  async overrideStatus(
    adminId: number,
    orderId: number,
    status: string,
    note?: string,
  ): Promise<{ message: string }> {
    await this.getOrder(orderId);
    await this.state.transition(
      orderId,
      status as OrderStatus,
      { type: 'admin', id: adminId },
      { note },
    );
    await this.audit.record({
      adminId,
      action: 'order.status_override',
      subjectType: 'order',
      subjectId: orderId,
      after: { status },
    });
    return { message: 'Order status updated' };
  }

  /** Manually assign a driver (admin fallback to customer-requested dispatch). */
  async assignDriver(
    adminId: number,
    orderId: number,
    deliveryManId: number,
  ): Promise<{ message: string }> {
    const order = await this.getOrder(orderId);
    const driver = await this.prisma.deliveryMan.findUnique({
      where: { id: deliveryManId },
    });
    if (!driver || driver.status !== 'approved') {
      throw new BadRequestException({
        message: 'Driver not available',
        errors: [{ code: 'driver', message: 'Driver not approved' }],
      });
    }
    if (order.deliveryManId) {
      throw new BadRequestException({
        message: 'Order already has a driver',
        errors: [{ code: 'order', message: 'Already assigned' }],
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          deliveryManId,
          deliveryStatus: 'assigned',
          deliveryAssignedAt: new Date(),
        },
      });
      await tx.deliveryMan.update({
        where: { id: deliveryManId },
        data: { activeOrderCount: { increment: 1 } },
      });
      await tx.deliveryRequest.updateMany({
        where: { orderId, status: 'searching' },
        data: {
          status: 'assigned',
          assignedDeliveryManId: deliveryManId,
          completedAt: new Date(),
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          deliveryStatus: 'assigned',
          actorType: 'admin',
          actorId: adminId,
          note: 'Driver assigned by admin',
        },
      });
    });

    this.gateway.broadcastOrderEvent(orderId, order.storeId, 'delivery:assigned', {
      order_id: orderId,
      delivery_man: {
        id: driver.id,
        f_name: driver.fName,
        l_name: driver.lName,
        phone: driver.phone,
        image: driver.image,
      },
    });
    await this.audit.record({
      adminId,
      action: 'order.assign_driver',
      subjectType: 'order',
      subjectId: orderId,
      after: { delivery_man_id: deliveryManId },
    });
    return { message: 'Driver assigned' };
  }

  async refund(
    adminId: number,
    orderId: number,
    approve: boolean,
    note?: string,
  ): Promise<{ message: string }> {
    const order = await this.getOrder(orderId);
    if (approve) {
      await this.prisma.$transaction(async (tx) => {
        await tx.order.update({
          where: { id: orderId },
          data: { orderStatus: 'refunded', refundedAt: new Date() },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId,
            orderStatus: 'refunded',
            actorType: 'admin',
            actorId: adminId,
            note: note ?? 'Refund approved',
          },
        });
        // Refund to the customer's wallet.
        if (order.customerId) {
          const amount = Number(order.orderAmount);
          const customer = await tx.customer.update({
            where: { id: order.customerId },
            data: { walletBalance: { increment: new Prisma.Decimal(amount) } },
            select: { walletBalance: true },
          });
          await tx.walletTransaction.create({
            data: {
              customerId: order.customerId,
              transactionId: `refund_${orderId}`,
              credit: new Prisma.Decimal(amount),
              balance: customer.walletBalance,
              transactionType: 'order_refund',
              reference: `order_${orderId}`,
              orderId,
            },
          });
        }
      });
    } else {
      await this.state.transition(
        orderId,
        'delivered',
        { type: 'admin', id: adminId },
        { note: note ?? 'Refund rejected' },
      );
    }
    await this.audit.record({
      adminId,
      action: approve ? 'order.refund_approved' : 'order.refund_rejected',
      subjectType: 'order',
      subjectId: orderId,
    });
    return { message: approve ? 'Refund approved' : 'Refund rejected' };
  }

  private async getOrder(orderId: number): Promise<Order> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    return order;
  }
}
