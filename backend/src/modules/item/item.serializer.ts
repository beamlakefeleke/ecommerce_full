import { Item, ItemVariant } from '@prisma/client';

type ItemWithVariants = Item & { variants?: ItemVariant[] };

function variantToWire(v: ItemVariant): Record<string, unknown> {
  return {
    id: v.id,
    sku: v.sku,
    attributes: v.attributes ?? {},
    price: Number(v.price),
    stock: v.stock,
    images: v.images ?? [],
    status: v.status,
  };
}

/**
 * Serializes an Item row to the exact JSON keys the Flutter Item.fromJson reads. Shared
 * across item/store/banner/cart/flash_sale/category/order so every embedded item object
 * is identical. Dynamic structures (variations, food_variations, add_ons, choice_options,
 * category_ids) are stored as JSON and passed through unchanged.
 *
 * The generic-catalog keys (attributes, brand, variants, condition, warranty, dimensions)
 * are ADDITIVE: the existing customer app ignores unknown keys, while the new vendor/admin
 * apps and the multi-category customer screens read them. Nothing existing changes.
 */
export function itemToWire(i: ItemWithVariants): Record<string, unknown> {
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
    // ---- generic multi-category catalog (additive) ----
    brand_id: i.brandId,
    attributes: i.attributes ?? {},
    sku: i.sku,
    slug: i.slug,
    condition: i.condition,
    warranty_months: i.warrantyMonths,
    weight_kg: i.weightKg != null ? Number(i.weightKg) : null,
    length_cm: i.lengthCm != null ? Number(i.lengthCm) : null,
    width_cm: i.widthCm != null ? Number(i.widthCm) : null,
    height_cm: i.heightCm != null ? Number(i.heightCm) : null,
    approval_status: i.approvalStatus,
    item_variants: (i.variants ?? []).map(variantToWire),
  };
}
