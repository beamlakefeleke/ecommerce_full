import { Injectable } from '@nestjs/common';
import { Review } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  SubmitDeliveryManReviewDto,
  SubmitReviewDto,
} from './dto/submit-review.dto';

/**
 * Review business logic. Reproduces the Flutter review data source:
 *   GET  /stores/reviews?store_id= -> ReviewModel[]
 *   POST /items/reviews/submit         -> { message }
 *   POST /delivery-man/reviews/submit  -> { message }
 *
 * Submitting an item review recomputes the item's and store's avg_rating/rating_count.
 */
@Injectable()
export class ReviewService {
  constructor(private readonly prisma: PrismaService) {}

  private toWire(
    r: Review,
    itemName: string | null,
    itemImage: string | null,
    customerName: string | null,
  ): Record<string, unknown> {
    return {
      id: r.id,
      comment: r.comment,
      rating: r.rating,
      item_name: itemName,
      item_image: itemImage,
      customer_name: customerName,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    };
  }

  async getStoreReviews(storeId: number): Promise<unknown[]> {
    const reviews = await this.prisma.review.findMany({
      where: { storeId },
      orderBy: { id: 'desc' },
      take: 100,
    });
    const itemIds = reviews
      .map((r) => r.itemId)
      .filter((id): id is number => id != null);
    const customerIds = reviews.map((r) => r.customerId);

    const [items, customers] = await Promise.all([
      itemIds.length
        ? this.prisma.item.findMany({ where: { id: { in: itemIds } } })
        : Promise.resolve([]),
      this.prisma.customer.findMany({ where: { id: { in: customerIds } } }),
    ]);
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const custMap = new Map(customers.map((c) => [c.id, c]));

    return reviews.map((r) => {
      const item = r.itemId != null ? itemMap.get(r.itemId) : undefined;
      const cust = custMap.get(r.customerId);
      return this.toWire(
        r,
        item?.name ?? null,
        item?.image ?? null,
        cust ? [cust.fName, cust.lName].filter(Boolean).join(' ') : null,
      );
    });
  }

  async submitReview(
    customerId: number,
    dto: SubmitReviewDto,
    attachment: string[],
  ): Promise<{ message: string }> {
    const item = await this.prisma.item.findUnique({
      where: { id: dto.item_id },
    });
    await this.prisma.review.create({
      data: {
        customerId,
        itemId: dto.item_id,
        storeId: item?.storeId ?? null,
        orderId: dto.order_id ?? null,
        comment: dto.comment ?? null,
        rating: dto.rating,
        attachment,
      },
    });
    await this.recomputeItemRating(dto.item_id);
    if (item?.storeId) await this.recomputeStoreRating(item.storeId);
    return { message: 'Review submitted successfully' };
  }

  async submitDeliveryManReview(
    customerId: number,
    dto: SubmitDeliveryManReviewDto,
    attachment: string[],
  ): Promise<{ message: string }> {
    await this.prisma.review.create({
      data: {
        customerId,
        deliveryManId: dto.delivery_man_id,
        orderId: dto.order_id ?? null,
        comment: dto.comment ?? null,
        rating: dto.rating,
        attachment,
      },
    });
    return { message: 'Review submitted successfully' };
  }

  private async recomputeItemRating(itemId: number): Promise<void> {
    const agg = await this.prisma.review.aggregate({
      where: { itemId },
      _avg: { rating: true },
      _count: { _all: true },
    });
    await this.prisma.item.update({
      where: { id: itemId },
      data: {
        avgRating: agg._avg.rating ?? 0,
        ratingCount: agg._count._all,
        reviewCount: agg._count._all,
      },
    });
  }

  private async recomputeStoreRating(storeId: number): Promise<void> {
    const agg = await this.prisma.review.aggregate({
      where: { storeId },
      _avg: { rating: true },
      _count: { _all: true },
    });
    await this.prisma.store.update({
      where: { id: storeId },
      data: {
        avgRating: agg._avg.rating ?? 0,
        ratingCount: agg._count._all,
      },
    });
  }
}
