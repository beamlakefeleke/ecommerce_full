import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Coupon, Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';

/**
 * Vendor marketing: store-wise coupons, the store discount window, campaign opt-in, and
 * reply-to-review. A vendor only ever touches coupons/discounts scoped to their own store
 * (ownership checked on every mutation). Coupons created here are funded by the vendor
 * (createdByType = 'vendor'), which the order settlement already accounts for.
 */
@Injectable()
export class VendorMarketingService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- coupons ----

  private couponToWire(c: Coupon): Record<string, unknown> {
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
      store_id: c.storeId,
      status: c.status,
      created_at: c.createdAt,
    };
  }

  async listCoupons(storeId: number): Promise<unknown[]> {
    const rows = await this.prisma.coupon.findMany({
      where: { storeId, createdByType: 'vendor' },
      orderBy: { id: 'desc' },
    });
    return rows.map((c) => this.couponToWire(c));
  }

  async createCoupon(
    storeId: number,
    vendorId: number,
    body: {
      title?: string;
      code: string;
      discount: number;
      discount_type: string;
      min_purchase?: number;
      max_discount?: number;
      limit?: number;
      start_date?: string;
      expire_date?: string;
    },
  ): Promise<Record<string, unknown>> {
    const exists = await this.prisma.coupon.findUnique({
      where: { code: body.code },
    });
    if (exists) {
      throw new BadRequestException({
        message: 'Coupon code already exists',
        errors: [{ code: 'code', message: 'Code already exists' }],
      });
    }
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    const coupon = await this.prisma.coupon.create({
      data: {
        title: body.title ?? null,
        code: body.code,
        discount: new Prisma.Decimal(body.discount),
        discountType: body.discount_type,
        minPurchase: new Prisma.Decimal(body.min_purchase ?? 0),
        maxDiscount: new Prisma.Decimal(body.max_discount ?? 0),
        limit: body.limit ?? null,
        startDate: body.start_date ?? null,
        expireDate: body.expire_date ?? null,
        couponType: 'store_wise',
        storeId,
        storeName: store?.name ?? null,
        moduleId: store?.moduleId ?? null,
        createdByType: 'vendor',
        createdById: vendorId,
      },
    });
    return this.couponToWire(coupon);
  }

  async deleteCoupon(
    storeId: number,
    couponId: number,
  ): Promise<{ message: string }> {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id: couponId },
    });
    if (!coupon || coupon.storeId !== storeId || coupon.createdByType !== 'vendor') {
      throw new NotFoundException({
        message: 'Coupon not found',
        errors: [{ code: 'not_found', message: 'Coupon not found' }],
      });
    }
    await this.prisma.coupon.delete({ where: { id: couponId } });
    return { message: 'Coupon removed' };
  }

  // ---- store discount window ----

  async setStoreDiscount(
    storeId: number,
    body: {
      discount: number;
      discount_type: string;
      min_purchase?: number;
      max_discount?: number;
      start_date?: string;
      end_date?: string;
    },
  ): Promise<{ message: string }> {
    // One active discount window per store: replace any existing.
    await this.prisma.storeDiscount.deleteMany({ where: { storeId } });
    await this.prisma.storeDiscount.create({
      data: {
        storeId,
        discount: new Prisma.Decimal(body.discount),
        discountType: body.discount_type,
        minPurchase: new Prisma.Decimal(body.min_purchase ?? 0),
        maxDiscount: new Prisma.Decimal(body.max_discount ?? 0),
        startDate: body.start_date ?? null,
        endDate: body.end_date ?? null,
      },
    });
    return { message: 'Store discount updated' };
  }

  async removeStoreDiscount(storeId: number): Promise<{ message: string }> {
    await this.prisma.storeDiscount.deleteMany({ where: { storeId } });
    return { message: 'Store discount removed' };
  }

  // ---- campaigns ----

  async availableCampaignsForStore(storeId: number): Promise<unknown[]> {
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    return this.availableCampaigns(store?.moduleId ?? null);
  }

  async availableCampaigns(moduleId: number | null): Promise<unknown[]> {
    const rows = await this.prisma.campaign.findMany({
      where: {
        status: true,
        ...(moduleId != null
          ? { OR: [{ moduleId: null }, { moduleId }] }
          : {}),
      },
      orderBy: { id: 'desc' },
    });
    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      image: c.image,
      available_date_starts: c.availableDateStarts,
      available_date_ends: c.availableDateEnds,
    }));
  }

  async joinCampaign(
    storeId: number,
    campaignId: number,
  ): Promise<{ message: string }> {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
    });
    if (!campaign) {
      throw new NotFoundException({
        message: 'Campaign not found',
        errors: [{ code: 'not_found', message: 'Campaign not found' }],
      });
    }
    await this.prisma.campaignStore.upsert({
      where: { campaignId_storeId: { campaignId, storeId } },
      create: { campaignId, storeId, status: 'pending' },
      update: { status: 'pending' },
    });
    return { message: 'Joined campaign (pending admin approval)' };
  }

  async leaveCampaign(
    storeId: number,
    campaignId: number,
  ): Promise<{ message: string }> {
    await this.prisma.campaignStore.deleteMany({
      where: { campaignId, storeId },
    });
    return { message: 'Left campaign' };
  }

  // ---- reviews ----

  async listReviews(storeId: number, offset: number, limit = 20) {
    const where = { storeId, isHidden: false };
    const [total, rows] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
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
      reviews: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        item_id: r.itemId,
        vendor_reply: r.vendorReply,
        replied_at: r.repliedAt,
        created_at: r.createdAt,
      })),
    };
  }

  async replyToReview(
    storeId: number,
    reviewId: number,
    reply: string,
  ): Promise<{ message: string }> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
    });
    if (!review || review.storeId !== storeId) {
      throw new NotFoundException({
        message: 'Review not found',
        errors: [{ code: 'not_found', message: 'Review not found' }],
      });
    }
    await this.prisma.review.update({
      where: { id: reviewId },
      data: { vendorReply: reply, repliedAt: new Date() },
    });
    return { message: 'Reply saved' };
  }
}
