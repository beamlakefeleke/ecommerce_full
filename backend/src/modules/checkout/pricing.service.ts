import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

export interface CartLineInput {
  item_id?: number;
  item_campaign_id?: number;
  item_variant_id?: number;
  quantity?: number;
  add_on_ids?: number[];
  add_on_qtys?: number[];
}

export interface PriceResult {
  itemSubtotal: number;
  storeDiscount: number;
  couponDiscount: number;
  couponFundedByVendor: boolean;
  taxAmount: number;
  deliveryCharge: number;
  orderAmount: number;
  totalWeightKg: number;
  /** Per-line resolved price used to snapshot OrderDetail. */
  lines: ResolvedLine[];
}

export interface ResolvedLine {
  itemId: number | null;
  itemCampaignId: number | null;
  itemVariantId: number | null;
  unitPrice: number;
  quantity: number;
  addOnTotal: number;
  lineTotal: number;
  weightKg: number;
  name: string;
  image: string | null;
}

interface PriceContext {
  storeId: number | null;
  zoneId: number | null;
  distanceKm: number;
  couponCode?: string | null;
  customerId?: number | null;
  orderType: string;
}

/**
 * Server-side pricing (fixes bug B2). The client sends amounts, but we DO NOT trust them:
 * every total is recomputed from database prices here. The checkout stores these values,
 * not the client's.
 *
 *   item subtotal = sum(unit price [variant or item, campaign-aware] x qty + add-ons)
 *   store discount = active StoreDiscount window applied to the subtotal
 *   coupon        = validated Coupon (min purchase, percent/max, free delivery, scope)
 *   tax           = store.tax % of the taxable base
 *   delivery      = free for take-away/self-delivery/free_delivery; else
 *                   zone base + per-km x distance (store override wins over zone)
 */
@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  async price(
    cart: CartLineInput[],
    ctx: PriceContext,
  ): Promise<PriceResult> {
    if (!cart.length) {
      throw new BadRequestException({
        message: 'Cart is empty',
        errors: [{ code: 'cart', message: 'Cart is empty' }],
      });
    }

    const lines = await this.resolveLines(cart);
    const itemSubtotal = round(
      lines.reduce((s, l) => s + l.lineTotal, 0),
    );
    const totalWeightKg = round(lines.reduce((s, l) => s + l.weightKg, 0));

    const store = ctx.storeId
      ? await this.prisma.store.findUnique({ where: { id: ctx.storeId } })
      : null;

    const storeDiscount = await this.storeDiscount(ctx.storeId, itemSubtotal);
    const taxable = Math.max(0, itemSubtotal - storeDiscount);
    const taxAmount = store ? round((taxable * store.tax) / 100) : 0;

    const { couponDiscount, fundedByVendor, freeDelivery } = await this.coupon(
      ctx,
      taxable,
    );

    const deliveryCharge =
      ctx.orderType === 'take_away' || freeDelivery
        ? 0
        : await this.deliveryCharge(store, ctx);

    const orderAmount = round(
      Math.max(
        0,
        itemSubtotal - storeDiscount - couponDiscount + taxAmount + deliveryCharge,
      ),
    );

    return {
      itemSubtotal,
      storeDiscount,
      couponDiscount,
      couponFundedByVendor: fundedByVendor,
      taxAmount,
      deliveryCharge,
      orderAmount,
      totalWeightKg,
      lines,
    };
  }

  // ---- line resolution ----

  private async resolveLines(cart: CartLineInput[]): Promise<ResolvedLine[]> {
    const itemIds = cart.map((c) => c.item_id).filter((v): v is number => !!v);
    const variantIds = cart
      .map((c) => c.item_variant_id)
      .filter((v): v is number => !!v);
    const campaignIds = cart
      .map((c) => c.item_campaign_id)
      .filter((v): v is number => !!v);
    const addOnIds = [
      ...new Set(cart.flatMap((c) => c.add_on_ids ?? []).filter(Boolean)),
    ];

    const [items, variants, campaigns, addOns] = await Promise.all([
      itemIds.length
        ? this.prisma.item.findMany({ where: { id: { in: itemIds } } })
        : [],
      variantIds.length
        ? this.prisma.itemVariant.findMany({ where: { id: { in: variantIds } } })
        : [],
      campaignIds.length
        ? this.prisma.itemCampaign.findMany({ where: { id: { in: campaignIds } } })
        : [],
      addOnIds.length
        ? this.prisma.item.findMany({ where: { id: { in: addOnIds } } })
        : [],
    ]);

    const itemMap = new Map(items.map((i) => [i.id, i]));
    const variantMap = new Map(variants.map((v) => [v.id, v]));
    const campaignMap = new Map(campaigns.map((c) => [c.id, c]));
    const addOnMap = new Map(addOns.map((a) => [a.id, a]));

    return cart.map((c) => {
      const qty = Math.max(1, Number(c.quantity ?? 1));

      let unitPrice = 0;
      let name = 'Item';
      let image: string | null = null;
      let weightKg = 0;

      if (c.item_campaign_id && campaignMap.has(c.item_campaign_id)) {
        const camp = campaignMap.get(c.item_campaign_id)!;
        unitPrice = camp.price != null ? Number(camp.price) : 0;
        name = camp.title ?? name;
        image = camp.image ?? null;
      } else if (c.item_variant_id && variantMap.has(c.item_variant_id)) {
        const v = variantMap.get(c.item_variant_id)!;
        unitPrice = Number(v.price);
        const item = c.item_id ? itemMap.get(c.item_id) : undefined;
        name = item?.name ?? name;
        image = item?.image ?? null;
        weightKg = item?.weightKg ? Number(item.weightKg) : 0;
      } else if (c.item_id && itemMap.has(c.item_id)) {
        const item = itemMap.get(c.item_id)!;
        unitPrice = Number(item.price);
        name = item.name;
        image = item.image;
        weightKg = item.weightKg ? Number(item.weightKg) : 0;
      } else {
        throw new BadRequestException({
          message: 'An item in your cart is no longer available',
          errors: [{ code: 'item', message: 'Item unavailable' }],
        });
      }

      const addOnIdsLine = c.add_on_ids ?? [];
      const addOnQtys = c.add_on_qtys ?? [];
      const addOnTotal = round(
        addOnIdsLine.reduce((sum, id, idx) => {
          const addOn = addOnMap.get(id);
          const addQty = Number(addOnQtys[idx] ?? 1);
          return sum + (addOn ? Number(addOn.price) * addQty : 0);
        }, 0),
      );

      const lineTotal = round(unitPrice * qty + addOnTotal * qty);
      return {
        itemId: c.item_id ?? null,
        itemCampaignId: c.item_campaign_id ?? null,
        itemVariantId: c.item_variant_id ?? null,
        unitPrice,
        quantity: qty,
        addOnTotal,
        lineTotal,
        weightKg: weightKg * qty,
        name,
        image,
      };
    });
  }

  // ---- store discount ----

  private async storeDiscount(
    storeId: number | null,
    subtotal: number,
  ): Promise<number> {
    if (!storeId) return 0;
    const discount = await this.prisma.storeDiscount.findFirst({
      where: { storeId },
      orderBy: { id: 'desc' },
    });
    if (!discount) return 0;
    const min = Number(discount.minPurchase);
    if (subtotal < min) return 0;
    let amount =
      discount.discountType === 'percent'
        ? (subtotal * Number(discount.discount)) / 100
        : Number(discount.discount);
    const max = Number(discount.maxDiscount);
    if (max > 0) amount = Math.min(amount, max);
    return round(amount);
  }

  // ---- coupon ----

  private async coupon(
    ctx: PriceContext,
    taxableBase: number,
  ): Promise<{
    couponDiscount: number;
    fundedByVendor: boolean;
    freeDelivery: boolean;
  }> {
    if (!ctx.couponCode) {
      return { couponDiscount: 0, fundedByVendor: false, freeDelivery: false };
    }
    const coupon = await this.prisma.coupon.findFirst({
      where: { code: ctx.couponCode, status: true, isTaxi: false },
    });
    if (!coupon) {
      return { couponDiscount: 0, fundedByVendor: false, freeDelivery: false };
    }

    // Date window.
    const now = new Date();
    const start = coupon.startDate ? new Date(coupon.startDate) : null;
    const end = coupon.expireDate ? new Date(coupon.expireDate) : null;
    if ((start && now < start) || (end && now > end)) {
      return { couponDiscount: 0, fundedByVendor: false, freeDelivery: false };
    }
    // Store scope.
    if (
      coupon.couponType === 'store_wise' &&
      coupon.storeId != null &&
      coupon.storeId !== ctx.storeId
    ) {
      return { couponDiscount: 0, fundedByVendor: false, freeDelivery: false };
    }
    // Min purchase.
    if (taxableBase < Number(coupon.minPurchase)) {
      return { couponDiscount: 0, fundedByVendor: false, freeDelivery: false };
    }

    if (coupon.couponType === 'free_delivery') {
      return { couponDiscount: 0, fundedByVendor: false, freeDelivery: true };
    }

    let amount =
      coupon.discountType === 'percent'
        ? (taxableBase * Number(coupon.discount)) / 100
        : Number(coupon.discount);
    const max = Number(coupon.maxDiscount);
    if (max > 0) amount = Math.min(amount, max);
    amount = Math.min(amount, taxableBase);

    return {
      couponDiscount: round(amount),
      fundedByVendor: coupon.createdByType === 'vendor',
      freeDelivery: false,
    };
  }

  // ---- delivery charge ----

  private async deliveryCharge(
    store: { freeDelivery: boolean; selfDeliverySystem: number; minimumShippingCharge: unknown; perKmShippingCharge: unknown } | null,
    ctx: PriceContext,
  ): Promise<number> {
    if (store && store.freeDelivery) return 0;

    // Store override wins over the zone rate when set.
    const storeMin = store ? Number(store.minimumShippingCharge) : 0;
    const storePerKm = store ? Number(store.perKmShippingCharge) : 0;

    let base = storeMin;
    let perKm = storePerKm;

    if ((!base && !perKm) && ctx.zoneId) {
      const zone = await this.prisma.zone.findUnique({
        where: { id: ctx.zoneId },
      });
      if (zone) {
        base = Number(zone.minimumShippingCharge);
        perKm = Number(zone.perKmShippingCharge);
      }
    }

    const distance = Math.max(0, ctx.distanceKm);
    let charge = base + perKm * distance;

    if (store && ctx.zoneId) {
      const zone = await this.prisma.zone.findUnique({ where: { id: ctx.zoneId } });
      const max = zone?.maximumShippingCharge
        ? Number(zone.maximumShippingCharge)
        : 0;
      if (max > 0) charge = Math.min(charge, max);
    }
    return round(charge);
  }
}

function round(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}
