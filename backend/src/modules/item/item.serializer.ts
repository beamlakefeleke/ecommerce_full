import { Item } from '@prisma/client';

/**
 * Serializes an Item row to the exact JSON keys the Flutter Item.fromJson reads. Shared
 * across item/store/banner/cart/flash_sale/category/order so every embedded item object
 * is identical. Dynamic structures (variations, food_variations, add_ons, choice_options,
 * category_ids) are stored as JSON and passed through unchanged.
 */
export function itemToWire(i: Item): Record<string, unknown> {
  return {
    id: i.id,
    name: i.name,
    description: i.description,
    image: i.image,
    images: i.images ?? [],
    category_id: i.categoryId,
    category_ids: i.categoryIds ?? [],
    variations: i.variations ?? [],
    food_variations: i.foodVariations ?? [],
    add_ons: i.addOns ?? [],
    choice_options: i.choiceOptions ?? [],
    price: Number(i.price),
    tax: i.tax,
    discount: Number(i.discount),
    discount_type: i.discountType,
    available_time_starts: i.availableTimeStarts,
    available_time_ends: i.availableTimeEnds,
    available_date_starts: i.availableDateStarts,
    store_id: i.storeId,
    store_name: i.storeName,
    zone_id: i.zoneId,
    store_discount: Number(i.storeDiscount),
    schedule_order: i.scheduleOrder,
    avg_rating: i.avgRating,
    rating_count: i.ratingCount,
    veg: i.veg,
    module_id: i.moduleId,
    module_type: i.moduleType,
    unit_type: i.unitType,
    stock: i.stock,
    organic: i.organic,
    maximum_cart_quantity: i.maximumCartQuantity,
    flash_sale: i.flashSale,
    created_at: i.createdAt,
    updated_at: i.updatedAt,
  };
}
