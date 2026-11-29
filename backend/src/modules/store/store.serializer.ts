import {
  Prisma,
  Store,
  StoreDiscount,
  StoreSchedule,
} from '@prisma/client';

type StoreWithRelations = Store & {
  discounts?: StoreDiscount[];
  schedules?: StoreSchedule[];
};

function discountToWire(d: StoreDiscount): Record<string, unknown> {
  return {
    id: d.id,
    start_date: d.startDate,
    end_date: d.endDate,
    start_time: d.startTime,
    end_time: d.endTime,
    min_purchase: Number(d.minPurchase),
    max_discount: Number(d.maxDiscount),
    discount: Number(d.discount),
    discount_type: d.discountType,
    store_id: d.storeId,
  };
}

function scheduleToWire(s: StoreSchedule): Record<string, unknown> {
  return {
    id: s.id,
    store_id: s.storeId,
    day: s.day,
    opening_time: s.openingTime,
    closing_time: s.closingTime,
  };
}

/**
 * Serializes a Store row (with optional discount/schedule relations) to the exact JSON
 * keys the Flutter Store.fromJson reads. Shared across store/banner/cart/checkout/search.
 */
export function storeToWire(s: StoreWithRelations): Record<string, unknown> {
  const num = (d: Prisma.Decimal) => Number(d);
  return {
    id: s.id,
    name: s.name,
    phone: s.phone,
    email: s.email,
    logo: s.logo ?? '',
    latitude: s.latitude,
    longitude: s.longitude,
    address: s.address,
    minimum_order: num(s.minimumOrder),
    currency: s.currency,
    free_delivery: s.freeDelivery,
    cover_photo: s.coverPhoto ?? '',
    delivery: s.delivery,
    take_away: s.takeAway,
    schedule_order: s.scheduleOrder,
    avg_rating: s.avgRating,
    tax: s.tax,
    rating_count: s.ratingCount,
    self_delivery_system: s.selfDeliverySystem,
    pos_system: s.posSystem,
    minimum_shipping_charge: num(s.minimumShippingCharge),
    maximum_shipping_charge: num(s.maximumShippingCharge),
    per_km_shipping_charge: num(s.perKmShippingCharge),
    open: s.open,
    active: s.active,
    featured: s.featured,
    zone_id: s.zoneId,
    delivery_time: s.deliveryTime,
    veg: s.veg,
    non_veg: s.nonVeg,
    module_id: s.moduleId,
    order_place_to_schedule_interval: s.orderPlaceToScheduleInterval,
    category_ids: s.categoryIds ?? [],
    discount: s.discounts && s.discounts.length ? discountToWire(s.discounts[0]) : null,
    schedules: (s.schedules ?? []).map(scheduleToWire),
    vendor_id: s.vendorId,
    prescription_order: s.prescriptionOrder,
    cutlery: s.cutlery,
    slug: s.slug,
    announcement: s.announcement,
    announcement_message: s.announcementMessage,
    total_items: 0,
  };
}
