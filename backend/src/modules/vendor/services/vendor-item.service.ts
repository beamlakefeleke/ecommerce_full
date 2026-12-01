import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { itemToWire } from '../../item/item.serializer';
import {
  CreateVendorItemDto,
  ItemVariantDto,
  UpdateStockDto,
  UpdateVendorItemDto,
} from '../dto/vendor-item.dto';

/**
 * Vendor product management. A vendor acts on items of their own store only (ownership is
 * checked on every call). Items in modules with item_approval_required start `pending`
 * and re-enter moderation when sensitive fields change. Delete is a SOFT delete (trash);
 * only admin staff can permanently delete (item.force_delete).
 */
@Injectable()
export class VendorItemService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    storeId: number,
    opts: { trashed?: boolean; offset: number; limit: number; search?: string },
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ItemWhereInput = {
      storeId,
      deletedAt: opts.trashed ? { not: null } : null,
      ...(opts.search
        ? { name: { contains: opts.search, mode: 'insensitive' } }
        : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.findMany({
        where,
        include: { variants: true },
        orderBy: { id: 'desc' },
        skip: (opts.offset - 1) * opts.limit,
        take: opts.limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(opts.limit),
      offset: opts.offset,
      items: items.map((i) => itemToWire(i)),
    };
  }

  async statusSummary(storeId: number): Promise<Record<string, unknown>> {
    const [draft, pending, approved, rejected, outOfStock, trashed] =
      await Promise.all([
        this.prisma.item.count({ where: { storeId, deletedAt: null, isDraft: true } }),
        this.prisma.item.count({
          where: { storeId, deletedAt: null, approvalStatus: 'pending' },
        }),
        this.prisma.item.count({
          where: { storeId, deletedAt: null, approvalStatus: 'approved' },
        }),
        this.prisma.item.count({
          where: { storeId, deletedAt: null, approvalStatus: 'rejected' },
        }),
        this.prisma.item.count({
          where: { storeId, deletedAt: null, stock: { lte: 0 } },
        }),
        this.prisma.item.count({ where: { storeId, deletedAt: { not: null } } }),
      ]);
    return {
      draft,
      pending_approval: pending,
      approved,
      rejected,
      out_of_stock: outOfStock,
      trashed,
    };
  }

  async get(storeId: number, itemId: number): Promise<Record<string, unknown>> {
    const item = await this.ownItem(storeId, itemId, true);
    return itemToWire(item);
  }

  async create(
    storeId: number,
    dto: CreateVendorItemDto,
  ): Promise<Record<string, unknown>> {
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      throw new NotFoundException({
        message: 'Store not found',
        errors: [{ code: 'not_found', message: 'Store not found' }],
      });
    }
    const module = store.moduleId
      ? await this.prisma.module.findUnique({ where: { id: store.moduleId } })
      : null;
    const needsApproval = module?.itemApprovalRequired ?? false;

    const item = await this.prisma.item.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        categoryId: dto.sub_category_id ?? dto.category_id,
        brandId: dto.brand_id ?? null,
        price: new Prisma.Decimal(dto.price),
        tax: dto.tax ?? 0,
        discount: new Prisma.Decimal(dto.discount ?? 0),
        discountType: dto.discount_type ?? null,
        stock: dto.stock ?? 0,
        attributes: (dto.attributes ?? {}) as Prisma.InputJsonValue,
        condition: dto.condition ?? 'new',
        warrantyMonths: dto.warranty_months ?? null,
        weightKg: dto.weight_kg != null ? new Prisma.Decimal(dto.weight_kg) : null,
        images: dto.images ?? [],
        image: dto.images?.[0] ?? null,
        storeId,
        storeName: store.name,
        zoneId: store.zoneId,
        moduleId: store.moduleId,
        moduleType: module?.moduleType ?? null,
        isDraft: dto.is_draft ?? false,
        approvalStatus: needsApproval ? 'pending' : 'approved',
        status: true,
        variants: dto.variants?.length
          ? { create: dto.variants.map((v) => this.variantData(v)) }
          : undefined,
      },
      include: { variants: true },
    });

    if (needsApproval) {
      await this.openItemApproval(item.id, storeId);
    }
    return itemToWire(item);
  }

  async update(
    storeId: number,
    itemId: number,
    dto: UpdateVendorItemDto,
  ): Promise<Record<string, unknown>> {
    const existing = await this.ownItem(storeId, itemId);
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    const module = store?.moduleId
      ? await this.prisma.module.findUnique({ where: { id: store.moduleId } })
      : null;
    const needsApproval = module?.itemApprovalRequired ?? false;

    // Sensitive change (name / price / images / category) re-enters moderation.
    const sensitiveChanged =
      needsApproval &&
      (dto.name !== existing.name ||
        Number(dto.price) !== Number(existing.price) ||
        (dto.sub_category_id ?? dto.category_id) !== existing.categoryId);

    const updated = await this.prisma.item.update({
      where: { id: itemId },
      data: {
        name: dto.name,
        description: dto.description ?? null,
        categoryId: dto.sub_category_id ?? dto.category_id,
        brandId: dto.brand_id ?? null,
        price: new Prisma.Decimal(dto.price),
        tax: dto.tax ?? existing.tax,
        discount: new Prisma.Decimal(dto.discount ?? 0),
        discountType: dto.discount_type ?? null,
        stock: dto.stock ?? existing.stock,
        attributes: (dto.attributes ?? {}) as Prisma.InputJsonValue,
        condition: dto.condition ?? existing.condition,
        warrantyMonths: dto.warranty_months ?? existing.warrantyMonths,
        weightKg: dto.weight_kg != null ? new Prisma.Decimal(dto.weight_kg) : existing.weightKg,
        images: dto.images ?? existing.images,
        image: dto.images?.[0] ?? existing.image,
        isDraft: dto.is_draft ?? existing.isDraft,
        ...(sensitiveChanged
          ? { approvalStatus: 'pending', rejectionReason: null }
          : {}),
      },
      include: { variants: true },
    });

    // Replace variants wholesale when provided.
    if (dto.variants) {
      await this.prisma.itemVariant.deleteMany({ where: { itemId } });
      if (dto.variants.length) {
        await this.prisma.itemVariant.createMany({
          data: dto.variants.map((v) => ({ ...this.variantData(v), itemId })),
        });
      }
    }

    if (sensitiveChanged) await this.openItemApproval(itemId, storeId);
    return itemToWire(updated);
  }

  async updateStock(
    storeId: number,
    itemId: number,
    dto: UpdateStockDto,
  ): Promise<{ message: string }> {
    await this.ownItem(storeId, itemId);
    if (dto.variant_id) {
      await this.prisma.itemVariant.updateMany({
        where: { id: dto.variant_id, itemId },
        data: { stock: dto.stock },
      });
    } else {
      await this.prisma.item.update({
        where: { id: itemId },
        data: { stock: dto.stock },
      });
    }
    return { message: 'Stock updated' };
  }

  async setStatus(
    storeId: number,
    itemId: number,
    status: boolean,
  ): Promise<{ message: string }> {
    await this.ownItem(storeId, itemId);
    await this.prisma.item.update({ where: { id: itemId }, data: { status } });
    return { message: 'Status updated' };
  }

  /** Soft delete to trash (vendor). Hidden from customers; kept for order history. */
  async softDelete(
    storeId: number,
    itemId: number,
    actorType: 'vendor' | 'vendor_employee',
    actorId: number,
  ): Promise<{ message: string }> {
    await this.ownItem(storeId, itemId);
    await this.prisma.item.update({
      where: { id: itemId },
      data: {
        deletedAt: new Date(),
        deletedByType: actorType,
        deletedById: actorId,
        status: false,
      },
    });
    return { message: 'Item moved to trash' };
  }

  async restore(storeId: number, itemId: number): Promise<{ message: string }> {
    await this.ownItem(storeId, itemId, false, true);
    await this.prisma.item.update({
      where: { id: itemId },
      data: { deletedAt: null, deletedByType: null, deletedById: null },
    });
    return { message: 'Item restored' };
  }

  // ---- helpers ----

  private variantData(v: ItemVariantDto) {
    return {
      sku: v.sku ?? null,
      attributes: (v.attributes ?? {}) as Prisma.InputJsonValue,
      price: new Prisma.Decimal(v.price),
      stock: v.stock,
      images: v.images ?? [],
    };
  }

  private async openItemApproval(itemId: number, storeId: number): Promise<void> {
    await this.prisma.approvalRequest.create({
      data: {
        subjectType: 'item',
        subjectId: itemId,
        storeId,
        requestedByType: 'vendor',
        status: 'pending',
        actions: {
          create: { action: 'submitted', actorType: 'vendor' },
        },
      },
    });
  }

  private async ownItem(
    storeId: number,
    itemId: number,
    includeVariants = false,
    allowTrashed = false,
  ) {
    const item = await this.prisma.item.findUnique({
      where: { id: itemId },
      include: includeVariants ? { variants: true } : undefined,
    });
    if (!item || item.storeId !== storeId) {
      throw new NotFoundException({
        message: 'Item not found',
        errors: [{ code: 'not_found', message: 'Item not found' }],
      });
    }
    if (!allowTrashed && item.deletedAt) {
      throw new ForbiddenException({
        message: 'This item is in the trash',
        errors: [{ code: 'item', message: 'Item is in trash' }],
      });
    }
    return item;
  }
}
