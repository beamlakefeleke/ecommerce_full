import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CartItem, Prisma } from '@prisma/client';
import { PrismaService } from '@core/prisma/prisma.service';
import { itemToWire } from '@modules/item/item.serializer';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateQuantityDto } from './dto/update-quantity.dto';

/** Identifies the cart owner: a logged-in customer OR a guest (guest_id query param). */
export interface CartOwner {
  customerId?: number;
  guestId?: string;
}

/**
 * Cart business logic. Reproduces the Flutter cart data source:
 *   GET    /customer/cart/list           -> OnlineCartModel[]
 *   POST   /customer/cart/add            -> OnlineCartModel[]  (returns full list)
 *   PUT    /customer/cart/update         -> OnlineCartModel[]
 *   PUT    /customer/cart/update/:id     -> 200 (price/quantity patch)
 *   DELETE /customer/cart/remove-item/:id-> 200
 *   DELETE /customer/cart/remove         -> 200 (clear)
 * Each is scoped to the owner resolved from the bearer token or the guest_id query param.
 */
@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  private ownerWhere(owner: CartOwner): Prisma.CartItemWhereInput {
    if (owner.customerId) return { customerId: owner.customerId };
    if (owner.guestId) return { guestId: owner.guestId };
    throw new BadRequestException({
      message: 'Missing authentication or guest_id',
      errors: [{ code: 'auth', message: 'Login or supply guest_id' }],
    });
  }

  /** Serialize a row to the exact keys the client's OnlineCartModel.fromJson reads. */
  private toWire(
    c: CartItem,
    item: Record<string, unknown> | null,
  ): Record<string, unknown> {
    return {
      id: c.id,
      user_id: c.customerId,
      module_id: c.moduleId,
      item_id: c.itemId,
      is_guest: c.guestId != null,
      add_on_ids: c.addOnIds,
      add_on_qtys: c.addOnQtys,
      item_type: c.itemType,
      price: Number(c.price),
      quantity: c.quantity,
      variation: c.variation ?? [],
      created_at: c.createdAt,
      updated_at: c.updatedAt,
      item, // resolved from the item module
    };
  }

  private async fullList(owner: CartOwner): Promise<unknown[]> {
    const rows = await this.prisma.cartItem.findMany({
      where: this.ownerWhere(owner),
      orderBy: { id: 'asc' },
    });
    const itemIds = rows
      .map((r) => r.itemId)
      .filter((id): id is number => id != null);
    const items = itemIds.length
      ? await this.prisma.item.findMany({ where: { id: { in: itemIds } } })
      : [];
    const itemMap = new Map(items.map((i) => [i.id, itemToWire(i)]));
    return rows.map((r) =>
      this.toWire(r, r.itemId != null ? (itemMap.get(r.itemId) ?? null) : null),
    );
  }

  async list(owner: CartOwner): Promise<unknown[]> {
    return this.fullList(owner);
  }

  async add(owner: CartOwner, dto: AddToCartDto): Promise<unknown[]> {
    await this.prisma.cartItem.create({
      data: {
        customerId: owner.customerId ?? null,
        guestId: owner.guestId ?? null,
        itemId: dto.item_id ?? null,
        itemCampaignId: dto.item_campaign_id ?? null,
        itemType: dto.item_type ?? null,
        model: dto.model ?? null,
        price: new Prisma.Decimal(dto.price || '0'),
        quantity: dto.quantity,
        variant: dto.variant ?? null,
        variation: (dto.variation ?? []) as unknown as Prisma.InputJsonValue,
        addOnIds: dto.add_on_ids ?? [],
        addOnQtys: dto.add_on_qtys ?? [],
        addOns: (dto.add_ons ?? []) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.fullList(owner);
  }

  // The client calls update (no id) to replace an existing line identified by cart_id.
  async update(owner: CartOwner, dto: AddToCartDto): Promise<unknown[]> {
    if (!dto.cart_id) {
      throw new BadRequestException({
        message: 'cart_id is required to update',
        errors: [{ code: 'cart_id', message: 'cart_id is required' }],
      });
    }
    const existing = await this.prisma.cartItem.findFirst({
      where: { id: dto.cart_id, ...this.ownerWhere(owner) },
    });
    if (!existing) {
      throw new NotFoundException({
        message: 'Cart item not found',
        errors: [{ code: 'not_found', message: 'Cart item not found' }],
      });
    }
    await this.prisma.cartItem.update({
      where: { id: dto.cart_id },
      data: {
        itemId: dto.item_id ?? existing.itemId,
        itemCampaignId: dto.item_campaign_id ?? existing.itemCampaignId,
        itemType: dto.item_type ?? existing.itemType,
        model: dto.model ?? existing.model,
        price: new Prisma.Decimal(dto.price || existing.price.toString()),
        quantity: dto.quantity,
        variant: dto.variant ?? existing.variant,
        variation: (dto.variation ??
          existing.variation ??
          []) as unknown as Prisma.InputJsonValue,
        addOnIds: dto.add_on_ids ?? existing.addOnIds,
        addOnQtys: dto.add_on_qtys ?? existing.addOnQtys,
        addOns: (dto.add_ons ??
          existing.addOns ??
          []) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.fullList(owner);
  }

  async updateQuantity(
    owner: CartOwner,
    cartId: number,
    dto: UpdateQuantityDto,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.cartItem.findFirst({
      where: { id: cartId, ...this.ownerWhere(owner) },
    });
    if (!existing) {
      throw new NotFoundException({
        message: 'Cart item not found',
        errors: [{ code: 'not_found', message: 'Cart item not found' }],
      });
    }
    await this.prisma.cartItem.update({
      where: { id: cartId },
      data: {
        price: new Prisma.Decimal(dto.price),
        quantity: dto.quantity,
      },
    });
    return { message: 'Cart updated' };
  }

  async removeItem(
    owner: CartOwner,
    cartId: number,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.cartItem.findFirst({
      where: { id: cartId, ...this.ownerWhere(owner) },
    });
    if (!existing) {
      throw new NotFoundException({
        message: 'Cart item not found',
        errors: [{ code: 'not_found', message: 'Cart item not found' }],
      });
    }
    await this.prisma.cartItem.delete({ where: { id: cartId } });
    return { message: 'Item removed' };
  }

  async clear(owner: CartOwner): Promise<{ message: string }> {
    await this.prisma.cartItem.deleteMany({ where: this.ownerWhere(owner) });
    return { message: 'Cart cleared' };
  }
}
