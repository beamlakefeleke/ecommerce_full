import { Injectable, NotFoundException } from '@nestjs/common';
import { Campaign, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';
import { storeToWire } from '../store/store.serializer';
import { itemToWire } from '../item/item.serializer';

/**
 * Campaign business logic. Reproduces the Flutter campaign data source:
 *   GET /campaigns/basic                               -> BasicCampaignModel[] (stores[])
 *   GET /campaigns/basic-campaign-details?basic_campaign_id= -> BasicCampaignModel
 *   GET /campaigns/item                                -> Item[] (item campaigns)
 *
 * Basic campaigns are store campaigns (stores[] embed); item campaigns are time-boxed
 * special prices on existing items, serialized as the Item the client expects with the
 * campaign price merged in.
 */
@Injectable()
export class CampaignService {
  constructor(private readonly prisma: PrismaService) {}

  private zoneScope(ctx: ZoneContext): Prisma.CampaignWhereInput {
    return {
      status: true,
      ...(ctx.moduleId != null
        ? { OR: [{ moduleId: null }, { moduleId: ctx.moduleId }] }
        : {}),
    };
  }

  // GET /campaigns/basic
  async getBasicCampaigns(ctx: ZoneContext): Promise<unknown[]> {
    const campaigns = await this.prisma.campaign.findMany({
      where: this.zoneScope(ctx),
      orderBy: { id: 'desc' },
      take: 50,
    });
    const withStores = await Promise.all(
      campaigns.map((c) => this.basicToWire(c)),
    );
    return withStores;
  }

  // GET /campaigns/basic-campaign-details?basic_campaign_id=
  async getBasicCampaignDetails(
    id: number,
  ): Promise<Record<string, unknown>> {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, status: true },
    });
    if (!campaign) {
      throw new NotFoundException({
        message: 'Campaign not found',
        errors: [{ code: 'not_found', message: 'Campaign not found' }],
      });
    }
    return this.basicToWire(campaign);
  }

  // GET /campaigns/item -> item campaigns serialized as Item[] with the campaign price.
  async getItemCampaigns(ctx: ZoneContext): Promise<unknown[]> {
    const now = new Date();
    const campaigns = await this.prisma.itemCampaign.findMany({
      where: {
        status: true,
        approvalStatus: 'approved',
        startDate: { lte: now },
        endDate: { gte: now },
        ...(ctx.moduleId != null
          ? { OR: [{ moduleId: null }, { moduleId: ctx.moduleId }] }
          : {}),
      },
      include: { item: true },
      orderBy: { id: 'desc' },
      take: 50,
    });
    return campaigns
      .filter((c) => c.item && c.item.status)
      .map((c) => {
        const base = itemToWire(c.item);
        // Item campaigns carry their own id and price; the client treats them as items
        // with an item_campaign_id so the cart/checkout links back to the campaign.
        return {
          ...base,
          id: c.id,
          item_campaign_id: c.id,
          product_id: c.item.id,
          price: c.price != null ? Number(c.price) : base.price,
          discount: Number(c.discount),
          discount_type: c.discountType,
          title: c.title ?? base.name,
          image: c.image ?? base.image,
          start_date: c.startDate,
          end_date: c.endDate,
          start_time: c.startTime,
          end_time: c.endTime,
        };
      });
  }

  private async basicToWire(c: Campaign): Promise<Record<string, unknown>> {
    const links = await this.prisma.campaignStore.findMany({
      where: { campaignId: c.id, status: 'approved' },
      select: { storeId: true },
    });
    const storeIds = links.map((l) => l.storeId);
    const stores = storeIds.length
      ? await this.prisma.store.findMany({
          where: { id: { in: storeIds }, active: true, deletedAt: null },
          include: { discounts: { take: 1 }, schedules: true },
        })
      : [];
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      image: c.image,
      available_date_starts: c.availableDateStarts,
      available_date_ends: c.availableDateEnds,
      start_time: c.startTime,
      end_time: c.endTime,
      stores: stores.map((s) => storeToWire(s)),
    };
  }
}
