import { DeliveryMan, Order } from '@prisma/client';

/**
 * Serializes an Order to the exact keys the Flutter OrderModel.fromJson reads. This fixes
 * bug B1: the client calls `.toDouble()` on several amounts without a null check
 * (`store_discount_amount`, `delivery_charge`, `dm_tips`, `order_amount`,
 * `coupon_discount_amount`, `total_tax_amount`), so every one of those MUST be present and
 * numeric or the order list / tracking screen crashes. All money fields default to 0.
 *
 * Embeds (`store`, `delivery_man`, `delivery_address`) are optional; when absent they are
 * sent as null, which the client tolerates. `details_count` is the number of line items.
 */

interface OrderWireExtras {
  store?: Record<string, unknown> | null;
  deliveryMan?: DeliveryMan | null;
  detailsCount?: number;
}

function num(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function deliveryManToWire(d: DeliveryMan): Record<string, unknown> {
  return {
    id: d.id,
    f_name: d.fName,
    l_name: d.lName,
    phone: d.phone,
    email: d.email,
    image: d.image,
    zone_id: d.zoneId,
    active: d.isOnline ? 1 : 0,
    available: d.isAvailable ? 1 : 0,
    avg_rating: d.avgRating,
    rating_count: d.ratingCount,
    lat: d.latitude != null ? String(d.latitude) : null,
    lng: d.longitude != null ? String(d.longitude) : null,
    location: null,
  };
}

export function orderToWire(
  o: Order,
  extras: OrderWireExtras = {},
): Record<string, unknown> {
  return {
    id: o.id,
    user_id: o.customerId,
    order_amount: num(o.orderAmount),
    coupon_discount_amount: num(o.couponDiscount),
    coupon_discount_title: o.couponDiscountTitle,
    payment_status: o.paymentStatus,
    order_status: o.orderStatus,
    total_tax_amount: num(o.taxAmount),
    payment_method: o.paymentMethod,
    transaction_reference: null,
    delivery_address_id: null,
    delivery_man_id: o.deliveryManId,
    coupon_code: o.couponCode,
    order_note: o.orderNote,
    order_type: o.orderType,
    checked: 1,
    store_id: o.storeId,
    created_at: o.createdAt,
    updated_at: o.updatedAt,
    delivery_charge: num(o.deliveryCharge),
    schedule_at: o.scheduleAt,
    callback: null,
    otp: o.otp,
    pending: o.pendingAt,
    accepted: o.acceptedAt,
    confirmed: o.confirmedAt,
    processing: o.processingAt,
    handover: o.handoverAt,
    picked_up: o.pickedUpAt,
    delivered: o.deliveredAt,
    canceled: o.canceledAt,
    refund_requested: o.refundRequestedAt,
    refunded: o.refundedAt,
    scheduled: o.scheduled,
    store_discount_amount: num(o.storeDiscountAmount),
    failed: o.failedAt,
    delivery_status: o.deliveryStatus,
    dm_tips: num(o.dmTips),
    distance: num(o.distance),
    module_type: null,
    module_id: o.moduleId,
    zone_id: o.zoneId,
    order_attachment: o.orderAttachment,
    order_proof: o.orderProof ?? [],
    parcel_category: null,
    charge_payer: o.chargePayer,
    processing_time: o.processingTime,
    cutlery: o.cutlery,
    unavailable_item_note: o.unavailableItemNote,
    delivery_instruction: o.deliveryInstruction,
    prescription_order: o.isPrescription,
    tax_status: null,
    cancellation_reason: o.cancellationReason,
    refund_cancellation_note: null,
    refund_customer_note: o.refundReason,
    refund: null,
    offline_payment: null,
    details_count: extras.detailsCount ?? 0,
    store: extras.store ?? null,
    delivery_man: extras.deliveryMan ? deliveryManToWire(extras.deliveryMan) : null,
    delivery_address: {
      address: o.address,
      address_type: o.addressType,
      contact_person_name: o.contactPersonName,
      contact_person_number: o.contactPersonNumber,
      contact_person_email: o.contactPersonEmail,
      latitude: o.latitude,
      longitude: o.longitude,
      road: o.road,
      house: o.house,
      floor: o.floor,
    },
    receiver_details: o.receiverDetails ?? null,
  };
}
