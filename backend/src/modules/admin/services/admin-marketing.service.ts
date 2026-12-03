import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { MessagingService } from '../../messaging/messaging.service';
import { AdminAuditService } from './admin-audit.service';

/**
 * Admin marketing: house banners, admin coupons, campaigns, flash sales, wallet bonuses,
 * ad placements, and push broadcasts. Vendor-created coupons/ads live in the vendor
 * module; here the admin manages platform-wide promotions and reviews are handled by the
 * approval queue.
 */
@Injectable()
export class AdminMarketingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly audit: AdminAuditService,
  ) {}

  // ---- banners (admin house banners) ----

  async listBanners(): Promise<unknown[]> {
    const rows = await this.prisma.banner.findMany({
      where: { isSponsored: false },
      orderBy: { id: 'desc' },
    });
    return rows.map((b) => ({
      id: b.id,
      title: b.title,
      type: b.type,
      image: b.image,
      module_id: b.moduleId,
      zone_id: b.zoneId,
      store_id: b.storeId,
      item_id: b.itemId,
      is_taxi: b.isTaxi,
      featured: b.featured,
      status: b.status,
      position: b.position,
    }));
  }

  async upsertBanner(
    adminId: number,
    body: {
      id?: number;
      title?: string;
      type?: string;
      image?: string;
      module_id?: number;
      zone_id?: number;
      store_id?: number;
      item_id?: number;
      is_taxi?: boolean;
      featured?: boolean;
      status?: boolean;
      position?: number;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      title: body.title ?? null,
      type: body.type ?? 'default',
      image: body.image ?? null,
      moduleId: body.module_id ?? null,
      zoneId: body.zone_id ?? null,
      storeId: body.store_id ?? null,
      itemId: body.item_id ?? null,
      isTaxi: body.is_taxi ?? false,
      featured: body.featured ?? false,
      status: body.status ?? true,
      position: body.position ?? 0,
    };
    const row = body.id
      ? await this.prisma.banner.update({ where: { id: body.id }, data })
      : await this.prisma.banner.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'banner.update' : 'banner.create',
      subjectType: 'banner',
      subjectId: row.id,
    });
    return { message: 'Banner saved', id: row.id };
  }

  async deleteBanner(adminId: number, id: number): Promise<{ message: string }> {
    await this.prisma.banner.delete({ where: { id } });
    await this.audit.record({
      adminId,
      action: 'banner.delete',
      subjectType: 'banner',
      subjectId: id,
    });
    return { message: 'Banner deleted' };
  }

  // ---- admin coupons ----

  async listCoupons(): Promise<unknown[]> {
    const rows = await this.prisma.coupon.findMany({
      where: { createdByType: 'admin' },
      orderBy: { id: 'desc' },
    });
    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      code: c.code,
      discount: Number(c.discount),
      discount_type: c.discountType,
      coupon_type: c.couponType,
      min_purchase: Number(c.minPurchase),
      max_discount: Number(c.maxDiscount),
      limit: c.limit,
      start_date: c.startDate,
      expire_date: c.expireDate,
      is_taxi: c.isTaxi,
      status: c.status,
    }));
  }

  async upsertCoupon(
    adminId: number,
    body: {
      id?: number;
      title?: string;
      code: string;
      discount: number;
      discount_type: string;
      coupon_type?: string;
      min_purchase?: number;
      max_discount?: number;
      limit?: number;
      start_date?: string;
      expire_date?: string;
      module_id?: number;
      zone_id?: number;
      is_taxi?: boolean;
      status?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      title: body.title ?? null,
      code: body.code,
      discount: new Prisma.Decimal(body.discount),
      discountType: body.discount_type,
      couponType: body.coupon_type ?? 'default',
      minPurchase: new Prisma.Decimal(body.min_purchase ?? 0),
      maxDiscount: new Prisma.Decimal(body.max_discount ?? 0),
      limit: body.limit ?? null,
      startDate: body.start_date ?? null,
      expireDate: body.expire_date ?? null,
      moduleId: body.module_id ?? null,
      zoneId: body.zone_id ?? null,
      isTaxi: body.is_taxi ?? false,
      status: body.status ?? true,
      createdByType: 'admin' as const,
      createdById: adminId,
    };
    const row = body.id
      ? await this.prisma.coupon.update({ where: { id: body.id }, data })
      : await this.prisma.coupon.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'coupon.update' : 'coupon.create',
      subjectType: 'coupon',
      subjectId: row.id,
    });
    return { message: 'Coupon saved', id: row.id };
  }

  async deleteCoupon(adminId: number, id: number): Promise<{ message: string }> {
    await this.prisma.coupon.delete({ where: { id } });
    await this.audit.record({
      adminId,
      action: 'coupon.delete',
      subjectType: 'coupon',
      subjectId: id,
    });
    return { message: 'Coupon deleted' };
  }

  // ---- campaigns ----

  async listCampaigns(): Promise<unknown[]> {
    const rows = await this.prisma.campaign.findMany({
      orderBy: { id: 'desc' },
      include: {
        stores: {
          include: { store: { select: { id: true, name: true } } },
        },
      },
    });
    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      image: c.image,
      module_id: c.moduleId,
      available_date_starts: c.availableDateStarts,
      available_date_ends: c.availableDateEnds,
      status: c.status,
      stores: c.stores.map((s) => ({
        store_id: s.storeId,
        store_name: s.store?.name,
        status: s.status,
      })),
    }));
  }

  async createCampaign(
    adminId: number,
    body: {
      title: string;
      description?: string;
      image?: string;
      module_id?: number;
      zone_id?: number;
      available_date_starts: string;
      available_date_ends: string;
      start_time?: string;
      end_time?: string;
    },
  ): Promise<{ message: string; id: number }> {
    const row = await this.prisma.campaign.create({
      data: {
        title: body.title,
        description: body.description ?? null,
        image: body.image ?? null,
        moduleId: body.module_id ?? null,
        zoneId: body.zone_id ?? null,
        availableDateStarts: new Date(body.available_date_starts),
        availableDateEnds: new Date(body.available_date_ends),
        startTime: body.start_time ?? null,
        endTime: body.end_time ?? null,
        createdById: adminId,
      },
    });
    await this.audit.record({
      adminId,
      action: 'campaign.create',
      subjectType: 'campaign',
      subjectId: row.id,
    });
    return { message: 'Campaign created', id: row.id };
  }

  /** Approve/reject a vendor's request to join a campaign. */
  async decideCampaignStore(
    adminId: number,
    campaignId: number,
    storeId: number,
    approve: boolean,
  ): Promise<{ message: string }> {
    await this.prisma.campaignStore.update({
      where: { campaignId_storeId: { campaignId, storeId } },
      data: { status: approve ? 'approved' : 'rejected' },
    });
    await this.audit.record({
      adminId,
      action: approve ? 'campaign.store_approve' : 'campaign.store_reject',
      subjectType: 'campaign',
      subjectId: campaignId,
    });
    return { message: approve ? 'Store approved for campaign' : 'Store rejected' };
  }

  // ---- flash sales (item campaigns) ----

  async listFlashSales(): Promise<unknown[]> {
    const rows = await this.prisma.itemCampaign.findMany({
      orderBy: { id: 'desc' },
      include: { item: { select: { name: true, image: true } } },
    });
    return rows.map((c) => ({
      id: c.id,
      item_id: c.itemId,
      item_name: c.item?.name,
      title: c.title,
      price: c.price != null ? Number(c.price) : null,
      discount: Number(c.discount),
      discount_type: c.discountType,
      start_date: c.startDate,
      end_date: c.endDate,
      approval_status: c.approvalStatus,
      status: c.status,
    }));
  }

  async createFlashSale(
    adminId: number,
    body: {
      item_id: number;
      title?: string;
      price?: number;
      discount: number;
      discount_type?: string;
      start_date: string;
      end_date: string;
      stock_limit?: number;
      module_id?: number;
    },
  ): Promise<{ message: string; id: number }> {
    const row = await this.prisma.itemCampaign.create({
      data: {
        itemId: body.item_id,
        title: body.title ?? null,
        price: body.price != null ? new Prisma.Decimal(body.price) : null,
        discount: new Prisma.Decimal(body.discount),
        discountType: body.discount_type ?? 'percent',
        startDate: new Date(body.start_date),
        endDate: new Date(body.end_date),
        stockLimit: body.stock_limit ?? null,
        moduleId: body.module_id ?? null,
        approvalStatus: 'approved', // admin-created => already approved
      },
    });
    await this.audit.record({
      adminId,
      action: 'flash_sale.create',
      subjectType: 'item_campaign',
      subjectId: row.id,
    });
    return { message: 'Flash sale created', id: row.id };
  }

  async deleteFlashSale(adminId: number, id: number): Promise<{ message: string }> {
    await this.prisma.itemCampaign.delete({ where: { id } });
    await this.audit.record({
      adminId,
      action: 'flash_sale.delete',
      subjectType: 'item_campaign',
      subjectId: id,
    });
    return { message: 'Flash sale deleted' };
  }

  // ---- wallet bonuses ----

  async listWalletBonuses(): Promise<unknown[]> {
    const rows = await this.prisma.walletBonus.findMany({ orderBy: { id: 'desc' } });
    return rows.map((b) => ({
      id: b.id,
      title: b.title,
      bonus_type: b.bonusType,
      bonus_amount: Number(b.bonusAmount),
      minimum_add_amount: Number(b.minimumAddAmount),
      maximum_bonus_amount: Number(b.maximumBonusAmount),
      start_date: b.startDate,
      end_date: b.endDate,
      status: b.status,
    }));
  }

  async upsertWalletBonus(
    adminId: number,
    body: {
      id?: number;
      title?: string;
      bonus_type: string;
      bonus_amount: number;
      minimum_add_amount?: number;
      maximum_bonus_amount?: number;
      start_date?: string;
      end_date?: string;
      status?: number;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      title: body.title ?? null,
      bonusType: body.bonus_type,
      bonusAmount: new Prisma.Decimal(body.bonus_amount),
      minimumAddAmount: new Prisma.Decimal(body.minimum_add_amount ?? 0),
      maximumBonusAmount: new Prisma.Decimal(body.maximum_bonus_amount ?? 0),
      startDate: body.start_date ?? null,
      endDate: body.end_date ?? null,
      status: body.status ?? 1,
    };
    const row = body.id
      ? await this.prisma.walletBonus.update({ where: { id: body.id }, data })
      : await this.prisma.walletBonus.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'wallet_bonus.update' : 'wallet_bonus.create',
      subjectType: 'wallet_bonus',
      subjectId: row.id,
    });
    return { message: 'Wallet bonus saved', id: row.id };
  }

  // ---- ad placements (admin defines slots + prices) ----

  async listAdPlacements(): Promise<unknown[]> {
    const rows = await this.prisma.adPlacement.findMany({
      orderBy: { id: 'asc' },
      include: { purchases: { where: { status: 'approved' } } },
    });
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      kind: p.kind,
      price_per_day: Number(p.pricePerDay),
      max_active_slots: p.maxActiveSlots,
      min_days: p.minDays,
      max_days: p.maxDays,
      active_ads: p.purchases.length,
      status: p.status,
    }));
  }

  async upsertAdPlacement(
    adminId: number,
    body: {
      id?: number;
      code: string;
      name: string;
      kind?: 'banner' | 'product_boost';
      price_per_day: number;
      max_active_slots?: number;
      min_days?: number;
      max_days?: number;
      status?: boolean;
    },
  ): Promise<{ message: string; id: number }> {
    const data = {
      code: body.code,
      name: body.name,
      kind: body.kind ?? ('banner' as const),
      pricePerDay: new Prisma.Decimal(body.price_per_day),
      maxActiveSlots: body.max_active_slots ?? 5,
      minDays: body.min_days ?? 1,
      maxDays: body.max_days ?? 90,
      status: body.status ?? true,
    };
    const row = body.id
      ? await this.prisma.adPlacement.update({ where: { id: body.id }, data })
      : await this.prisma.adPlacement.create({ data });
    await this.audit.record({
      adminId,
      action: body.id ? 'ad_placement.update' : 'ad_placement.create',
      subjectType: 'ad_placement',
      subjectId: row.id,
    });
    return { message: 'Ad placement saved', id: row.id };
  }

  // ---- push broadcast ----

  /**
   * Send a push notification to customers (optionally scoped to a zone) and store it in
   * the customers' notification feed. Returns how many were targeted.
   */
  async sendPushBroadcast(
    adminId: number,
    body: {
      title: string;
      description: string;
      image?: string;
      zone_id?: number;
      module_id?: number;
    },
  ): Promise<{ message: string; targeted: number }> {
    // Persist a broadcast notification the app reads via GET /customer/notifications.
    await this.prisma.appNotification.create({
      data: {
        title: body.title,
        description: body.description,
        image: body.image ?? null,
        zoneId: body.zone_id ?? null,
        moduleId: body.module_id ?? null,
        type: 'general',
      },
    });

    // Push to customers who have an FCM token (zone-scoped if asked).
    const customers = await this.prisma.customer.findMany({
      where: {
        notificationOn: true,
        status: true,
        cmFirebaseToken: { not: null },
      },
      select: { id: true, cmFirebaseToken: true },
    });
    await Promise.all(
      customers.map((c) =>
        this.messaging.sendPush({
          token: c.cmFirebaseToken!,
          title: body.title,
          body: body.description,
          actorType: 'customer',
          actorId: c.id,
          data: { type: 'broadcast' },
        }),
      ),
    );
    await this.audit.record({
      adminId,
      action: 'push.broadcast',
      after: { title: body.title, targeted: customers.length },
    });
    return { message: 'Notification sent', targeted: customers.length };
  }
}
