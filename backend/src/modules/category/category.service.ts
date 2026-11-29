import { Injectable } from '@nestjs/common';
import { Category, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RedisService } from '../../core/redis/redis.service';
import { ZoneContext } from '../../common/context/zone-context';
import { itemToWire } from '../item/item.serializer';
import { storeToWire } from '../store/store.serializer';

const CACHE_TTL = 600; // categories change rarely

/**
 * Category business logic. Reproduces the Flutter category data source:
 *   GET  /categories                       -> CategoryModel[]
 *   GET  /categories/childes/:parentId     -> CategoryModel[]  (subcategories)
 *   GET  /categories/items/:id?...          -> { total_size, limit, offset, items }
 *   GET  /categories/stores/:id?...         -> { total_size, limit, offset, stores }
 *   POST /customer/update-interest          -> saves the customer's interest ids
 *
 * The items/stores lists return the correct paginated envelope with an empty list until
 * the item/store modules exist; the category id/type/offset are already wired through.
 */
@Injectable()
export class CategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private toWire(c: Category): Record<string, unknown> {
    return {
      id: c.id,
      name: c.name,
      parent_id: c.parentId,
      position: c.position,
      image: c.image,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    };
  }

  // GET /categories — top-level categories for the active module.
  async getCategories(ctx: ZoneContext): Promise<unknown[]> {
    const key = `cache:category:list:m${ctx.moduleId ?? 'all'}`;
    const hit = await this.redis.get(key);
    if (hit) return JSON.parse(hit) as unknown[];

    const rows = await this.prisma.category.findMany({
      where: {
        status: true,
        parentId: 0,
        ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      },
      orderBy: [{ priority: 'desc' }, { position: 'asc' }],
    });
    const wire = rows.map((r) => this.toWire(r));
    await this.redis.set(key, JSON.stringify(wire), CACHE_TTL);
    return wire;
  }

  // GET /categories/childes/:parentId — subcategories.
  async getSubCategories(parentId: number): Promise<unknown[]> {
    const rows = await this.prisma.category.findMany({
      where: { status: true, parentId },
      orderBy: [{ priority: 'desc' }, { position: 'asc' }],
    });
    return rows.map((r) => this.toWire(r));
  }

  // GET /categories/items/:categoryId — paginated items envelope.
  async getCategoryItems(
    categoryId: number,
    offset: number,
    limit: number,
    type: string,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ItemWhereInput = {
      status: true,
      categoryId,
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
      limit: limit.toString(),
      offset,
      items: items.map((i) => itemToWire(i)),
    };
  }

  // GET /categories/stores/:categoryId — paginated stores envelope.
  async getCategoryStores(
    categoryId: number,
    offset: number,
    limit: number,
    _type: string,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.StoreWhereInput = {
      active: true,
      categoryIds: { has: categoryId },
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
      limit: limit.toString(),
      offset,
      stores: stores.map((s) => storeToWire(s)),
    };
  }

  // POST /customer/update-interest — persist the customer's chosen category interests.
  async updateInterest(
    customerId: number,
    interests: number[],
  ): Promise<{ message: string }> {
    await this.prisma.customer.update({
      where: { id: customerId },
      data: { interestCategoryIds: interests },
    });
    return { message: 'Interest updated successfully' };
  }
}
