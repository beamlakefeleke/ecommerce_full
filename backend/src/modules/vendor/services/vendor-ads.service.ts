import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AdPlacement, AdPurchase, Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';

/**
 * Vendor paid promotions: buy a banner slot or a product boost for a date range. Flow:
 *   1. pick a placement + dates -> price quote (days x price, with long-run discount),
 *   2. pay from the vendor wallet, or submit offline proof (admin confirms),
 *   3. admin reviews the banner (admin module); on approval it goes live on its dates.
 * Rejected or cancelled-before-start purchases refund the vendor wallet.
 *
 * Here we cover the vendor side: quote, create, pay-from-wallet, list, cancel. Admin
 * review/approval and the live-banner scheduler live in the admin + scheduler modules.
 */
@Injectable()
export class VendorAdsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPlacements(): Promise<unknown[]> {
    const rows = await this.prisma.adPlacement.findMany({
      where: { status: true },
      orderBy: { position: 'asc' },
    });
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      kind: p.kind,
      price_per_day: Number(p.pricePerDay),
      min_days: p.minDays,
      max_days: p.maxDays,
      image_width: p.imageWidth,
      image_height: p.imageHeight,
    }));
  }

  /** Quote the price for a placement + date range without creating anything. */
  async quote(
    placementId: number,
    startDate: string,
    endDate: string,
  ): Promise<Record<string, unknown>> {
    const placement = await this.prisma.adPlacement.findUnique({
      where: { id: placementId },
    });
    if (!placement || !placement.status) {
      throw new NotFoundException({
        message: 'Ad placement not found',
        errors: [{ code: 'not_found', message: 'Placement not found' }],
      });
    }
    const { days, total, discount } = this.computePrice(
      placement,
      startDate,
      endDate,
    );
    return {
      placement_id: placement.id,
      days,
      price_per_day: Number(placement.pricePerDay),
      discount_amount: discount,
      total_amount: total,
    };
  }

  async create(
    vendorId: number,
    storeId: number,
    body: {
      placement_id: number;
      start_date: string;
      end_date: string;
      title?: string;
      image?: string;
      item_id?: number;
      zone_id?: number;
    },
  ): Promise<Record<string, unknown>> {
    const placement = await this.prisma.adPlacement.findUnique({
      where: { id: body.placement_id },
    });
    if (!placement || !placement.status) {
      throw new NotFoundException({
        message: 'Ad placement not found',
        errors: [{ code: 'not_found', message: 'Placement not found' }],
      });
    }
    if (placement.kind === 'product_boost' && !body.item_id) {
      throw new BadRequestException({
        message: 'A product is required for a boost',
        errors: [{ code: 'item_id', message: 'item_id required' }],
      });
    }
    // Boosted item must belong to the store.
    if (body.item_id) {
      const item = await this.prisma.item.findUnique({
        where: { id: body.item_id },
      });
      if (!item || item.storeId !== storeId) {
        throw new BadRequestException({
          message: 'Item not found in your store',
          errors: [{ code: 'item_id', message: 'Invalid item' }],
        });
      }
    }

    const { days, total, discount } = this.computePrice(
      placement,
      body.start_date,
      body.end_date,
    );
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });

    const purchase = await this.prisma.adPurchase.create({
      data: {
        vendorId,
        storeId,
        placementId: placement.id,
        kind: placement.kind,
        zoneId: body.zone_id ?? store?.zoneId ?? null,
        moduleId: store?.moduleId ?? null,
        itemId: body.item_id ?? null,
        title: body.title ?? null,
        image: body.image ?? null,
        startDate: new Date(body.start_date),
        endDate: new Date(body.end_date),
        days,
        pricePerDay: placement.pricePerDay,
        discountAmount: new Prisma.Decimal(discount),
        totalAmount: new Prisma.Decimal(total),
        status: 'pending_payment',
        paymentStatus: 'unpaid',
      },
    });
    return this.toWire(purchase);
  }

  /** Pay for an ad purchase from the vendor wallet balance. */
  async payFromWallet(
    vendorId: number,
    adPurchaseId: number,
  ): Promise<{ message: string }> {
    const purchase = await this.ownPurchase(vendorId, adPurchaseId);
    if (purchase.paymentStatus === 'paid') {
      return { message: 'Already paid' };
    }
    const amount = Number(purchase.totalAmount);

    await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.vendorWallet.findUnique({ where: { vendorId } });
      const balance = wallet ? Number(wallet.balance) : 0;
      if (balance < amount) {
        throw new BadRequestException({
          message: 'Insufficient wallet balance',
          errors: [{ code: 'wallet', message: 'Insufficient balance' }],
        });
      }
      await tx.vendorWallet.update({
        where: { vendorId },
        data: { balance: { decrement: new Prisma.Decimal(amount) } },
      });
      await tx.partnerWalletTransaction.create({
        data: {
          ownerType: 'vendor',
          vendorId,
          type: 'ad_payment',
          debit: new Prisma.Decimal(amount),
          balance: new Prisma.Decimal(balance - amount),
          adPurchaseId,
          reference: `ad_${adPurchaseId}`,
        },
      });
      await tx.adPurchase.update({
        where: { id: adPurchaseId },
        data: {
          paymentMethod: 'wallet',
          paymentStatus: 'paid',
          status: 'pending_review',
        },
      });
    });
    return { message: 'Payment received; your ad is pending review' };
  }

  async submitOfflineProof(
    vendorId: number,
    adPurchaseId: number,
    proofKeys: string[],
  ): Promise<{ message: string }> {
    await this.ownPurchase(vendorId, adPurchaseId);
    await this.prisma.adPurchase.update({
      where: { id: adPurchaseId },
      data: {
        paymentMethod: 'offline',
        paymentProof: proofKeys,
        status: 'pending_review',
      },
    });
    return { message: 'Proof submitted; your ad is pending review' };
  }

  async list(vendorId: number): Promise<unknown[]> {
    const rows = await this.prisma.adPurchase.findMany({
      where: { vendorId },
      orderBy: { id: 'desc' },
    });
    return rows.map((p) => this.toWire(p));
  }

  async cancel(
    vendorId: number,
    adPurchaseId: number,
  ): Promise<{ message: string }> {
    const purchase = await this.ownPurchase(vendorId, adPurchaseId);
    if (purchase.status === 'running' || purchase.status === 'completed') {
      throw new BadRequestException({
        message: 'This ad is already running and cannot be cancelled',
        errors: [{ code: 'ad', message: 'Already running' }],
      });
    }

    await this.prisma.$transaction(async (tx) => {
      // Refund a paid-from-wallet ad.
      if (purchase.paymentStatus === 'paid' && purchase.paymentMethod === 'wallet') {
        const amount = Number(purchase.totalAmount);
        const wallet = await tx.vendorWallet.findUnique({ where: { vendorId } });
        const balance = wallet ? Number(wallet.balance) : 0;
        await tx.vendorWallet.update({
          where: { vendorId },
          data: { balance: { increment: new Prisma.Decimal(amount) } },
        });
        await tx.partnerWalletTransaction.create({
          data: {
            ownerType: 'vendor',
            vendorId,
            type: 'ad_refund',
            credit: new Prisma.Decimal(amount),
            balance: new Prisma.Decimal(balance + amount),
            adPurchaseId,
            reference: `ad_refund_${adPurchaseId}`,
          },
        });
      }
      await tx.adPurchase.update({
        where: { id: adPurchaseId },
        data: { status: 'canceled', canceledAt: new Date() },
      });
    });
    return { message: 'Ad cancelled' };
  }

  // ---- helpers ----

  private computePrice(
    placement: AdPlacement,
    startDate: string,
    endDate: string,
  ): { days: number; total: number; discount: number } {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const ms = end.getTime() - start.getTime();
    const days = Math.floor(ms / (24 * 3600 * 1000)) + 1;
    if (!Number.isFinite(days) || days < placement.minDays) {
      throw new BadRequestException({
        message: `Minimum ${placement.minDays} day(s)`,
        errors: [{ code: 'dates', message: 'Invalid date range' }],
      });
    }
    if (days > placement.maxDays) {
      throw new BadRequestException({
        message: `Maximum ${placement.maxDays} day(s)`,
        errors: [{ code: 'dates', message: 'Range too long' }],
      });
    }
    const gross = Number(placement.pricePerDay) * days;
    const discountPercent = this.longRunDiscountPercent(placement, days);
    const discount = Math.round(gross * discountPercent) / 100;
    const total = Math.round((gross - discount) * 100) / 100;
    return { days, total, discount };
  }

  private longRunDiscountPercent(placement: AdPlacement, days: number): number {
    const bands = (placement.longRunDiscounts ?? []) as {
      min_days: number;
      percent: number;
    }[];
    if (!Array.isArray(bands)) return 0;
    let percent = 0;
    for (const b of bands) {
      if (days >= b.min_days && b.percent > percent) percent = b.percent;
    }
    return percent;
  }

  private toWire(p: AdPurchase): Record<string, unknown> {
    return {
      id: p.id,
      placement_id: p.placementId,
      kind: p.kind,
      item_id: p.itemId,
      title: p.title,
      image: p.image,
      start_date: p.startDate,
      end_date: p.endDate,
      days: p.days,
      total_amount: Number(p.totalAmount),
      payment_status: p.paymentStatus,
      status: p.status,
      rejection_reason: p.rejectionReason,
      impressions: p.impressions,
      clicks: p.clicks,
      created_at: p.createdAt,
    };
  }

  private async ownPurchase(
    vendorId: number,
    adPurchaseId: number,
  ): Promise<AdPurchase> {
    const purchase = await this.prisma.adPurchase.findUnique({
      where: { id: adPurchaseId },
    });
    if (!purchase || purchase.vendorId !== vendorId) {
      throw new NotFoundException({
        message: 'Ad purchase not found',
        errors: [{ code: 'not_found', message: 'Ad not found' }],
      });
    }
    return purchase;
  }
}
