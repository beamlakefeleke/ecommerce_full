import { Injectable, NotFoundException } from '@nestjs/common';
import { CommonCondition, Item, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';
import { itemToWire } from './item.serializer';

/**
 * Item business logic. Reproduces the Flutter item data source. List endpoints return
 * either a bare Item[] or the paginated `ItemModel` envelope ({ total_size, limit, offset,
 * products, categories }) exactly as each client call parses it.
 */
@Injectable()
export class ItemService {
  constructor(private readonly prisma: PrismaService) {}

  private zoneFilter(ctx: ZoneContext): Prisma.ItemWhereInput {
    return {
      status: true,
      ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      ...(ctx.zoneIds.length
        ? { OR: [{ zoneId: null }, { zoneId: { in: ctx.zoneIds } }] }
        : {}),
    };
  }

  private envelope(
    items: Item[],
    total: number,
    offset: number,
    limit: number,
  ): Record<string, unknown> {
    return {
      total_size: total,
      limit: String(limit),
      offset,
      products: items.map((i) => itemToWire(i)),
    };
  }

  // GET /items/popular?type= -> bare Item[]
  async getPopular(ctx: ZoneContext, type: string): Promise<unknown[]> {
    const items = await this.prisma.item.findMany({
      where: { ...this.zoneFilter(ctx), ...this.vegFilter(type) },
      orderBy: { popular: 'desc' },
      take: 50,
    });
    return items.map((i) => itemToWire(i));
  }

  // GET /items/most-reviewed?type= -> ItemModel envelope
  async getReviewed(
    ctx: ZoneContext,
    type: string,
  ): Promise<Record<string, unknown>> {
    const where = { ...this.zoneFilter(ctx), ...this.vegFilter(type) };
    const [total, items] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.findMany({
        where,
        orderBy: [{ ratingCount: 'desc' }, { avgRating: 'desc' }],
        take: 50,
      }),
    ]);
    return this.envelope(items, total, 1, 50);
  }

  // GET /items/recommended?filter=&limit= -> bare Item[]
  async getRecommended(ctx: ZoneContext): Promise<unknown[]> {
    const items = await this.prisma.item.findMany({
      where: { ...this.zoneFilter(ctx), recommended: true },
      take: 30,
    });
    return items.map((i) => itemToWire(i));
  }

  // GET /items/recommended?store_id= -> bare Item[] scoped to a store
  async getStoreRecommended(storeId: number): Promise<unknown[]> {
    const items = await this.prisma.item.findMany({
      where: { storeId, status: true },
      take: 50,
    });
    return items.map((i) => itemToWire(i));
  }

  // GET /items/set-menu -> bare Item[] (food set-menus; items flagged recommended in food)
  async getSetMenu(ctx: ZoneContext): Promise<unknown[]> {
    const items = await this.prisma.item.findMany({
      where: { ...this.zoneFilter(ctx), recommended: true },
      orderBy: { id: 'desc' },
      take: 50,
    });
    return items.map((i) => itemToWire(i));
  }

  // GET /items/suggested?recommended=1&store_id=&offset=&limit=
  //   -> CartSuggestItemModel envelope { total_size, limit, offset, items }
  async getSuggested(
    storeId: number | null,
    offset: number,
    limit = 50,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ItemWhereInput = {
      status: true,
      ...(storeId ? { storeId } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.findMany({
        where,
        orderBy: [{ popular: 'desc' }, { id: 'desc' }],
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset: String(offset),
      items: items.map((i) => itemToWire(i)),
    };
  }

  // GET /items/discounted?type= -> bare Item[]
  async getDiscounted(ctx: ZoneContext, type: string): Promise<unknown[]> {
    const items = await this.prisma.item.findMany({
      where: {
        ...this.zoneFilter(ctx),
        ...this.vegFilter(type),
        discount: { gt: 0 },
      },
      take: 50,
    });
    return items.map((i) => itemToWire(i));
  }

  // GET /items/details/:id -> single Item
  async getDetails(id: number): Promise<Record<string, unknown>> {
    const item = await this.prisma.item.findFirst({
      where: { id, status: true },
    });
    if (!item) {
      throw new NotFoundException({
        message: 'Item not found',
        errors: [{ code: 'not_found', message: 'Item not found' }],
      });
    }
    return itemToWire(item);
  }

  // GET /items/basic -> ItemModel envelope (basic medicine, pharmacy)
  async getBasicMedicine(ctx: ZoneContext): Promise<Record<string, unknown>> {
    const where = { ...this.zoneFilter(ctx), basicMedicine: true };
    const [total, items] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.findMany({ where, take: 50 }),
    ]);
    return this.envelope(items, total, 1, 50);
  }

  // GET /common-condition -> CommonCondition[]
  async getCommonConditions(ctx: ZoneContext): Promise<unknown[]> {
    const rows = await this.prisma.commonCondition.findMany({
      where: ctx.moduleId != null ? { moduleId: ctx.moduleId } : {},
      orderBy: { id: 'asc' },
    });
    return rows.map((c) => this.conditionToWire(c));
  }

  // GET /common-condition/items/:id -> bare Item[]
  async getConditionWiseItems(
    ctx: ZoneContext,
    conditionId: number,
  ): Promise<unknown[]> {
    const items = await this.prisma.item.findMany({
      where: { ...this.zoneFilter(ctx), commonConditionId: conditionId },
      take: 15,
    });
    return items.map((i) => itemToWire(i));
  }

  private conditionToWire(c: CommonCondition): Record<string, unknown> {
    return { id: c.id, name: c.name, image: c.image, module_id: c.moduleId };
  }

  private vegFilter(type: string): Prisma.ItemWhereInput {
    if (type === 'veg') return { veg: 1 };
    if (type === 'non_veg') return { veg: 0 };
    return {};
  }
}
