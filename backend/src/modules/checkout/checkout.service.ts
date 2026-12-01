import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { OfflinePaymentMethod, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { SettingsService } from '../../core/settings/settings.service';
import { CommissionService } from '../commission/commission.service';
import { DispatchService } from '../dispatch/dispatch.service';
import { PlaceOrderDto } from './dto/place-order.dto';
import { PrescriptionOrderDto } from './dto/prescription-order.dto';
import { PricingService } from './pricing.service';

export interface OrderOwner {
  customerId?: number;
  guestId?: string;
}

interface CartLineInput {
  item_id?: number;
  cart_id?: number;
  item_campaign_id?: number;
  item_variant_id?: number;
  price?: string;
  variant?: string;
  variation?: unknown;
  quantity?: number;
  add_on_ids?: number[];
  add_ons?: unknown;
  add_on_qtys?: number[];
  model?: string;
  item_type?: string;
}

const EARTH_KM = 6371;

/**
 * Checkout business logic. Reproduces the Flutter checkout data source:
 *   GET  /config/distance-api       -> Google-Distance-Matrix-shaped envelope
 *   GET  /vehicle/extra_charge      -> a plain number
 *   GET  /most-tips                 -> { most_tips_amount }
 *   GET  /offline_payment_method_list -> OfflineMethodModel[]
 *   POST /customer/order/place            -> { message, order_id }
 *   POST /customer/order/prescription/place -> { message, order_id }
 *
 * Distance is computed server-side (haversine) and returned in the exact Google envelope
 * shape the client parses, so no external Google key is required. Time-slot generation is
 * pure client-side in this app, so the server owns no time-slot endpoint.
 */
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly commission: CommissionService,
    private readonly settings: SettingsService,
    private readonly dispatch: DispatchService,
  ) {}

  // GET /config/distance-api — haversine distance/duration in the Google envelope shape.
  distanceApi(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
  ): Record<string, unknown> {
    const meters = this.haversineMeters(
      originLat,
      originLng,
      destLat,
      destLng,
    );
    // ~20 km/h average for walking/short delivery -> seconds.
    const seconds = Math.round((meters / 1000 / 20) * 3600);
    return {
      status: 'OK',
      origin_addresses: [''],
      destination_addresses: [''],
      rows: [
        {
          elements: [
            {
              status: 'OK',
              distance: {
                text: `${(meters / 1000).toFixed(1)} km`,
                value: meters,
              },
              duration: {
                text: `${Math.round(seconds / 60)} mins`,
                value: seconds,
              },
            },
          ],
        },
      ],
    };
  }

  private haversineMeters(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(EARTH_KM * c * 1000);
  }

  // GET /vehicle/extra_charge?distance= — the client parses the raw body as a number.
  // Uses the admin-configured DmVehicle extra-charge band for the distance (B11).
  async getExtraCharge(distance: number): Promise<number> {
    if (!Number.isFinite(distance) || distance <= 0) return 0;
    const vehicle = await this.prisma.dmVehicle.findFirst({
      where: {
        status: true,
        startingCoverageArea: { lte: new Prisma.Decimal(distance) },
      },
      orderBy: { startingCoverageArea: 'desc' },
    });
    return vehicle ? Number(vehicle.extraCharges) : 0;
  }

  // GET /most-tips — the most common tip across recent delivered orders (B11).
  async getMostTips(): Promise<{ most_tips_amount: number }> {
    const rows = await this.prisma.order.groupBy({
      by: ['dmTips'],
      where: { dmTips: { gt: 0 }, orderStatus: 'delivered' },
      _count: { _all: true },
      orderBy: { _count: { dmTips: 'desc' } },
      take: 1,
    });
    return { most_tips_amount: rows.length ? Number(rows[0].dmTips) : 0 };
  }

  // GET /offline_payment_method_list
  async getOfflineMethods(): Promise<unknown[]> {
    const rows = await this.prisma.offlinePaymentMethod.findMany({
      where: { status: 1 },
      orderBy: { id: 'asc' },
    });
    return rows.map((m) => this.offlineToWire(m));
  }

  private offlineToWire(m: OfflinePaymentMethod): Record<string, unknown> {
    return {
      id: m.id,
      method_name: m.methodName,
      method_fields: m.methodFields ?? [],
      method_informations: m.methodInformations ?? [],
      status: m.status,
      created_at: m.createdAt,
      updated_at: m.updatedAt,
    };
  }

  /**
   * POST /customer/order/place. Fixes bugs B2 and B3:
   *  - totals are recomputed server-side (PricingService); client amounts are ignored,
   *  - stock is decremented, coupon usage recorded, wallet debited for wallet payment,
   *  - the delivery OTP is generated, zone/module stamped, commission snapshotted,
   *  - the initial `pending` timeline entry is written,
   * all inside one transaction so a failure leaves nothing half-written.
   */
  async placeOrder(
    owner: OrderOwner,
    dto: PlaceOrderDto,
    attachment: string | null,
  ): Promise<{ message: string; order_id: string }> {
    const cart = this.parseCart(dto.cart);
    const receiverDetails = dto.receiver_details
      ? this.safeJson(dto.receiver_details)
      : null;
    const storeId = dto.store_id ? Number(dto.store_id) : null;
    const distanceKm = Number(dto.distance ?? 0) || 0;

    const store = storeId
      ? await this.prisma.store.findUnique({ where: { id: storeId } })
      : null;
    const zoneId = store?.zoneId ?? null;
    const moduleId = store?.moduleId ?? null;

    // Authoritative totals (B2).
    const priced = await this.pricing.price(cart, {
      storeId,
      zoneId,
      distanceKm,
      couponCode: dto.coupon_code,
      customerId: owner.customerId,
      orderType: dto.order_type,
    });

    const dmTips = Number(dto.dm_tips ?? 0) || 0;
    const orderAmount = round(priced.orderAmount + dmTips);
    const paymentMethod = dto.payment_method;

    // Commission snapshot at placement time (never recomputed later).
    const resolvedCommission = await this.commission.resolve({
      storeId,
      categoryId: null,
      moduleId,
    });

    const order = await this.prisma.$transaction(async (tx) => {
      // Wallet payment: debit the customer's wallet now (B3).
      if (paymentMethod === 'wallet') {
        if (!owner.customerId) {
          throw new BadRequestException({
            message: 'Login required for wallet payment',
            errors: [{ code: 'payment_method', message: 'Login required' }],
          });
        }
        await this.debitWallet(tx, owner.customerId, orderAmount);
      }

      const created = await tx.order.create({
        data: {
          customerId: owner.customerId ?? null,
          guestId: owner.guestId ?? null,
          storeId,
          moduleId,
          zoneId,
          orderType: dto.order_type,
          paymentMethod,
          paymentStatus: paymentMethod === 'wallet' ? 'paid' : 'unpaid',
          orderStatus: 'pending',
          pendingAt: new Date(),
          orderAmount: this.commission.money(orderAmount),
          couponCode: dto.coupon_code ?? null,
          couponDiscount: this.commission.money(priced.couponDiscount),
          discountAmount: this.commission.money(priced.couponDiscount),
          storeDiscountAmount: this.commission.money(priced.storeDiscount),
          taxAmount: this.commission.money(priced.taxAmount),
          deliveryCharge: this.commission.money(priced.deliveryCharge),
          dmTips: this.commission.money(dmTips),
          distance: new Prisma.Decimal(distanceKm.toFixed(3)),
          totalWeightKg: new Prisma.Decimal(priced.totalWeightKg.toFixed(3)),
          scheduleAt: dto.schedule_at ? new Date(dto.schedule_at) : null,
          orderNote: dto.order_note ?? null,
          deliveryInstruction: dto.delivery_instruction ?? null,
          unavailableItemNote: dto.unavailable_item_note ?? null,
          cutlery: dto.cutlery === '1',
          partialPayment: dto.partial_payment === '1',
          isBuyNow: dto.is_buy_now === '1',
          orderAttachment: attachment,
          otp: this.generateOtp(),
          commissionSnapshot: {
            orderCommissionPercent: resolvedCommission.orderCommissionPercent,
            deliveryCommissionPercent:
              resolvedCommission.deliveryCommissionPercent,
            source: resolvedCommission.source,
            ruleId: resolvedCommission.ruleId,
          } as unknown as Prisma.InputJsonValue,
          address: dto.address ?? null,
          addressType: dto.address_type ?? null,
          contactPersonName: dto.contact_person_name ?? null,
          contactPersonNumber: dto.contact_person_number ?? null,
          contactPersonEmail: dto.contact_person_email ?? null,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          road: dto.road ?? null,
          house: dto.house ?? null,
          floor: dto.floor ?? null,
          senderZoneId: dto.sender_zone_id ? Number(dto.sender_zone_id) : null,
          parcelCategoryId: dto.parcel_category_id
            ? Number(dto.parcel_category_id)
            : null,
          chargePayer: dto.charge_payer ?? null,
          receiverDetails: (receiverDetails ??
            undefined) as unknown as Prisma.InputJsonValue,
          details: {
            create: priced.lines.map((l, idx) => ({
              itemId: l.itemId,
              itemCampaignId: l.itemCampaignId,
              itemVariantId: l.itemVariantId,
              itemType: cart[idx]?.item_type ?? null,
              price: this.commission.money(l.unitPrice),
              quantity: l.quantity,
              variant: cart[idx]?.variant ?? null,
              variation: (cart[idx]?.variation ??
                []) as unknown as Prisma.InputJsonValue,
              addOnIds: cart[idx]?.add_on_ids ?? [],
              addOnQtys: cart[idx]?.add_on_qtys ?? [],
              addOns: (cart[idx]?.add_ons ?? []) as unknown as Prisma.InputJsonValue,
              itemSnapshot: {
                name: l.name,
                image: l.image,
                unit_price: l.unitPrice,
                add_on_total: l.addOnTotal,
              } as unknown as Prisma.InputJsonValue,
            })),
          },
        },
      });

      // Decrement stock (B3): variant stock if present, else item stock.
      for (const line of priced.lines) {
        if (line.itemVariantId) {
          await tx.itemVariant.updateMany({
            where: { id: line.itemVariantId },
            data: { stock: { decrement: line.quantity } },
          });
        } else if (line.itemId) {
          await tx.item.updateMany({
            where: { id: line.itemId, stock: { gt: 0 } },
            data: { stock: { decrement: line.quantity } },
          });
        }
      }

      // Record coupon usage against the per-customer limit (B3).
      if (dto.coupon_code && owner.customerId) {
        const coupon = await tx.coupon.findFirst({
          where: { code: dto.coupon_code },
          select: { id: true },
        });
        if (coupon) {
          await tx.couponUsage.upsert({
            where: {
              couponId_customerId: {
                couponId: coupon.id,
                customerId: owner.customerId,
              },
            },
            create: {
              couponId: coupon.id,
              customerId: owner.customerId,
              usedCount: 1,
            },
            update: { usedCount: { increment: 1 } },
          });
        }
      }

      // Initial timeline entry (shared order progress).
      await tx.orderStatusHistory.create({
        data: {
          orderId: created.id,
          orderStatus: 'pending',
          actorType: owner.customerId ? 'customer' : 'system',
          actorId: owner.customerId ?? null,
          note: 'Order placed',
        },
      });

      // Clear the cart after a successful order (buy-now skips clearing).
      if (dto.is_buy_now !== '1') {
        await tx.cartItem.deleteMany({
          where: owner.customerId
            ? { customerId: owner.customerId }
            : { guestId: owner.guestId },
        });
      }
      return created;
    });

    // Kick off the driver search for delivery orders (unless the admin waits for the
    // vendor to confirm first). Done outside the transaction so a dispatch hiccup never
    // rolls back a placed order; failures are logged, not surfaced to the customer.
    if (order.orderType === 'delivery' && order.storeId) {
      const dispatchOn = await this.settings.getString(
        'dispatch.dispatch_on',
        'order_placed',
      );
      if (dispatchOn === 'order_placed') {
        try {
          await this.dispatch.requestForOrder(order.id, {
            type: owner.customerId ? 'customer' : 'system',
            id: owner.customerId,
          });
        } catch (err) {
          this.logger.warn(
            `dispatch for order ${order.id} failed: ${(err as Error).message}`,
          );
        }
      }
    }

    return { message: 'Order placed successfully', order_id: String(order.id) };
  }

  /** Debit the customer's wallet, writing a ledger entry. Rejects on insufficient funds. */
  private async debitWallet(
    tx: Prisma.TransactionClient,
    customerId: number,
    amount: number,
  ): Promise<void> {
    const customer = await tx.customer.findUnique({
      where: { id: customerId },
      select: { walletBalance: true },
    });
    const balance = customer ? Number(customer.walletBalance) : 0;
    if (balance < amount) {
      throw new BadRequestException({
        message: 'Insufficient wallet balance',
        errors: [{ code: 'wallet', message: 'Insufficient wallet balance' }],
      });
    }
    const updated = await tx.customer.update({
      where: { id: customerId },
      data: { walletBalance: { decrement: this.commission.money(amount) } },
      select: { walletBalance: true },
    });
    await tx.walletTransaction.create({
      data: {
        customerId,
        transactionId: `w_${Date.now()}_${customerId}`,
        debit: this.commission.money(amount),
        balance: updated.walletBalance,
        transactionType: 'order_place',
        reference: 'order_place',
      },
    });
  }

  private generateOtp(): string {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  // POST /customer/order/prescription/place
  async placePrescriptionOrder(
    owner: OrderOwner,
    dto: PrescriptionOrderDto,
    attachments: string[],
  ): Promise<{ message: string; order_id: string }> {
    const order = await this.prisma.order.create({
      data: {
        customerId: owner.customerId ?? null,
        guestId: owner.guestId ?? null,
        storeId: Number(dto.store_id),
        orderType: 'delivery',
        paymentMethod: 'cash_on_delivery',
        isPrescription: true,
        prescriptionImages: attachments,
        distance: this.dec(dto.distance),
        address: dto.address,
        latitude: dto.latitude,
        longitude: dto.longitude,
        orderNote: dto.order_note ?? null,
        dmTips: this.dec(dto.dm_tips),
        deliveryInstruction: dto.delivery_instruction ?? null,
      },
    });
    return { message: 'Order placed successfully', order_id: String(order.id) };
  }

  private parseCart(raw: string): CartLineInput[] {
    const parsed = this.safeJson(raw);
    return Array.isArray(parsed) ? (parsed as CartLineInput[]) : [];
  }

  private safeJson(raw: string): unknown {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private dec(value?: string | null): Prisma.Decimal {
    const n = Number(value ?? 0);
    return new Prisma.Decimal(Number.isFinite(n) ? n : 0);
  }
}

function round(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}
