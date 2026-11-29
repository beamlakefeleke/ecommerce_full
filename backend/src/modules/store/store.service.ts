import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Store } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';
import { storeToWire } from './store.serializer';
import { itemToWire } from '../item/item.serializer';

/**
 * Store business logic. Reproduces the Flutter store data source. List endpoints return
 * either { stores: [...] }, a paginated StoreModel envelope, or a single Store, exactly as
 * each client call parses it. Zone/module scoping comes from the request headers.
 */
@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  private zoneFilter(ctx: ZoneContext): Prisma.StoreWhereInput {
    return {
      active: true,
      ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      ...(ctx.zoneIds.length ? { zoneId: { in: ctx.zoneIds } } : {}),
    };
  }

  private loadRelations() {
    return { discounts: { take: 1 }, schedules: true };
  }

  // GET /stores/get-stores/:filter -> paginated StoreModel envelope
  async getStoreList(
    ctx: ZoneContext,
    filterBy: string,
    offset: number,
    limit = 12,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.StoreWhereInput = {
      ...this.zoneFilter(ctx),
      ...(filterBy === 'featured' ? { featured: { gt: 0 } } : {}),
      ...(filterBy === 'popular' ? { popular: { gt: 0 } } : {}),
    };
    const [total, stores] = await Promise.all([
      this.prisma.store.count({ where }),
      this.prisma.store.findMany({
        where,
        include: this.loadRelations(),
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      stores: stores.map((s) => storeToWire(s)),
    };
  }

  // GET /stores/popular | latest | recommended | featured -> { stores: [...] }
  private async list(
    ctx: ZoneContext,
    extra: Prisma.StoreWhereInput,
    orderBy: Prisma.StoreOrderByWithRelationInput,
  ): Promise<{ stores: unknown[] }> {
    const stores = await this.prisma.store.findMany({
      where: { ...this.zoneFilter(ctx), ...extra },
      include: this.loadRelations(),
      orderBy,
      take: 50,
    });
    return { stores: stores.map((s) => storeToWire(s)) };
  }

  getPopular(ctx: ZoneContext) {
    return this.list(ctx, { popular: { gt: 0 } }, { popular: 'desc' });
  }

  getLatest(ctx: ZoneContext) {
    return this.list(ctx, {}, { createdAt: 'desc' });
  }

  getFeatured(ctx: ZoneContext) {
    return this.list(ctx, { featured: { gt: 0 } }, { id: 'desc' });
  }

  getRecommended(ctx: ZoneContext) {
    return this.list(ctx, { featuredStore: true }, { avgRating: 'desc' });
  }

  // GET /customer/visit-again -> bare Store[] (client iterates response.body directly)
  async getVisitAgain(ctx: ZoneContext): Promise<unknown[]> {
    const stores = await this.prisma.store.findMany({
      where: this.zoneFilter(ctx),
      include: this.loadRelations(),
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });
    return stores.map((s) => storeToWire(s));
  }

  // GET /stores/details/:idOrSlug -> single Store
  async getStoreDetails(idOrSlug: string): Promise<Record<string, unknown>> {
    const asId = Number(idOrSlug);
    const store = await this.prisma.store.findFirst({
      where: Number.isFinite(asId)
        ? { id: asId }
        : { slug: idOrSlug },
      include: this.loadRelations(),
    });
    if (!store) {
      throw new NotFoundException({
        message: 'Store not found',
        errors: [{ code: 'not_found', message: 'Store not found' }],
      });
    }
    const itemCount = await this.prisma.item.count({
      where: { storeId: store.id, status: true },
    });
    return { ...storeToWire(store), total_items: itemCount };
  }

  // GET /items/latest?store_id=&category_id=&offset= -> ItemModel envelope
  async getStoreItems(
    storeId: number,
    categoryId: number | null,
    offset: number,
    type: string,
    limit = 13,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ItemWhereInput = {
      storeId,
      status: true,
      ...(categoryId ? { categoryId } : {}),
      ...(type === 'veg' ? { veg: 1 } : {}),
      ...(type === 'non_veg' ? { veg: 0 } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.findMany({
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
      products: items.map((i) => itemToWire(i)),
    };
  }

  // GET /items/recommended?store_id= -> ItemModel envelope
  async getStoreRecommendedItems(
    storeId: number,
  ): Promise<Record<string, unknown>> {
    const where = { storeId, status: true };
    const [total, items] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.findMany({ where, take: 50 }),
    ]);
    return {
      total_size: total,
      limit: '50',
      offset: 1,
      products: items.map((i) => itemToWire(i)),
    };
  }

  // GET /banners/:storeId -> StoreBanner[]
  async getStoreBanners(storeId: number): Promise<unknown[]> {
    const banners = await this.prisma.storeBanner.findMany({
      where: { storeId },
      orderBy: { id: 'asc' },
    });
    return banners.map((b) => ({ id: b.id, image: b.image }));
  }
}
