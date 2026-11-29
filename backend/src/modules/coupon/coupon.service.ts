import { Injectable, NotFoundException } from '@nestjs/common';
import { Coupon } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';

/**
 * Coupon business logic. Reproduces the Flutter coupon data source:
 *   GET /coupon/list            -> CouponModel[]
 *   GET /coupon/list/taxi       -> CouponModel[]
 *   GET /coupon/apply?code=&restaurant_id=   -> CouponModel (validated)
 *   GET /coupon/apply/taxi?code=&provider_id= -> CouponModel (validated)
 *
 * The actual discount amount is computed client-side (min-purchase, percent/max-discount,
 * free-delivery). The server validates existence/status/date-window/per-customer limit/
 * store scope and returns the coupon, or a server error the client surfaces.
 */
@Injectable()
export class CouponService {
  constructor(private readonly prisma: PrismaService) {}

  private toWire(c: Coupon): Record<string, unknown> {
    return {
      id: c.id,
      title: c.title,
      code: c.code,
      start_date: c.startDate,
      expire_date: c.expireDate,
      min_purchase: Number(c.minPurchase),
      max_discount: Number(c.maxDiscount),
      discount: Number(c.discount),
      discount_type: c.discountType,
      coupon_type: c.couponType,
      limit: c.limit,
      data: c.data,
      store_id: c.storeId,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
      store:
        c.storeId != null ? { id: c.storeId, name: c.storeName } : null,
    };
  }

  async getCouponList(ctx: ZoneContext): Promise<unknown[]> {
    const rows = await this.prisma.coupon.findMany({
      where: {
        status: true,
        isTaxi: false,
        ...(ctx.moduleId != null
          ? { OR: [{ moduleId: null }, { moduleId: ctx.moduleId }] }
          : {}),
      },
      orderBy: { id: 'desc' },
    });
    return rows.map((c) => this.toWire(c));
  }

  async getTaxiCouponList(): Promise<unknown[]> {
    const rows = await this.prisma.coupon.findMany({
      where: { status: true, isTaxi: true },
      orderBy: { id: 'desc' },
    });
    return rows.map((c) => this.toWire(c));
  }

  async applyCoupon(
    code: string,
    storeId: number | null,
    customerId: number | undefined,
    isTaxi: boolean,
  ): Promise<Record<string, unknown>> {
    const coupon = await this.prisma.coupon.findFirst({
      where: { code, status: true, isTaxi },
    });
    if (!coupon) {
      throw new NotFoundException({
        message: 'Coupon not found',
        errors: [{ code: 'coupon', message: 'Coupon not found' }],
      });
    }
    this.assertWithinDateWindow(coupon);
    this.assertStoreScope(coupon, storeId);
    await this.assertUsageLimit(coupon, customerId);
    return this.toWire(coupon);
  }

  private assertWithinDateWindow(coupon: Coupon): void {
    const now = new Date();
    const toDate = (s?: string | null) => (s ? new Date(s) : null);
    const start = toDate(coupon.startDate);
    const end = toDate(coupon.expireDate);
    if ((start && now < start) || (end && now > end)) {
      throw new NotFoundException({
        message: 'Coupon expired',
        errors: [{ code: 'coupon', message: 'Coupon is not active' }],
      });
    }
  }

  private assertStoreScope(coupon: Coupon, storeId: number | null): void {
    if (
      coupon.couponType === 'store_wise' &&
      coupon.storeId != null &&
      coupon.storeId !== storeId
    ) {
      throw new NotFoundException({
        message: 'Coupon not valid for this store',
        errors: [{ code: 'coupon', message: 'Not valid for this store' }],
      });
    }
  }

  private async assertUsageLimit(
    coupon: Coupon,
    customerId: number | undefined,
  ): Promise<void> {
    if (coupon.limit == null || customerId == null) return;
    const usage = await this.prisma.couponUsage.findUnique({
      where: { couponId_customerId: { couponId: coupon.id, customerId } },
    });
    if (usage && usage.usedCount >= coupon.limit) {
      throw new NotFoundException({
        message: 'Coupon usage limit exceeded',
        errors: [{ code: 'coupon', message: 'Usage limit exceeded' }],
      });
    }
  }
}
