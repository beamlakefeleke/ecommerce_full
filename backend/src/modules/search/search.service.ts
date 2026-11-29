import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneContext } from '@common/context/zone-context';
import { itemToWire } from '@modules/item/item.serializer';
import { storeToWire } from '@modules/store/store.serializer';

/**
 * Search business logic. Reproduces the Flutter search data source (and the category/
 * store search calls that hit the same endpoints):
 *   GET /items/search?name=&store_id=&category_id=&type=&offset=&limit=  -> ItemModel envelope
 *   GET /stores/search?name=&category_id=&type=&offset=&limit=           -> StoreModel envelope
 *   GET /customer/suggested-items                                        -> Item[]
 *
 * Search history is stored client-side (SharedPreferences), so the server owns none.
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async searchItems(
    ctx: ZoneContext,
    name: string,
    offset: number,
    limit: number,
    storeId: number | null,
    categoryId: number | null,
    type: string,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ItemWhereInput = {
      status: true,
      ...(name ? { name: { contains: name, mode: 'insensitive' } } : {}),
      ...(storeId ? { storeId } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(type === 'veg' ? { veg: 1 } : {}),
      ...(type === 'non_veg' ? { veg: 0 } : {}),
      ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      ...(ctx.zoneIds.length
        ? { OR: [{ zoneId: null }, { zoneId: { in: ctx.zoneIds } }] }
        : {}),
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

  async searchStores(
    ctx: ZoneContext,
    name: string,
    offset: number,
    limit: number,
    categoryId: number | null,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.StoreWhereInput = {
      active: true,
      ...(name ? { name: { contains: name, mode: 'insensitive' } } : {}),
      ...(categoryId ? { categoryIds: { has: categoryId } } : {}),
      ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      ...(ctx.zoneIds.length ? { zoneId: { in: ctx.zoneIds } } : {}),
    };
    const [total, stores] = await Promise.all([
      this.prisma.store.count({ where }),
      this.prisma.store.findMany({
        where,
        include: { discounts: { take: 1 }, schedules: true },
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

  async getSuggestedItems(ctx: ZoneContext): Promise<unknown[]> {
    const items = await this.prisma.item.findMany({
      where: {
        status: true,
        ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
        ...(ctx.zoneIds.length
          ? { OR: [{ zoneId: null }, { zoneId: { in: ctx.zoneIds } }] }
          : {}),
      },
      orderBy: { popular: 'desc' },
      take: 15,
    });
    return items.map((i) => itemToWire(i));
  }
}
