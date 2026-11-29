import { Injectable } from '@nestjs/common';
import { FlashSale, FlashSaleProduct, Item } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';
import { itemToWire } from '../item/item.serializer';

const PAGE = 10;

/**
 * Flash-sale business logic. Reproduces the Flutter flash-sale data source:
 *   GET /flash-sales            -> FlashSaleModel (current active sale + active_products)
 *   GET /flash-sales/items?flash_sale_id=&offset= -> { total_size, limit, offset, flash_sale, products }
 *
 * "Active" = published, status on, and now within [start_date, end_date]. The embedded
 * `item` resolves once the item module exists (item_id keeps the linkage).
 */
@Injectable()
export class FlashSaleService {
  constructor(private readonly prisma: PrismaService) {}

  private flashToWire(
    f: FlashSale,
    activeProducts: FlashSaleProduct[] = [],
    itemMap: Map<number, Record<string, unknown>> = new Map(),
  ): Record<string, unknown> {
    return {
      id: f.id,
      module_id: f.moduleId,
      title: f.title,
      is_publish: f.isPublish,
      admin_discount_percentage: f.adminDiscountPercentage,
      vendor_discount_percentage: f.vendorDiscountPercentage,
      start_date: f.startDate,
      end_date: f.endDate,
      created_at: f.createdAt,
      updated_at: f.updatedAt,
      active_products: activeProducts.map((p) => this.productToWire(p, itemMap)),
      translations: [],
    };
  }

  private productToWire(
    p: FlashSaleProduct,
    itemMap: Map<number, Record<string, unknown>> = new Map(),
  ): Record<string, unknown> {
    return {
      id: p.id,
      flash_sale_id: p.flashSaleId,
      item_id: p.itemId,
      stock: p.stock,
      sold: p.sold,
      available_stock: p.availableStock,
      discount_type: p.discountType,
      discount: Number(p.discount),
      discount_amount: Number(p.discountAmount),
      price: Number(p.price),
      status: p.status,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
      item: itemMap.get(p.itemId) ?? null,
    };
  }

  private async itemMapFor(
    products: FlashSaleProduct[],
  ): Promise<Map<number, Record<string, unknown>>> {
    const ids = products.map((p) => p.itemId);
    if (!ids.length) return new Map();
    const items: Item[] = await this.prisma.item.findMany({
      where: { id: { in: ids } },
    });
    return new Map(items.map((i) => [i.id, itemToWire(i)]));
  }

  private activeWhere(ctx: ZoneContext) {
    const now = new Date();
    return {
      isPublish: 1,
      status: true,
      ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      AND: [
        { OR: [{ startDate: null }, { startDate: { lte: now } }] },
        { OR: [{ endDate: null }, { endDate: { gte: now } }] },
      ],
    };
  }

  // GET /flash-sales — the current active sale with its active products.
  async getFlashSale(ctx: ZoneContext): Promise<Record<string, unknown> | []> {
    const sale = await this.prisma.flashSale.findFirst({
      where: this.activeWhere(ctx),
      orderBy: { id: 'desc' },
    });
    if (!sale) {
      // The client tolerates an empty body; return a null-ish shape.
      return [];
    }
    const products = await this.prisma.flashSaleProduct.findMany({
      where: { flashSaleId: sale.id, status: 1 },
      orderBy: { id: 'asc' },
    });
    const itemMap = await this.itemMapFor(products);
    return this.flashToWire(sale, products, itemMap);
  }

  // GET /flash-sales/items — paginated products for a flash sale.
  async getFlashSaleItems(
    flashSaleId: number,
    offset: number,
  ): Promise<Record<string, unknown>> {
    const sale = await this.prisma.flashSale.findUnique({
      where: { id: flashSaleId },
    });
    const where = { flashSaleId, status: 1 };
    const [total, products] = await Promise.all([
      this.prisma.flashSaleProduct.count({ where }),
      this.prisma.flashSaleProduct.findMany({
        where,
        orderBy: { id: 'asc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    const itemMap = await this.itemMapFor(products);
    return {
      total_size: total,
      limit: PAGE,
      offset,
      flash_sale: sale ? this.flashToWire(sale) : null,
      products: products.map((p) => this.productToWire(p, itemMap)),
    };
  }
}
