import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@core/prisma/prisma.service';
import { itemToWire } from '@modules/item/item.serializer';
import { storeToWire } from '@modules/store/store.serializer';

/**
 * Favourite (wishlist) business logic. Reproduces the Flutter favourite data source:
 *   GET    /customer/wish-list            -> { item: [...], store: [...] }
 *   POST   /customer/wish-list/add?item_id=|store_id=    -> { message }
 *   DELETE /customer/wish-list/remove?item_id=|store_id= -> { message }
 *
 * Full item/store objects in the list resolve once those modules exist; the stored
 * item_id/store_id keep the linkage and the add/remove flows are fully functional.
 */
@Injectable()
export class FavouriteService {
  constructor(private readonly prisma: PrismaService) {}

  async getList(
    customerId: number,
  ): Promise<{ item: unknown[]; store: unknown[] }> {
    const rows = await this.prisma.favourite.findMany({
      where: { customerId },
      orderBy: { id: 'desc' },
    });
    const itemIds = rows
      .map((r) => r.itemId)
      .filter((id): id is number => id != null);
    const storeIds = rows
      .map((r) => r.storeId)
      .filter((id): id is number => id != null);

    const [items, stores] = await Promise.all([
      itemIds.length
        ? this.prisma.item.findMany({ where: { id: { in: itemIds } } })
        : Promise.resolve([]),
      storeIds.length
        ? this.prisma.store.findMany({
            where: { id: { in: storeIds } },
            include: { discounts: { take: 1 }, schedules: true },
          })
        : Promise.resolve([]),
    ]);

    return {
      item: items.map((i) => itemToWire(i)),
      store: stores.map((s) => storeToWire(s)),
    };
  }

  async add(
    customerId: number,
    id: number,
    isStore: boolean,
  ): Promise<{ message: string }> {
    try {
      await this.prisma.favourite.create({
        data: {
          customerId,
          itemId: isStore ? null : id,
          storeId: isStore ? id : null,
        },
      });
    } catch (e) {
      // Unique constraint -> already favourited; treat as idempotent success.
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException({
          message: 'Already in wishlist',
          errors: [{ code: 'wishlist', message: 'Already in wishlist' }],
        });
      }
      throw e;
    }
    return { message: 'Added to wishlist successfully' };
  }

  async remove(
    customerId: number,
    id: number,
    isStore: boolean,
  ): Promise<{ message: string }> {
    await this.prisma.favourite.deleteMany({
      where: isStore
        ? { customerId, storeId: id }
        : { customerId, itemId: id },
    });
    return { message: 'Removed from wishlist successfully' };
  }

  /** Clear on logout (the client dispatches FavouriteCleared). */
  async clear(customerId: number): Promise<void> {
    await this.prisma.favourite.deleteMany({ where: { customerId } });
  }
}
