import { Injectable } from '@nestjs/common';
import { OfflinePaymentMethod, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { PlaceOrderDto } from './dto/place-order.dto';
import { PrescriptionOrderDto } from './dto/prescription-order.dto';

export interface OrderOwner {
  customerId?: number;
  guestId?: string;
}

interface CartLineInput {
  item_id?: number;
  cart_id?: number;
  item_campaign_id?: number;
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
  constructor(private readonly prisma: PrismaService) {}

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
  async getExtraCharge(distance: number): Promise<number> {
    // Simple tiered model; replace with admin-configured bands when the config exists.
    if (!Number.isFinite(distance) || distance <= 0) return 0;
    const perKm = 5;
    return Math.round(distance * perKm * 100) / 100;
  }

  // GET /most-tips
  async getMostTips(): Promise<{ most_tips_amount: number }> {
    return { most_tips_amount: 0 };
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

  // POST /customer/order/place
  async placeOrder(
    owner: OrderOwner,
    dto: PlaceOrderDto,
    attachment: string | null,
  ): Promise<{ message: string; order_id: string }> {
    const cart = this.parseCart(dto.cart);
    const receiverDetails = dto.receiver_details
      ? this.safeJson(dto.receiver_details)
      : null;

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          customerId: owner.customerId ?? null,
          guestId: owner.guestId ?? null,
          storeId: dto.store_id ? Number(dto.store_id) : null,
          orderType: dto.order_type,
          paymentMethod: dto.payment_method,
          orderAmount: this.dec(dto.order_amount),
          couponCode: dto.coupon_code ?? null,
          couponDiscount: this.dec(dto.coupon_discount_amount),
          discountAmount: this.dec(dto.discount_amount),
          taxAmount: this.dec(dto.tax_amount),
          dmTips: this.dec(dto.dm_tips),
          distance: this.dec(dto.distance),
          scheduleAt: dto.schedule_at ? new Date(dto.schedule_at) : null,
          orderNote: dto.order_note ?? null,
          deliveryInstruction: dto.delivery_instruction ?? null,
          unavailableItemNote: dto.unavailable_item_note ?? null,
          cutlery: dto.cutlery === '1',
          partialPayment: dto.partial_payment === '1',
          isBuyNow: dto.is_buy_now === '1',
          orderAttachment: attachment,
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
            create: cart.map((c) => ({
              itemId: c.item_id ?? null,
              itemCampaignId: c.item_campaign_id ?? null,
              itemType: c.item_type ?? null,
              price: this.dec(c.price),
              quantity: c.quantity ?? 1,
              variant: c.variant ?? null,
              variation: (c.variation ??
                []) as unknown as Prisma.InputJsonValue,
              addOnIds: c.add_on_ids ?? [],
              addOnQtys: c.add_on_qtys ?? [],
              addOns: (c.add_ons ?? []) as unknown as Prisma.InputJsonValue,
            })),
          },
        },
      });

      // Clear the owner's cart after a successful order (buy-now skips clearing).
      if (dto.is_buy_now !== '1') {
        await tx.cartItem.deleteMany({
          where: owner.customerId
            ? { customerId: owner.customerId }
            : { guestId: owner.guestId },
        });
      }
      return created;
    });

    return { message: 'Order placed successfully', order_id: String(order.id) };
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
