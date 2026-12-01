import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Order, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActorType } from '../../common/auth/actor.types';
import { CommissionService } from '../commission/commission.service';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'handover'
  | 'picked_up'
  | 'delivered'
  | 'canceled'
  | 'refund_requested'
  | 'refunded'
  | 'failed';

/** Allowed forward transitions of order_status. */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'processing', 'canceled', 'failed'],
  confirmed: ['processing', 'handover', 'canceled'],
  processing: ['handover', 'canceled'],
  handover: ['picked_up', 'canceled'],
  picked_up: ['delivered', 'canceled'],
  delivered: ['refund_requested'],
  refund_requested: ['refunded', 'delivered'],
  refunded: [],
  canceled: [],
  failed: [],
};

/** Timestamp column written when a status is entered. */
const STATUS_TIMESTAMP: Partial<Record<OrderStatus, keyof Order>> = {
  pending: 'pendingAt',
  confirmed: 'confirmedAt',
  processing: 'processingAt',
  handover: 'handoverAt',
  picked_up: 'pickedUpAt',
  delivered: 'deliveredAt',
  canceled: 'canceledAt',
  refund_requested: 'refundRequestedAt',
  refunded: 'refundedAt',
  failed: 'failedAt',
};

export interface Actor {
  type: ActorType | 'system';
  id?: number;
}

export interface TransitionOptions {
  note?: string;
  processingTimeMinutes?: number;
  orderProof?: string[];
  cancellationReason?: string;
  etaMinutes?: number;
}

/**
 * The one place every actor changes an order's status. It validates the transition,
 * stamps the timestamp, appends to the shared OrderStatusHistory timeline (seen by
 * customer, vendor and admin), and on `delivered` writes the commission/money split and
 * credits the vendor and driver wallets (idempotently).
 *
 * Stock, coupon usage and wallet debits happen at checkout; this service owns the
 * post-placement lifecycle and the financial settlement on delivery.
 */
@Injectable()
export class OrderStateService {
  private readonly logger = new Logger(OrderStateService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly commission: CommissionService,
  ) {}

  async transition(
    orderId: number,
    next: OrderStatus,
    actor: Actor,
    opts: TransitionOptions = {},
  ): Promise<Order> {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) {
        throw new NotFoundException({
          message: 'Order not found',
          errors: [{ code: 'not_found', message: 'Order not found' }],
        });
      }

      const current = order.orderStatus as OrderStatus;
      if (current === next) return order;

      const allowed = TRANSITIONS[current] ?? [];
      if (!allowed.includes(next)) {
        throw new BadRequestException({
          message: `Cannot change order from ${current} to ${next}`,
          errors: [{ code: 'order_status', message: 'Invalid status change' }],
        });
      }

      const data: Prisma.OrderUpdateInput = { orderStatus: next };
      const tsField = STATUS_TIMESTAMP[next];
      if (tsField) (data as Record<string, unknown>)[tsField] = new Date();
      if (opts.processingTimeMinutes != null)
        data.processingTime = opts.processingTimeMinutes;
      if (opts.orderProof?.length) data.orderProof = opts.orderProof;
      if (next === 'canceled' && opts.cancellationReason)
        data.cancellationReason = opts.cancellationReason;

      // Mark COD as paid when delivered.
      if (next === 'delivered' && order.paymentMethod === 'cash_on_delivery') {
        data.paymentStatus = 'paid';
      }

      const updated = await tx.order.update({ where: { id: orderId }, data });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          orderStatus: next,
          actorType: actor.type === 'system' ? 'system' : actor.type,
          actorId: actor.id ?? null,
          note: opts.note ?? null,
          etaMinutes: opts.etaMinutes ?? null,
        },
      });

      if (next === 'delivered') {
        await this.settleOnDelivery(tx, updated);
      }

      return updated;
    });
  }

  /** Append a delivery-step/timeline entry without changing order_status. */
  async recordTimeline(
    orderId: number,
    actor: Actor,
    entry: {
      deliveryStatus?: string;
      note?: string;
      etaMinutes?: number;
      latitude?: number;
      longitude?: number;
    },
  ): Promise<void> {
    await this.prisma.orderStatusHistory.create({
      data: {
        orderId,
        deliveryStatus: entry.deliveryStatus as never,
        actorType: actor.type === 'system' ? 'system' : actor.type,
        actorId: actor.id ?? null,
        note: entry.note ?? null,
        etaMinutes: entry.etaMinutes ?? null,
        latitude: entry.latitude ?? null,
        longitude: entry.longitude ?? null,
      },
    });
    if (entry.deliveryStatus) {
      await this.prisma.order.update({
        where: { id: orderId },
        data: { deliveryStatus: entry.deliveryStatus as never },
      });
    }
  }

  /**
   * Writes the money split for a delivered order and credits wallets. Idempotent: if an
   * OrderTransaction already exists for the order it does nothing, so a retries/double
   * delivery call cannot pay twice.
   */
  private async settleOnDelivery(
    tx: Prisma.TransactionClient,
    order: Order,
  ): Promise<void> {
    const existing = await tx.orderTransaction.findUnique({
      where: { orderId: order.id },
    });
    if (existing) return;

    const snapshot = (order.commissionSnapshot ?? {}) as {
      orderCommissionPercent?: number;
      deliveryCommissionPercent?: number;
    };
    const orderCommissionPercent = snapshot.orderCommissionPercent ?? 0;
    const deliveryCommissionPercent = snapshot.deliveryCommissionPercent ?? 0;

    const itemSubtotal =
      Number(order.orderAmount) -
      Number(order.taxAmount) -
      Number(order.deliveryCharge) +
      Number(order.couponDiscount) +
      Number(order.storeDiscountAmount);
    const commissionBase = Math.max(0, itemSubtotal);

    const adminCommission = round(
      (commissionBase * orderCommissionPercent) / 100,
    );
    const deliveryCharge = Number(order.deliveryCharge);
    const deliveryCommission = round(
      (deliveryCharge * deliveryCommissionPercent) / 100,
    );
    const dmTips = Number(order.dmTips);
    const taxAmount = Number(order.taxAmount);

    const storeAmount = round(
      commissionBase - adminCommission - taxAmount > 0
        ? commissionBase - adminCommission
        : 0,
    );
    const deliveryManAmount = round(
      deliveryCharge - deliveryCommission + dmTips,
    );

    // Resolve the vendor behind the store for the wallet credit.
    const store = order.storeId
      ? await tx.store.findUnique({
          where: { id: order.storeId },
          select: { vendorId: true },
        })
      : null;

    await tx.orderTransaction.create({
      data: {
        orderId: order.id,
        storeId: order.storeId,
        vendorId: store?.vendorId ?? null,
        deliveryManId: order.deliveryManId,
        moduleId: order.moduleId,
        zoneId: order.zoneId,
        orderAmount: order.orderAmount,
        itemSubtotal: this.commission.money(commissionBase),
        discountAmount: order.discountAmount,
        couponDiscount: order.couponDiscount,
        taxAmount: order.taxAmount,
        deliveryCharge: order.deliveryCharge,
        dmTips: order.dmTips,
        adminCommissionPercent: this.commission.money(orderCommissionPercent),
        adminCommission: this.commission.money(adminCommission),
        deliveryCommissionPercent: this.commission.money(
          deliveryCommissionPercent,
        ),
        deliveryCommission: this.commission.money(deliveryCommission),
        storeAmount: this.commission.money(storeAmount),
        deliveryManAmount: this.commission.money(deliveryManAmount),
        paymentMethod: order.paymentMethod,
        cashCollectedBy:
          order.paymentMethod === 'cash_on_delivery'
            ? order.deliveryManId
              ? 'delivery_man'
              : 'vendor'
            : null,
        status: 'completed',
      },
    });

    if (store?.vendorId && storeAmount > 0) {
      await this.creditVendor(tx, store.vendorId, storeAmount, order.id);
    }
    if (order.deliveryManId && deliveryManAmount > 0) {
      await this.creditDriver(
        tx,
        order.deliveryManId,
        deliveryManAmount,
        order.id,
        order.paymentMethod === 'cash_on_delivery'
          ? Number(order.orderAmount)
          : 0,
      );
    }

    if (order.customerId) {
      await this.creditLoyaltyPoints(tx, order.customerId, order);
      await this.rewardReferrerIfFirstOrder(tx, order.customerId);
    }
  }

  /** Credit loyalty points for the delivered order (1 point per currency unit spent). */
  private async creditLoyaltyPoints(
    tx: Prisma.TransactionClient,
    customerId: number,
    order: Order,
  ): Promise<void> {
    const points = Math.floor(Number(order.orderAmount));
    if (points <= 0) return;
    await tx.customer.update({
      where: { id: customerId },
      data: { loyaltyPoint: { increment: points } },
    });
    await tx.loyaltyTransaction.create({
      data: {
        customerId,
        transactionId: `lp_${order.id}`,
        credit: new Prisma.Decimal(points),
        balance: new Prisma.Decimal(0),
        transactionType: 'order_place',
        reference: `order_${order.id}`,
      },
    });
  }

  /**
   * Referral reward (fixes B7). On the customer's FIRST delivered order, credit the
   * referrer's wallet with the admin-configured amount (business_settings key
   * `referral.referrer_reward_amount`). Zero amount or no referrer = no-op.
   */
  private async rewardReferrerIfFirstOrder(
    tx: Prisma.TransactionClient,
    customerId: number,
  ): Promise<void> {
    const customer = await tx.customer.findUnique({
      where: { id: customerId },
      select: { referredBy: true },
    });
    if (!customer?.referredBy) return;

    const deliveredCount = await tx.order.count({
      where: { customerId, orderStatus: 'delivered' },
    });
    // This order is the one that just became delivered, so first order => count === 1.
    if (deliveredCount !== 1) return;

    const setting = await tx.businessSetting.findUnique({
      where: { key: 'referral.referrer_reward_amount' },
    });
    const amount = setting ? Number(setting.value) : 0;
    if (!amount || amount <= 0) return;

    const referrer = await tx.customer.findUnique({
      where: { refCode: customer.referredBy },
      select: { id: true },
    });
    if (!referrer) return;

    const updated = await tx.customer.update({
      where: { id: referrer.id },
      data: { walletBalance: { increment: new Prisma.Decimal(amount) } },
      select: { walletBalance: true },
    });
    await tx.walletTransaction.create({
      data: {
        customerId: referrer.id,
        transactionId: `ref_${customerId}_${Date.now()}`,
        credit: new Prisma.Decimal(amount),
        balance: updated.walletBalance,
        transactionType: 'referrer',
        reference: `referral_${customerId}`,
      },
    });
  }

  private async creditVendor(
    tx: Prisma.TransactionClient,
    vendorId: number,
    amount: number,
    orderId: number,
  ): Promise<void> {
    const wallet = await tx.vendorWallet.upsert({
      where: { vendorId },
      create: { vendorId, balance: this.commission.money(amount), totalEarning: this.commission.money(amount) },
      update: {
        balance: { increment: this.commission.money(amount) },
        totalEarning: { increment: this.commission.money(amount) },
      },
    });
    await tx.partnerWalletTransaction.create({
      data: {
        ownerType: 'vendor',
        vendorId,
        type: 'order_earning',
        credit: this.commission.money(amount),
        balance: wallet.balance,
        orderId,
        reference: `order_${orderId}`,
      },
    });
  }

  private async creditDriver(
    tx: Prisma.TransactionClient,
    deliveryManId: number,
    amount: number,
    orderId: number,
    cashCollected: number,
  ): Promise<void> {
    const wallet = await tx.deliveryManWallet.upsert({
      where: { deliveryManId },
      create: {
        deliveryManId,
        balance: this.commission.money(amount),
        totalEarning: this.commission.money(amount),
        collectedCash: this.commission.money(cashCollected),
      },
      update: {
        balance: { increment: this.commission.money(amount) },
        totalEarning: { increment: this.commission.money(amount) },
        collectedCash: { increment: this.commission.money(cashCollected) },
      },
    });
    await tx.partnerWalletTransaction.create({
      data: {
        ownerType: 'delivery_man',
        deliveryManId,
        type: 'delivery_earning',
        credit: this.commission.money(amount),
        balance: wallet.balance,
        orderId,
        reference: `order_${orderId}`,
      },
    });
  }
}

function round(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}
