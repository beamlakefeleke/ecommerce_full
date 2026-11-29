-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "SocialMedium" AS ENUM ('google', 'facebook', 'apple');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('phone_verification', 'password_reset', 'email_verification');

-- CreateEnum
CREATE TYPE "ItemDiscountType" AS ENUM ('percent', 'amount');

-- CreateEnum
CREATE TYPE "LoyaltyTransactionType" AS ENUM ('order_place', 'point_to_wallet', 'admin_bonus', 'refund');

-- CreateEnum
CREATE TYPE "CouponType" AS ENUM ('default', 'first_order', 'free_delivery', 'store_wise', 'zone_wise');

-- CreateEnum
CREATE TYPE "CouponDiscountType" AS ENUM ('percent', 'amount');

-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('delivery', 'take_away', 'parcel');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('pending', 'confirmed', 'processing', 'handover', 'picked_up', 'delivered', 'canceled', 'refund_requested', 'refunded', 'failed');

-- CreateEnum
CREATE TYPE "ChatPartyType" AS ENUM ('customer', 'admin', 'vendor', 'delivery_man');

-- CreateEnum
CREATE TYPE "BannerType" AS ENUM ('store_wise', 'item_wise', 'default', 'featured', 'taxi');

-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "f_name" TEXT,
    "l_name" TEXT,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "password" TEXT,
    "is_phone_verified" BOOLEAN NOT NULL DEFAULT false,
    "is_email_verified" BOOLEAN NOT NULL DEFAULT false,
    "ref_code" TEXT NOT NULL,
    "referred_by" TEXT,
    "social_medium" "SocialMedium",
    "social_unique_id" TEXT,
    "cm_firebase_token" TEXT,
    "image" TEXT,
    "notification_on" BOOLEAN NOT NULL DEFAULT true,
    "wallet_balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "loyalty_point" INTEGER NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "interest_category_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_addresses" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "address_type" TEXT,
    "contact_person_name" TEXT,
    "contact_person_number" TEXT,
    "contact_person_email" TEXT,
    "address" TEXT,
    "additional_address" TEXT,
    "latitude" TEXT,
    "longitude" TEXT,
    "zone_id" INTEGER,
    "zone_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "area_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "road" TEXT,
    "house" TEXT,
    "floor" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guests" (
    "id" TEXT NOT NULL,
    "fcm_token" TEXT,
    "contact_number" TEXT,
    "merged_customer" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER,
    "guest_id" TEXT,
    "module_id" INTEGER,
    "item_id" INTEGER,
    "item_campaign_id" INTEGER,
    "item_type" TEXT,
    "model" TEXT,
    "price" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "variant" TEXT,
    "variation" JSONB,
    "add_on_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "add_on_qtys" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "add_ons" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "ip" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "purpose" "OtpPurpose" NOT NULL,
    "code_hash" TEXT NOT NULL,
    "reset_token" TEXT,
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stores" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "logo" TEXT,
    "latitude" TEXT,
    "longitude" TEXT,
    "address" TEXT,
    "minimum_order" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currency" TEXT,
    "free_delivery" BOOLEAN NOT NULL DEFAULT false,
    "cover_photo" TEXT,
    "delivery" BOOLEAN NOT NULL DEFAULT true,
    "take_away" BOOLEAN NOT NULL DEFAULT false,
    "schedule_order" BOOLEAN NOT NULL DEFAULT false,
    "avg_rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "featured" INTEGER NOT NULL DEFAULT 0,
    "zone_id" INTEGER,
    "self_delivery_system" INTEGER NOT NULL DEFAULT 0,
    "pos_system" BOOLEAN NOT NULL DEFAULT false,
    "minimum_shipping_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "maximum_shipping_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "per_km_shipping_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "open" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "delivery_time" TEXT,
    "category_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "veg" INTEGER NOT NULL DEFAULT 0,
    "non_veg" INTEGER NOT NULL DEFAULT 0,
    "module_id" INTEGER,
    "order_place_to_schedule_interval" INTEGER NOT NULL DEFAULT 0,
    "vendor_id" INTEGER,
    "prescription_order" BOOLEAN NOT NULL DEFAULT false,
    "cutlery" BOOLEAN NOT NULL DEFAULT false,
    "slug" TEXT,
    "announcement" INTEGER NOT NULL DEFAULT 0,
    "announcement_message" TEXT,
    "featured_store" BOOLEAN NOT NULL DEFAULT false,
    "popular" INTEGER NOT NULL DEFAULT 0,
    "new_store" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_discounts" (
    "id" SERIAL NOT NULL,
    "store_id" INTEGER NOT NULL,
    "start_date" TEXT,
    "end_date" TEXT,
    "start_time" TEXT,
    "end_time" TEXT,
    "min_purchase" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "max_discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_type" TEXT NOT NULL DEFAULT 'percent',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_discounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_schedules" (
    "id" SERIAL NOT NULL,
    "store_id" INTEGER NOT NULL,
    "day" INTEGER NOT NULL,
    "opening_time" TEXT NOT NULL,
    "closing_time" TEXT NOT NULL,

    CONSTRAINT "store_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_banners" (
    "id" SERIAL NOT NULL,
    "store_id" INTEGER NOT NULL,
    "image" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_banners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "image" TEXT,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "category_id" INTEGER,
    "category_ids" JSONB,
    "variations" JSONB,
    "food_variations" JSONB,
    "add_ons" JSONB,
    "choice_options" JSONB,
    "price" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_type" TEXT,
    "available_time_starts" TEXT,
    "available_time_ends" TEXT,
    "available_date_starts" TEXT,
    "store_id" INTEGER,
    "store_name" TEXT,
    "zone_id" INTEGER,
    "store_discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "schedule_order" BOOLEAN NOT NULL DEFAULT false,
    "avg_rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "veg" INTEGER NOT NULL DEFAULT 0,
    "module_id" INTEGER,
    "module_type" TEXT,
    "unit_type" TEXT,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "organic" INTEGER NOT NULL DEFAULT 0,
    "maximum_cart_quantity" INTEGER,
    "flash_sale" INTEGER NOT NULL DEFAULT 0,
    "popular" INTEGER NOT NULL DEFAULT 0,
    "recommended" BOOLEAN NOT NULL DEFAULT false,
    "basic_medicine" BOOLEAN NOT NULL DEFAULT false,
    "common_condition_id" INTEGER,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "common_conditions" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "image" TEXT,
    "module_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "common_conditions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flash_sales" (
    "id" SERIAL NOT NULL,
    "module_id" INTEGER,
    "title" TEXT,
    "is_publish" INTEGER NOT NULL DEFAULT 1,
    "admin_discount_percentage" INTEGER NOT NULL DEFAULT 0,
    "vendor_discount_percentage" INTEGER NOT NULL DEFAULT 0,
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flash_sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flash_sale_products" (
    "id" SERIAL NOT NULL,
    "flash_sale_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "sold" INTEGER NOT NULL DEFAULT 0,
    "available_stock" INTEGER NOT NULL DEFAULT 0,
    "discount_type" TEXT NOT NULL DEFAULT 'percent',
    "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "price" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flash_sale_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_notifications" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER,
    "zone_id" INTEGER,
    "module_id" INTEGER,
    "title" TEXT,
    "description" TEXT,
    "image" TEXT,
    "type" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_brands" (
    "id" SERIAL NOT NULL,
    "module_id" INTEGER,
    "name" TEXT NOT NULL,
    "logo" TEXT,
    "description" TEXT,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" SERIAL NOT NULL,
    "vehicle_brand_id" INTEGER,
    "vehicle_category_id" INTEGER,
    "vehicle_model_id" INTEGER,
    "name" TEXT,
    "engine_capacity" TEXT,
    "air_condition" INTEGER NOT NULL DEFAULT 0,
    "transmission_type" TEXT,
    "fuel_type" TEXT,
    "vin_number" TEXT,
    "license_plate_number" TEXT,
    "mileage_type" TEXT,
    "hatchbag_capacity" INTEGER,
    "seating_capacity" INTEGER,
    "license_exp_date" TEXT,
    "car_images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "documents" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "module_id" INTEGER,
    "provider_id" INTEGER,
    "zone_id" INTEGER,
    "avg_rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "top_rated" BOOLEAN NOT NULL DEFAULT false,
    "fare" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "vehicle_id" INTEGER,
    "order_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "coupon_discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "coupon_discount_title" TEXT,
    "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
    "order_status" TEXT NOT NULL DEFAULT 'pending',
    "payment_method" TEXT,
    "distance" DECIMAL(10,3) NOT NULL DEFAULT 0,
    "estimated_fare" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "fare_category" TEXT,
    "start_latitude" TEXT,
    "start_longitude" TEXT,
    "end_latitude" TEXT,
    "end_longitude" TEXT,
    "pickup_address" TEXT,
    "destination_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_bonuses" (
    "id" SERIAL NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "bonus_type" TEXT,
    "bonus_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "minimum_add_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "maximum_bonus_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "start_date" TEXT,
    "end_date" TEXT,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallet_bonuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_transactions" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "admin_bonus" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "transaction_type" TEXT NOT NULL,
    "reference" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loyalty_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "favourites" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "item_id" INTEGER,
    "store_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favourites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" SERIAL NOT NULL,
    "title" TEXT,
    "code" TEXT NOT NULL,
    "start_date" TEXT,
    "expire_date" TEXT,
    "min_purchase" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "max_discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_type" TEXT NOT NULL DEFAULT 'amount',
    "coupon_type" TEXT NOT NULL DEFAULT 'default',
    "limit" INTEGER,
    "data" TEXT,
    "store_id" INTEGER,
    "store_name" TEXT,
    "module_id" INTEGER,
    "zone_id" INTEGER,
    "is_taxi" BOOLEAN NOT NULL DEFAULT false,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon_usages" (
    "id" SERIAL NOT NULL,
    "coupon_id" INTEGER NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "used_count" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupon_usages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER,
    "guest_id" TEXT,
    "store_id" INTEGER,
    "order_type" TEXT NOT NULL DEFAULT 'delivery',
    "payment_method" TEXT NOT NULL,
    "order_status" TEXT NOT NULL DEFAULT 'pending',
    "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
    "order_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "coupon_code" TEXT,
    "coupon_discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "delivery_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dm_tips" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "distance" DECIMAL(10,3) NOT NULL DEFAULT 0,
    "schedule_at" TIMESTAMP(3),
    "order_note" TEXT,
    "delivery_instruction" TEXT,
    "unavailable_item_note" TEXT,
    "cutlery" BOOLEAN NOT NULL DEFAULT false,
    "partial_payment" BOOLEAN NOT NULL DEFAULT false,
    "is_buy_now" BOOLEAN NOT NULL DEFAULT false,
    "is_prescription" BOOLEAN NOT NULL DEFAULT false,
    "prescription_images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "order_attachment" TEXT,
    "address" TEXT,
    "address_type" TEXT,
    "contact_person_name" TEXT,
    "contact_person_number" TEXT,
    "contact_person_email" TEXT,
    "latitude" TEXT,
    "longitude" TEXT,
    "road" TEXT,
    "house" TEXT,
    "floor" TEXT,
    "sender_zone_id" INTEGER,
    "parcel_category_id" INTEGER,
    "charge_payer" TEXT,
    "receiver_details" JSONB,
    "coupon_discount_title" TEXT,
    "otp" TEXT,
    "pending" TIMESTAMP(3),
    "accepted" TIMESTAMP(3),
    "confirmed" TIMESTAMP(3),
    "processing" TIMESTAMP(3),
    "handover" TIMESTAMP(3),
    "picked_up" TIMESTAMP(3),
    "delivered" TIMESTAMP(3),
    "canceled" TIMESTAMP(3),
    "refund_requested" TIMESTAMP(3),
    "refunded" TIMESTAMP(3),
    "cancellation_reason" TEXT,
    "refund_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_details" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "item_id" INTEGER,
    "item_campaign_id" INTEGER,
    "item_type" TEXT,
    "price" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "variant" TEXT,
    "variation" JSONB,
    "add_on_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "add_on_qtys" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "add_ons" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "item_id" INTEGER,
    "store_id" INTEGER,
    "delivery_man_id" INTEGER,
    "order_id" INTEGER,
    "comment" TEXT,
    "rating" INTEGER NOT NULL DEFAULT 0,
    "attachment" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parcel_categories" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "image" TEXT,
    "description" TEXT,
    "parcel_per_km_shipping_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "parcel_minimum_shipping_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parcel_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parcel_instructions" (
    "id" SERIAL NOT NULL,
    "instruction" TEXT NOT NULL,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parcel_instructions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_reasons" (
    "id" SERIAL NOT NULL,
    "reason" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "user_type" TEXT NOT NULL DEFAULT 'customer',
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_reasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offline_payment_infos" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "method_id" INTEGER,
    "customer_note" TEXT,
    "info" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "offline_payment_infos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offline_payment_methods" (
    "id" SERIAL NOT NULL,
    "method_name" TEXT NOT NULL,
    "method_fields" JSONB,
    "method_informations" JSONB,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "offline_payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" SERIAL NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "sender_type" "ChatPartyType" NOT NULL DEFAULT 'customer',
    "receiver_id" INTEGER NOT NULL,
    "receiver_type" "ChatPartyType" NOT NULL,
    "last_message_id" INTEGER,
    "last_message_time" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" SERIAL NOT NULL,
    "conversation_id" INTEGER NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "sender_type" "ChatPartyType" NOT NULL,
    "message" TEXT,
    "files" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_seen" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "parent_id" INTEGER NOT NULL DEFAULT 0,
    "module_id" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    "image" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "banners" (
    "id" SERIAL NOT NULL,
    "title" TEXT,
    "type" TEXT NOT NULL DEFAULT 'default',
    "image" TEXT,
    "link" TEXT,
    "module_id" INTEGER,
    "zone_id" INTEGER,
    "store_id" INTEGER,
    "item_id" INTEGER,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "is_taxi" BOOLEAN NOT NULL DEFAULT false,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "other_banners" (
    "id" SERIAL NOT NULL,
    "module_id" INTEGER,
    "key" TEXT NOT NULL,
    "value" TEXT,
    "type" TEXT,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "other_banners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotional_banner_configs" (
    "id" SERIAL NOT NULL,
    "promotional_banner_url" TEXT,
    "basic_section_nearby" TEXT,
    "bottom_section_banner" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "promotional_banner_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zones" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modules" (
    "id" SERIAL NOT NULL,
    "module_name" TEXT NOT NULL,
    "module_type" TEXT NOT NULL,
    "thumbnail" TEXT,
    "icon" TEXT,
    "theme_id" INTEGER,
    "description" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "all_zone_service" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_config" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_subscriptions" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "newsletter_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "html_pages" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "html_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_audit_logs" (
    "id" TEXT NOT NULL,
    "customer_id" INTEGER,
    "event" TEXT NOT NULL,
    "phone" TEXT,
    "ip" TEXT,
    "user_agent" TEXT,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "meta" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_phone_key" ON "customers"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_ref_code_key" ON "customers"("ref_code");

-- CreateIndex
CREATE INDEX "customers_social_medium_social_unique_id_idx" ON "customers"("social_medium", "social_unique_id");

-- CreateIndex
CREATE INDEX "customer_addresses_customer_id_idx" ON "customer_addresses"("customer_id");

-- CreateIndex
CREATE INDEX "customer_addresses_zone_id_idx" ON "customer_addresses"("zone_id");

-- CreateIndex
CREATE INDEX "cart_items_customer_id_idx" ON "cart_items"("customer_id");

-- CreateIndex
CREATE INDEX "cart_items_guest_id_idx" ON "cart_items"("guest_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_customer_id_idx" ON "refresh_tokens"("customer_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_token_hash_idx" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "otp_challenges_phone_purpose_idx" ON "otp_challenges"("phone", "purpose");

-- CreateIndex
CREATE INDEX "otp_challenges_email_purpose_idx" ON "otp_challenges"("email", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "stores_slug_key" ON "stores"("slug");

-- CreateIndex
CREATE INDEX "stores_module_id_zone_id_idx" ON "stores"("module_id", "zone_id");

-- CreateIndex
CREATE INDEX "stores_featured_idx" ON "stores"("featured");

-- CreateIndex
CREATE INDEX "stores_slug_idx" ON "stores"("slug");

-- CreateIndex
CREATE INDEX "store_discounts_store_id_idx" ON "store_discounts"("store_id");

-- CreateIndex
CREATE INDEX "store_schedules_store_id_idx" ON "store_schedules"("store_id");

-- CreateIndex
CREATE INDEX "store_banners_store_id_idx" ON "store_banners"("store_id");

-- CreateIndex
CREATE INDEX "items_store_id_idx" ON "items"("store_id");

-- CreateIndex
CREATE INDEX "items_category_id_idx" ON "items"("category_id");

-- CreateIndex
CREATE INDEX "items_module_id_zone_id_idx" ON "items"("module_id", "zone_id");

-- CreateIndex
CREATE INDEX "items_common_condition_id_idx" ON "items"("common_condition_id");

-- CreateIndex
CREATE INDEX "common_conditions_module_id_idx" ON "common_conditions"("module_id");

-- CreateIndex
CREATE INDEX "flash_sales_module_id_idx" ON "flash_sales"("module_id");

-- CreateIndex
CREATE INDEX "flash_sales_is_publish_idx" ON "flash_sales"("is_publish");

-- CreateIndex
CREATE INDEX "flash_sale_products_flash_sale_id_idx" ON "flash_sale_products"("flash_sale_id");

-- CreateIndex
CREATE INDEX "flash_sale_products_item_id_idx" ON "flash_sale_products"("item_id");

-- CreateIndex
CREATE INDEX "app_notifications_customer_id_idx" ON "app_notifications"("customer_id");

-- CreateIndex
CREATE INDEX "app_notifications_zone_id_idx" ON "app_notifications"("zone_id");

-- CreateIndex
CREATE INDEX "vehicles_vehicle_brand_id_idx" ON "vehicles"("vehicle_brand_id");

-- CreateIndex
CREATE INDEX "vehicles_module_id_zone_id_idx" ON "vehicles"("module_id", "zone_id");

-- CreateIndex
CREATE INDEX "vehicles_top_rated_idx" ON "vehicles"("top_rated");

-- CreateIndex
CREATE INDEX "trips_user_id_idx" ON "trips"("user_id");

-- CreateIndex
CREATE INDEX "trips_order_status_idx" ON "trips"("order_status");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_transactions_transaction_id_key" ON "loyalty_transactions"("transaction_id");

-- CreateIndex
CREATE INDEX "loyalty_transactions_user_id_idx" ON "loyalty_transactions"("user_id");

-- CreateIndex
CREATE INDEX "favourites_customer_id_idx" ON "favourites"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "favourites_customer_id_item_id_key" ON "favourites"("customer_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "favourites_customer_id_store_id_key" ON "favourites"("customer_id", "store_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "coupons_code_idx" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "coupons_is_taxi_idx" ON "coupons"("is_taxi");

-- CreateIndex
CREATE INDEX "coupons_store_id_idx" ON "coupons"("store_id");

-- CreateIndex
CREATE INDEX "coupon_usages_customer_id_idx" ON "coupon_usages"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupon_usages_coupon_id_customer_id_key" ON "coupon_usages"("coupon_id", "customer_id");

-- CreateIndex
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

-- CreateIndex
CREATE INDEX "orders_guest_id_idx" ON "orders"("guest_id");

-- CreateIndex
CREATE INDEX "orders_store_id_idx" ON "orders"("store_id");

-- CreateIndex
CREATE INDEX "orders_order_status_idx" ON "orders"("order_status");

-- CreateIndex
CREATE INDEX "order_details_order_id_idx" ON "order_details"("order_id");

-- CreateIndex
CREATE INDEX "reviews_store_id_idx" ON "reviews"("store_id");

-- CreateIndex
CREATE INDEX "reviews_item_id_idx" ON "reviews"("item_id");

-- CreateIndex
CREATE INDEX "reviews_delivery_man_id_idx" ON "reviews"("delivery_man_id");

-- CreateIndex
CREATE INDEX "order_reasons_kind_idx" ON "order_reasons"("kind");

-- CreateIndex
CREATE UNIQUE INDEX "offline_payment_infos_order_id_key" ON "offline_payment_infos"("order_id");

-- CreateIndex
CREATE INDEX "conversations_sender_id_idx" ON "conversations"("sender_id");

-- CreateIndex
CREATE INDEX "conversations_receiver_id_receiver_type_idx" ON "conversations"("receiver_id", "receiver_type");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_sender_id_sender_type_receiver_id_receiver_ty_key" ON "conversations"("sender_id", "sender_type", "receiver_id", "receiver_type");

-- CreateIndex
CREATE INDEX "chat_messages_conversation_id_idx" ON "chat_messages"("conversation_id");

-- CreateIndex
CREATE INDEX "categories_parent_id_idx" ON "categories"("parent_id");

-- CreateIndex
CREATE INDEX "categories_module_id_idx" ON "categories"("module_id");

-- CreateIndex
CREATE INDEX "banners_module_id_zone_id_idx" ON "banners"("module_id", "zone_id");

-- CreateIndex
CREATE INDEX "banners_featured_idx" ON "banners"("featured");

-- CreateIndex
CREATE INDEX "banners_is_taxi_idx" ON "banners"("is_taxi");

-- CreateIndex
CREATE INDEX "other_banners_module_id_idx" ON "other_banners"("module_id");

-- CreateIndex
CREATE INDEX "other_banners_key_idx" ON "other_banners"("key");

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_subscriptions_email_key" ON "newsletter_subscriptions"("email");

-- CreateIndex
CREATE UNIQUE INDEX "html_pages_key_locale_key" ON "html_pages"("key", "locale");

-- CreateIndex
CREATE INDEX "auth_audit_logs_customer_id_idx" ON "auth_audit_logs"("customer_id");

-- CreateIndex
CREATE INDEX "auth_audit_logs_event_idx" ON "auth_audit_logs"("event");

-- AddForeignKey
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_discounts" ADD CONSTRAINT "store_discounts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_schedules" ADD CONSTRAINT "store_schedules_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_banners" ADD CONSTRAINT "store_banners_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flash_sale_products" ADD CONSTRAINT "flash_sale_products_flash_sale_id_fkey" FOREIGN KEY ("flash_sale_id") REFERENCES "flash_sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_vehicle_brand_id_fkey" FOREIGN KEY ("vehicle_brand_id") REFERENCES "vehicle_brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favourites" ADD CONSTRAINT "favourites_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_usages" ADD CONSTRAINT "coupon_usages_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_details" ADD CONSTRAINT "order_details_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
