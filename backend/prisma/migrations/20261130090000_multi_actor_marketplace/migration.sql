-- =====================================================================================
-- addismart: multi-actor marketplace
--   vendors + vendor staff, delivery men, admin staff + roles, dynamic catalog
--   (unlimited categories, attributes, variants, brands, vehicle listings), approval
--   queue, dispatch (customer-requested driver search, "no driver" state), shared order
--   timeline, commission rules, partner wallets, withdrawals, paid ads, campaigns,
--   returns, support, messaging logs, app versions, business settings.
--
-- Hand-written to match `prisma migrate dev` output for schema.prisma. Sections marked
-- [EXTRA] are things Prisma cannot model (triggers, CHECK constraints, data backfill);
-- Prisma Migrate ignores them in its diff, so they do not cause drift.
--
-- Safe for an existing database: every new NOT NULL column has a default, existing
-- stores/items are back-filled as `approved` so nothing disappears from the customer app.
-- =====================================================================================

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('customer', 'vendor', 'vendor_employee', 'delivery_man', 'admin', 'system');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('pending', 'approved', 'rejected', 'suspended');

-- CreateEnum
CREATE TYPE "ItemApprovalStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "DocumentOwnerType" AS ENUM ('vendor', 'delivery_man');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('pending', 'approved', 'rejected', 'expired');

-- CreateEnum
CREATE TYPE "ApprovalSubjectType" AS ENUM ('vendor', 'store_change', 'delivery_man', 'item', 'ad_purchase', 'document');

-- CreateEnum
CREATE TYPE "ApprovalRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'more_info_requested', 'canceled');

-- CreateEnum
CREATE TYPE "ApprovalActionType" AS ENUM ('submitted', 'resubmitted', 'approved', 'rejected', 'more_info_requested', 'canceled');

-- CreateEnum
CREATE TYPE "DriverEarningType" AS ENUM ('freelance', 'salary');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('not_requested', 'searching', 'assigned', 'driver_at_store', 'picked_up', 'on_the_way', 'arrived', 'delivered', 'no_driver', 'canceled');

-- CreateEnum
CREATE TYPE "DeliveryRequestStatus" AS ENUM ('searching', 'assigned', 'no_driver', 'canceled');

-- CreateEnum
CREATE TYPE "DeliveryOfferStatus" AS ENUM ('offered', 'accepted', 'declined', 'expired', 'canceled');

-- CreateEnum
CREATE TYPE "AttributeType" AS ENUM ('text', 'number', 'select', 'multiselect', 'boolean', 'color');

-- CreateEnum
CREATE TYPE "CommissionScope" AS ENUM ('global', 'module', 'category', 'store');

-- CreateEnum
CREATE TYPE "PartnerWalletTxType" AS ENUM ('order_earning', 'delivery_earning', 'tip', 'withdraw', 'withdraw_reversal', 'ad_payment', 'ad_refund', 'cash_collected', 'commission_due', 'refund_deduction', 'admin_adjustment');

-- CreateEnum
CREATE TYPE "WithdrawStatus" AS ENUM ('pending', 'approved', 'rejected', 'paid', 'canceled');

-- CreateEnum
CREATE TYPE "AdKind" AS ENUM ('banner', 'product_boost');

-- CreateEnum
CREATE TYPE "AdStatus" AS ENUM ('pending_payment', 'pending_review', 'approved', 'rejected', 'running', 'completed', 'canceled');

-- CreateEnum
CREATE TYPE "AdPaymentMethod" AS ENUM ('wallet', 'offline', 'online');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'partially_refunded');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('order', 'order_group', 'wallet_top_up', 'ad_purchase');

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('requested', 'approved', 'rejected', 'picked_up', 'received', 'refunded', 'canceled');

-- CreateEnum
CREATE TYPE "InquiryStatus" AS ENUM ('open', 'replied', 'scheduled', 'closed');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('open', 'reviewing', 'dismissed', 'action_taken');

-- CreateEnum
CREATE TYPE "TicketType" AS ENUM ('general', 'order_issue', 'dispute', 'payment', 'account', 'delivery');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('open', 'in_progress', 'waiting_reply', 'resolved', 'closed');

-- CreateEnum
CREATE TYPE "TicketPriority" AS ENUM ('low', 'normal', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('push', 'sms', 'email', 'in_app');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('queued', 'sent', 'failed');

-- CreateEnum
CREATE TYPE "AppKind" AS ENUM ('customer', 'vendor', 'driver');

-- CreateEnum
CREATE TYPE "AppPlatform" AS ENUM ('android', 'ios', 'web');

-- AlterTable
ALTER TABLE "refresh_tokens" ADD COLUMN     "actor_id" INTEGER,
ADD COLUMN     "actor_type" "ActorType" NOT NULL DEFAULT 'customer',
ADD COLUMN     "lookup_hash" TEXT,
ALTER COLUMN "customer_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "approval_status" "AccountStatus" NOT NULL DEFAULT 'pending',
ADD COLUMN     "approved_at" TIMESTAMP(3),
ADD COLUMN     "approved_by_id" INTEGER,
ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "description" TEXT,
ADD COLUMN     "gallery" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "location" geography(Point,4326),
ADD COLUMN     "rejection_reason" TEXT,
ADD COLUMN     "return_policy" TEXT,
ADD COLUMN     "translations" JSONB,
ADD COLUMN     "verified_badge" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "approval_status" "ItemApprovalStatus" NOT NULL DEFAULT 'pending',
ADD COLUMN     "attributes" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "brand_id" INTEGER,
ADD COLUMN     "condition" TEXT NOT NULL DEFAULT 'new',
ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_id" INTEGER,
ADD COLUMN     "deleted_by_type" "ActorType",
ADD COLUMN     "height_cm" DECIMAL(10,2),
ADD COLUMN     "is_draft" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "length_cm" DECIMAL(10,2),
ADD COLUMN     "low_stock_threshold" INTEGER,
ADD COLUMN     "rejection_reason" TEXT,
ADD COLUMN     "required_vehicle_class_id" INTEGER,
ADD COLUMN     "return_days" INTEGER,
ADD COLUMN     "sku" TEXT,
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "translations" JSONB,
ADD COLUMN     "warranty_months" INTEGER,
ADD COLUMN     "weight_kg" DECIMAL(10,3),
ADD COLUMN     "width_cm" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "accepted_at" TIMESTAMP(3),
ADD COLUMN     "arrived_at" TIMESTAMP(3),
ADD COLUMN     "canceled_at" TIMESTAMP(3),
ADD COLUMN     "cancellation_reason" TEXT,
ADD COLUMN     "completed_at" TIMESTAMP(3),
ADD COLUMN     "delivery_man_id" INTEGER,
ADD COLUMN     "otp" TEXT,
ADD COLUMN     "started_at" TIMESTAMP(3),
ADD COLUMN     "zone_id" INTEGER;

-- AlterTable
ALTER TABLE "coupons" ADD COLUMN     "created_by_id" INTEGER,
ADD COLUMN     "created_by_type" "ActorType" NOT NULL DEFAULT 'admin';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "commission_snapshot" JSONB,
ADD COLUMN     "delay_flagged_at" TIMESTAMP(3),
ADD COLUMN     "delivery_assigned_at" TIMESTAMP(3),
ADD COLUMN     "delivery_man_id" INTEGER,
ADD COLUMN     "delivery_requested_at" TIMESTAMP(3),
ADD COLUMN     "delivery_status" "DeliveryStatus" NOT NULL DEFAULT 'not_requested',
ADD COLUMN     "expected_delivery_at" TIMESTAMP(3),
ADD COLUMN     "failed" TIMESTAMP(3),
ADD COLUMN     "module_id" INTEGER,
ADD COLUMN     "order_group_id" INTEGER,
ADD COLUMN     "order_proof" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "processing_time" INTEGER,
ADD COLUMN     "scheduled" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "store_discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "total_weight_kg" DECIMAL(10,3),
ADD COLUMN     "vehicle_class_id" INTEGER,
ADD COLUMN     "zone_id" INTEGER;

-- AlterTable
ALTER TABLE "order_details" ADD COLUMN     "item_snapshot" JSONB,
ADD COLUMN     "item_variant_id" INTEGER;

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "is_hidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "replied_at" TIMESTAMP(3),
ADD COLUMN     "vendor_reply" TEXT;

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "depth" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "icon" TEXT,
ADD COLUMN     "path" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "return_days" INTEGER,
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "banners" ADD COLUMN     "ad_purchase_id" INTEGER,
ADD COLUMN     "ends_at" TIMESTAMP(3),
ADD COLUMN     "is_sponsored" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "placement_code" TEXT,
ADD COLUMN     "starts_at" TIMESTAMP(3);

-- AlterTable
-- `coverage` may already exist if the old prisma/sql/zones_postgis.sql was applied by hand.
ALTER TABLE "zones" ADD COLUMN IF NOT EXISTS "coverage" geometry(Polygon,4326),
ADD COLUMN     "max_cod_order_amount" DECIMAL(14,2),
ADD COLUMN     "maximum_shipping_charge" DECIMAL(14,2),
ADD COLUMN     "minimum_shipping_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "per_km_shipping_charge" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "modules" ADD COLUMN     "inquiry_only" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "item_approval_required" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "requires_vehicle_class" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "return_days" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "supports_cart" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "supports_returns" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "supports_variants" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "translations" JSONB;

-- CreateTable
CREATE TABLE "vendors" (
    "id" SERIAL NOT NULL,
    "f_name" TEXT NOT NULL,
    "l_name" TEXT,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "image" TEXT,
    "status" "AccountStatus" NOT NULL DEFAULT 'pending',
    "rejection_reason" TEXT,
    "approved_by_id" INTEGER,
    "approved_at" TIMESTAMP(3),
    "is_phone_verified" BOOLEAN NOT NULL DEFAULT false,
    "is_email_verified" BOOLEAN NOT NULL DEFAULT false,
    "cm_firebase_token" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "last_login_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_roles" (
    "id" SERIAL NOT NULL,
    "vendor_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_employees" (
    "id" SERIAL NOT NULL,
    "vendor_id" INTEGER NOT NULL,
    "store_id" INTEGER,
    "vendor_role_id" INTEGER,
    "f_name" TEXT NOT NULL,
    "l_name" TEXT,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "password" TEXT NOT NULL,
    "image" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "cm_firebase_token" TEXT,
    "last_login_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_types" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owner_type" "DocumentOwnerType" NOT NULL,
    "module_id" INTEGER,
    "description" TEXT,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "has_expiry" BOOLEAN NOT NULL DEFAULT false,
    "has_number" BOOLEAN NOT NULL DEFAULT false,
    "allowed_mime_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "max_size_kb" INTEGER NOT NULL DEFAULT 5120,
    "max_files" INTEGER NOT NULL DEFAULT 2,
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "translations" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_documents" (
    "id" SERIAL NOT NULL,
    "vendor_id" INTEGER NOT NULL,
    "store_id" INTEGER,
    "document_type_id" INTEGER NOT NULL,
    "files" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "document_number" TEXT,
    "expires_at" DATE,
    "status" "DocumentStatus" NOT NULL DEFAULT 'pending',
    "rejection_reason" TEXT,
    "reviewed_by_id" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_men" (
    "id" SERIAL NOT NULL,
    "f_name" TEXT NOT NULL,
    "l_name" TEXT,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "password" TEXT NOT NULL,
    "image" TEXT,
    "identity_type" TEXT,
    "identity_number" TEXT,
    "identity_images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "earning" "DriverEarningType" NOT NULL DEFAULT 'freelance',
    "zone_id" INTEGER,
    "dm_vehicle_id" INTEGER,
    "vehicle_plate_number" TEXT,
    "vehicle_model" TEXT,
    "vehicle_color" TEXT,
    "status" "AccountStatus" NOT NULL DEFAULT 'pending',
    "rejection_reason" TEXT,
    "approved_by_id" INTEGER,
    "approved_at" TIMESTAMP(3),
    "is_online" BOOLEAN NOT NULL DEFAULT false,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "active_order_count" INTEGER NOT NULL DEFAULT 0,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "last_location_at" TIMESTAMP(3),
    "location" geography(Point,4326),
    "avg_rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "cm_firebase_token" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "is_phone_verified" BOOLEAN NOT NULL DEFAULT false,
    "last_login_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_men_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_man_documents" (
    "id" SERIAL NOT NULL,
    "delivery_man_id" INTEGER NOT NULL,
    "document_type_id" INTEGER NOT NULL,
    "files" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "document_number" TEXT,
    "expires_at" DATE,
    "status" "DocumentStatus" NOT NULL DEFAULT 'pending',
    "rejection_reason" TEXT,
    "reviewed_by_id" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_man_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_classes" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rank" INTEGER NOT NULL DEFAULT 0,
    "max_weight_kg" DECIMAL(10,3),
    "max_length_cm" DECIMAL(10,2),
    "base_fare" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "per_km_fare" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "minimum_fare" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "icon" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "translations" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dm_vehicles" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "vehicle_class_id" INTEGER,
    "starting_coverage_area" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "maximum_coverage_area" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "extra_charges" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dm_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_man_locations" (
    "id" BIGSERIAL NOT NULL,
    "delivery_man_id" INTEGER NOT NULL,
    "order_id" INTEGER,
    "trip_id" INTEGER,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "heading" DOUBLE PRECISION,
    "speed" DOUBLE PRECISION,
    "accuracy" DOUBLE PRECISION,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_man_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_roles" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admins" (
    "id" SERIAL NOT NULL,
    "f_name" TEXT NOT NULL,
    "l_name" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "password" TEXT NOT NULL,
    "image" TEXT,
    "admin_role_id" INTEGER,
    "is_super_admin" BOOLEAN NOT NULL DEFAULT false,
    "zone_id" INTEGER,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
    "two_factor_secret" TEXT,
    "last_login_at" TIMESTAMP(3),
    "last_login_ip" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" TEXT NOT NULL,
    "admin_id" INTEGER,
    "action" TEXT NOT NULL,
    "subject_type" TEXT,
    "subject_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brands" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT,
    "logo" TEXT,
    "module_id" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "translations" JSONB,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attribute_definitions" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AttributeType" NOT NULL,
    "module_id" INTEGER,
    "unit" TEXT,
    "options" JSONB,
    "is_filterable" BOOLEAN NOT NULL DEFAULT true,
    "is_variant_axis" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "translations" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attribute_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category_attributes" (
    "category_id" INTEGER NOT NULL,
    "attribute_id" INTEGER NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "category_attributes_pkey" PRIMARY KEY ("category_id","attribute_id")
);

-- CreateTable
CREATE TABLE "item_variants" (
    "id" SERIAL NOT NULL,
    "item_id" INTEGER NOT NULL,
    "sku" TEXT,
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "price" DECIMAL(14,2) NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_listings" (
    "id" SERIAL NOT NULL,
    "item_id" INTEGER NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "year" INTEGER,
    "mileage_km" INTEGER,
    "fuel_type" TEXT,
    "transmission" TEXT,
    "body_type" TEXT,
    "color" TEXT,
    "engine_capacity" TEXT,
    "seats" INTEGER,
    "condition" TEXT NOT NULL DEFAULT 'used',
    "vin" TEXT,
    "is_negotiable" BOOLEAN NOT NULL DEFAULT true,
    "test_drive_available" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inquiries" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "store_id" INTEGER NOT NULL,
    "item_id" INTEGER,
    "message" TEXT NOT NULL,
    "contact_phone" TEXT,
    "preferred_date" TIMESTAMP(3),
    "status" "InquiryStatus" NOT NULL DEFAULT 'open',
    "vendor_reply" TEXT,
    "replied_at" TIMESTAMP(3),
    "scheduled_at" TIMESTAMP(3),
    "conversation_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_groups" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER,
    "guest_id" TEXT,
    "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "payment_method" TEXT,
    "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_histories" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "order_status" TEXT,
    "delivery_status" "DeliveryStatus",
    "actor_type" "ActorType" NOT NULL DEFAULT 'system',
    "actor_id" INTEGER,
    "note" TEXT,
    "eta_minutes" INTEGER,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_requests" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "status" "DeliveryRequestStatus" NOT NULL DEFAULT 'searching',
    "vehicle_class_id" INTEGER,
    "round" INTEGER NOT NULL DEFAULT 1,
    "max_rounds" INTEGER NOT NULL DEFAULT 3,
    "radius_km" DECIMAL(6,2) NOT NULL DEFAULT 3,
    "round_timeout_seconds" INTEGER NOT NULL DEFAULT 60,
    "assigned_delivery_man_id" INTEGER,
    "requested_by_type" "ActorType" NOT NULL DEFAULT 'customer',
    "requested_by_id" INTEGER,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "round_expires_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_offers" (
    "id" SERIAL NOT NULL,
    "delivery_request_id" INTEGER NOT NULL,
    "order_id" INTEGER NOT NULL,
    "delivery_man_id" INTEGER NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 1,
    "distance_km" DECIMAL(8,3),
    "status" "DeliveryOfferStatus" NOT NULL DEFAULT 'offered',
    "offered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "responded_at" TIMESTAMP(3),
    "decline_reason" TEXT,

    CONSTRAINT "delivery_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_requests" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "order_detail_id" INTEGER,
    "customer_id" INTEGER,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ReturnStatus" NOT NULL DEFAULT 'requested',
    "refund_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "refund_method" TEXT,
    "rejection_reason" TEXT,
    "resolved_by_type" "ActorType",
    "resolved_by_id" INTEGER,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "return_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_rules" (
    "id" SERIAL NOT NULL,
    "scope" "CommissionScope" NOT NULL,
    "module_id" INTEGER,
    "category_id" INTEGER,
    "store_id" INTEGER,
    "order_commission_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "delivery_commission_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxi_commission_percent" DECIMAL(5,2),
    "status" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "created_by_id" INTEGER,
    "updated_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_transactions" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "store_id" INTEGER,
    "vendor_id" INTEGER,
    "delivery_man_id" INTEGER,
    "module_id" INTEGER,
    "zone_id" INTEGER,
    "order_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "item_subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "coupon_discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "coupon_funded_by" "ActorType",
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "delivery_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dm_tips" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "admin_commission_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "admin_commission" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "delivery_commission_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "delivery_commission" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "store_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "delivery_man_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "payment_method" TEXT,
    "cash_collected_by" "ActorType",
    "status" TEXT NOT NULL DEFAULT 'completed',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_transactions" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "admin_bonus" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "transaction_type" TEXT NOT NULL,
    "reference" TEXT,
    "order_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_wallets" (
    "id" SERIAL NOT NULL,
    "vendor_id" INTEGER NOT NULL,
    "balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_earning" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_withdrawn" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pending_withdraw" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_man_wallets" (
    "id" SERIAL NOT NULL,
    "delivery_man_id" INTEGER NOT NULL,
    "balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_earning" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_withdrawn" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pending_withdraw" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "collected_cash" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_man_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_wallet_transactions" (
    "id" SERIAL NOT NULL,
    "owner_type" "ActorType" NOT NULL,
    "vendor_id" INTEGER,
    "delivery_man_id" INTEGER,
    "type" "PartnerWalletTxType" NOT NULL,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "order_id" INTEGER,
    "withdraw_request_id" INTEGER,
    "ad_purchase_id" INTEGER,
    "reference" TEXT,
    "note" TEXT,
    "created_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "withdraw_methods" (
    "id" SERIAL NOT NULL,
    "method_name" TEXT NOT NULL,
    "method_fields" JSONB NOT NULL DEFAULT '[]',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "withdraw_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_accounts" (
    "id" SERIAL NOT NULL,
    "owner_type" "ActorType" NOT NULL,
    "vendor_id" INTEGER,
    "delivery_man_id" INTEGER,
    "withdraw_method_id" INTEGER NOT NULL,
    "details" JSONB NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "withdraw_requests" (
    "id" SERIAL NOT NULL,
    "owner_type" "ActorType" NOT NULL,
    "vendor_id" INTEGER,
    "delivery_man_id" INTEGER,
    "payout_account_id" INTEGER,
    "amount" DECIMAL(14,2) NOT NULL,
    "status" "WithdrawStatus" NOT NULL DEFAULT 'pending',
    "note" TEXT,
    "admin_note" TEXT,
    "transaction_ref" TEXT,
    "processed_by_id" INTEGER,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "withdraw_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_collections" (
    "id" SERIAL NOT NULL,
    "delivery_man_id" INTEGER NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'cash',
    "reference" TEXT,
    "note" TEXT,
    "collected_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" TEXT NOT NULL,
    "purpose" "PaymentPurpose" NOT NULL,
    "order_id" INTEGER,
    "order_group_id" INTEGER,
    "ad_purchase_id" INTEGER,
    "customer_id" INTEGER,
    "guest_id" TEXT,
    "vendor_id" INTEGER,
    "provider" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'ETB',
    "status" "PaymentStatus" NOT NULL DEFAULT 'pending',
    "provider_ref" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "checkout_url" TEXT,
    "raw_response" JSONB,
    "failure_reason" TEXT,
    "refunded_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "image" TEXT,
    "module_id" INTEGER,
    "zone_id" INTEGER,
    "available_date_starts" DATE NOT NULL,
    "available_date_ends" DATE NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "translations" JSONB,
    "created_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_stores" (
    "campaign_id" INTEGER NOT NULL,
    "store_id" INTEGER NOT NULL,
    "status" "ItemApprovalStatus" NOT NULL DEFAULT 'pending',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaign_stores_pkey" PRIMARY KEY ("campaign_id","store_id")
);

-- CreateTable
CREATE TABLE "item_campaigns" (
    "id" SERIAL NOT NULL,
    "item_id" INTEGER NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "image" TEXT,
    "price" DECIMAL(14,2),
    "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_type" TEXT NOT NULL DEFAULT 'percent',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "stock_limit" INTEGER,
    "sold" INTEGER NOT NULL DEFAULT 0,
    "module_id" INTEGER,
    "zone_id" INTEGER,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "approval_status" "ItemApprovalStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_placements" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "kind" "AdKind" NOT NULL DEFAULT 'banner',
    "price_per_day" DECIMAL(14,2) NOT NULL,
    "max_active_slots" INTEGER NOT NULL DEFAULT 5,
    "min_days" INTEGER NOT NULL DEFAULT 1,
    "max_days" INTEGER NOT NULL DEFAULT 90,
    "image_width" INTEGER,
    "image_height" INTEGER,
    "long_run_discounts" JSONB,
    "module_id" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ad_placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_purchases" (
    "id" SERIAL NOT NULL,
    "vendor_id" INTEGER NOT NULL,
    "store_id" INTEGER NOT NULL,
    "placement_id" INTEGER NOT NULL,
    "kind" "AdKind" NOT NULL DEFAULT 'banner',
    "zone_id" INTEGER,
    "module_id" INTEGER,
    "item_id" INTEGER,
    "title" TEXT,
    "image" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "days" INTEGER NOT NULL,
    "price_per_day" DECIMAL(14,2) NOT NULL,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(14,2) NOT NULL,
    "payment_method" "AdPaymentMethod",
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'unpaid',
    "payment_proof" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "payment_transaction_id" TEXT,
    "status" "AdStatus" NOT NULL DEFAULT 'pending_payment',
    "rejection_reason" TEXT,
    "reviewed_by_id" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "canceled_at" TIMESTAMP(3),
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ad_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_stats" (
    "ad_purchase_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ad_stats_pkey" PRIMARY KEY ("ad_purchase_id","date")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" SERIAL NOT NULL,
    "subject_type" "ApprovalSubjectType" NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "vendor_id" INTEGER,
    "delivery_man_id" INTEGER,
    "store_id" INTEGER,
    "requested_by_type" "ActorType" NOT NULL,
    "requested_by_id" INTEGER,
    "payload" JSONB,
    "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'pending',
    "decision_reason" TEXT,
    "reviewed_by_id" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "resubmission_count" INTEGER NOT NULL DEFAULT 0,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_actions" (
    "id" SERIAL NOT NULL,
    "approval_request_id" INTEGER NOT NULL,
    "action" "ApprovalActionType" NOT NULL,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" INTEGER,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_reports" (
    "id" SERIAL NOT NULL,
    "item_id" INTEGER,
    "store_id" INTEGER,
    "customer_id" INTEGER,
    "guest_id" TEXT,
    "reason" TEXT NOT NULL,
    "description" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'open',
    "resolution" TEXT,
    "handled_by_id" INTEGER,
    "handled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" SERIAL NOT NULL,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" INTEGER NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "event_group" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inbox_notifications" (
    "id" SERIAL NOT NULL,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" INTEGER,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "image" TEXT,
    "type" TEXT,
    "data" JSONB,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbox_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_notification_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_type" "ActorType",
    "actor_id" INTEGER,
    "topic" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "data" JSONB,
    "status" "MessageStatus" NOT NULL DEFAULT 'queued',
    "error" TEXT,
    "provider_message_id" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sms_logs" (
    "id" BIGSERIAL NOT NULL,
    "phone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'afromessage',
    "provider_message_id" TEXT,
    "status" "MessageStatus" NOT NULL DEFAULT 'queued',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sms_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" SERIAL NOT NULL,
    "ticket_number" TEXT NOT NULL,
    "opener_type" "ActorType" NOT NULL,
    "opener_id" INTEGER,
    "guest_id" TEXT,
    "type" "TicketType" NOT NULL DEFAULT 'general',
    "order_id" INTEGER,
    "subject" TEXT NOT NULL,
    "priority" "TicketPriority" NOT NULL DEFAULT 'normal',
    "status" "TicketStatus" NOT NULL DEFAULT 'open',
    "assigned_admin_id" INTEGER,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_messages" (
    "id" SERIAL NOT NULL,
    "ticket_id" INTEGER NOT NULL,
    "sender_type" "ActorType" NOT NULL,
    "sender_id" INTEGER,
    "message" TEXT NOT NULL,
    "attachments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_settings" (
    "key" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "updated_by_id" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "app_versions" (
    "id" SERIAL NOT NULL,
    "app" "AppKind" NOT NULL,
    "platform" "AppPlatform" NOT NULL,
    "minimum_version" TEXT NOT NULL,
    "latest_version" TEXT NOT NULL,
    "force_update" BOOLEAN NOT NULL DEFAULT false,
    "download_url" TEXT,
    "release_notes" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_lookup_hash_key" ON "refresh_tokens"("lookup_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_actor_type_actor_id_idx" ON "refresh_tokens"("actor_type", "actor_id");

-- CreateIndex
CREATE INDEX "stores_vendor_id_idx" ON "stores"("vendor_id");

-- CreateIndex
CREATE INDEX "stores_approval_status_idx" ON "stores"("approval_status");

-- CreateIndex
CREATE INDEX "stores_location_idx" ON "stores" USING GIST ("location");

-- CreateIndex
CREATE INDEX "items_brand_id_idx" ON "items"("brand_id");

-- CreateIndex
CREATE INDEX "items_approval_status_idx" ON "items"("approval_status");

-- CreateIndex
CREATE INDEX "items_store_id_deleted_at_idx" ON "items"("store_id", "deleted_at");

-- CreateIndex
CREATE INDEX "items_attributes_idx" ON "items" USING GIN ("attributes" jsonb_path_ops);

-- CreateIndex
CREATE INDEX "trips_delivery_man_id_idx" ON "trips"("delivery_man_id");

-- CreateIndex
CREATE INDEX "orders_delivery_man_id_idx" ON "orders"("delivery_man_id");

-- CreateIndex
CREATE INDEX "orders_order_group_id_idx" ON "orders"("order_group_id");

-- CreateIndex
CREATE INDEX "orders_zone_id_delivery_status_idx" ON "orders"("zone_id", "delivery_status");

-- CreateIndex
CREATE INDEX "orders_store_id_order_status_idx" ON "orders"("store_id", "order_status");

-- CreateIndex
CREATE INDEX "order_details_item_id_idx" ON "order_details"("item_id");

-- CreateIndex
CREATE INDEX "categories_module_id_parent_id_position_idx" ON "categories"("module_id", "parent_id", "position");

-- CreateIndex
CREATE INDEX "categories_path_idx" ON "categories" USING SPGIST ("path");

-- CreateIndex
CREATE UNIQUE INDEX "categories_module_id_slug_key" ON "categories"("module_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "banners_ad_purchase_id_key" ON "banners"("ad_purchase_id");

-- CreateIndex
CREATE INDEX "banners_starts_at_ends_at_idx" ON "banners"("starts_at", "ends_at");

-- CreateIndex
-- Replace the index created by the old loose SQL file with the Prisma-named one.
DROP INDEX IF EXISTS "zones_coverage_gix";
CREATE INDEX "zones_coverage_idx" ON "zones" USING GIST ("coverage");

-- CreateIndex
CREATE UNIQUE INDEX "modules_slug_key" ON "modules"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_phone_key" ON "vendors"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_email_key" ON "vendors"("email");

-- CreateIndex
CREATE INDEX "vendors_status_idx" ON "vendors"("status");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_roles_vendor_id_name_key" ON "vendor_roles"("vendor_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_employees_phone_key" ON "vendor_employees"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_employees_email_key" ON "vendor_employees"("email");

-- CreateIndex
CREATE INDEX "vendor_employees_vendor_id_idx" ON "vendor_employees"("vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_types_code_key" ON "document_types"("code");

-- CreateIndex
CREATE INDEX "document_types_owner_type_module_id_idx" ON "document_types"("owner_type", "module_id");

-- CreateIndex
CREATE INDEX "vendor_documents_vendor_id_idx" ON "vendor_documents"("vendor_id");

-- CreateIndex
CREATE INDEX "vendor_documents_status_idx" ON "vendor_documents"("status");

-- CreateIndex
CREATE INDEX "vendor_documents_expires_at_idx" ON "vendor_documents"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_men_phone_key" ON "delivery_men"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_men_email_key" ON "delivery_men"("email");

-- CreateIndex
CREATE INDEX "delivery_men_status_idx" ON "delivery_men"("status");

-- CreateIndex
CREATE INDEX "delivery_men_zone_id_is_online_is_available_idx" ON "delivery_men"("zone_id", "is_online", "is_available");

-- CreateIndex
CREATE INDEX "delivery_men_location_idx" ON "delivery_men" USING GIST ("location");

-- CreateIndex
CREATE INDEX "delivery_man_documents_delivery_man_id_idx" ON "delivery_man_documents"("delivery_man_id");

-- CreateIndex
CREATE INDEX "delivery_man_documents_status_idx" ON "delivery_man_documents"("status");

-- CreateIndex
CREATE INDEX "delivery_man_documents_expires_at_idx" ON "delivery_man_documents"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_classes_code_key" ON "vehicle_classes"("code");

-- CreateIndex
CREATE INDEX "vehicle_classes_rank_idx" ON "vehicle_classes"("rank");

-- CreateIndex
CREATE INDEX "delivery_man_locations_delivery_man_id_recorded_at_idx" ON "delivery_man_locations"("delivery_man_id", "recorded_at");

-- CreateIndex
CREATE INDEX "delivery_man_locations_order_id_recorded_at_idx" ON "delivery_man_locations"("order_id", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "admin_roles_name_key" ON "admin_roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "admins_email_key" ON "admins"("email");

-- CreateIndex
CREATE UNIQUE INDEX "admins_phone_key" ON "admins"("phone");

-- CreateIndex
CREATE INDEX "admins_admin_role_id_idx" ON "admins"("admin_role_id");

-- CreateIndex
CREATE INDEX "admin_audit_logs_admin_id_created_at_idx" ON "admin_audit_logs"("admin_id", "created_at");

-- CreateIndex
CREATE INDEX "admin_audit_logs_subject_type_subject_id_idx" ON "admin_audit_logs"("subject_type", "subject_id");

-- CreateIndex
CREATE INDEX "admin_audit_logs_action_idx" ON "admin_audit_logs"("action");

-- CreateIndex
CREATE INDEX "brands_module_id_idx" ON "brands"("module_id");

-- CreateIndex
CREATE UNIQUE INDEX "brands_module_id_slug_key" ON "brands"("module_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "attribute_definitions_module_id_code_key" ON "attribute_definitions"("module_id", "code");

-- CreateIndex
CREATE INDEX "category_attributes_attribute_id_idx" ON "category_attributes"("attribute_id");

-- CreateIndex
CREATE INDEX "item_variants_item_id_idx" ON "item_variants"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "item_variants_item_id_sku_key" ON "item_variants"("item_id", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_listings_item_id_key" ON "vehicle_listings"("item_id");

-- CreateIndex
CREATE INDEX "vehicle_listings_make_model_idx" ON "vehicle_listings"("make", "model");

-- CreateIndex
CREATE INDEX "vehicle_listings_year_idx" ON "vehicle_listings"("year");

-- CreateIndex
CREATE INDEX "inquiries_store_id_status_idx" ON "inquiries"("store_id", "status");

-- CreateIndex
CREATE INDEX "inquiries_customer_id_idx" ON "inquiries"("customer_id");

-- CreateIndex
CREATE INDEX "order_groups_customer_id_idx" ON "order_groups"("customer_id");

-- CreateIndex
CREATE INDEX "order_groups_guest_id_idx" ON "order_groups"("guest_id");

-- CreateIndex
CREATE INDEX "order_status_histories_order_id_created_at_idx" ON "order_status_histories"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "delivery_requests_order_id_idx" ON "delivery_requests"("order_id");

-- CreateIndex
CREATE INDEX "delivery_requests_status_round_expires_at_idx" ON "delivery_requests"("status", "round_expires_at");

-- CreateIndex
CREATE INDEX "delivery_offers_delivery_man_id_status_idx" ON "delivery_offers"("delivery_man_id", "status");

-- CreateIndex
CREATE INDEX "delivery_offers_order_id_idx" ON "delivery_offers"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_offers_delivery_request_id_delivery_man_id_key" ON "delivery_offers"("delivery_request_id", "delivery_man_id");

-- CreateIndex
CREATE INDEX "return_requests_order_id_idx" ON "return_requests"("order_id");

-- CreateIndex
CREATE INDEX "return_requests_status_idx" ON "return_requests"("status");

-- CreateIndex
CREATE INDEX "commission_rules_scope_status_idx" ON "commission_rules"("scope", "status");

-- CreateIndex
CREATE INDEX "commission_rules_module_id_idx" ON "commission_rules"("module_id");

-- CreateIndex
CREATE INDEX "commission_rules_category_id_idx" ON "commission_rules"("category_id");

-- CreateIndex
CREATE INDEX "commission_rules_store_id_idx" ON "commission_rules"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_transactions_order_id_key" ON "order_transactions"("order_id");

-- CreateIndex
CREATE INDEX "order_transactions_store_id_created_at_idx" ON "order_transactions"("store_id", "created_at");

-- CreateIndex
CREATE INDEX "order_transactions_vendor_id_created_at_idx" ON "order_transactions"("vendor_id", "created_at");

-- CreateIndex
CREATE INDEX "order_transactions_delivery_man_id_created_at_idx" ON "order_transactions"("delivery_man_id", "created_at");

-- CreateIndex
CREATE INDEX "order_transactions_created_at_idx" ON "order_transactions"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_transactions_transaction_id_key" ON "wallet_transactions"("transaction_id");

-- CreateIndex
CREATE INDEX "wallet_transactions_customer_id_created_at_idx" ON "wallet_transactions"("customer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_wallets_vendor_id_key" ON "vendor_wallets"("vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_man_wallets_delivery_man_id_key" ON "delivery_man_wallets"("delivery_man_id");

-- CreateIndex
CREATE INDEX "partner_wallet_transactions_vendor_id_created_at_idx" ON "partner_wallet_transactions"("vendor_id", "created_at");

-- CreateIndex
CREATE INDEX "partner_wallet_transactions_delivery_man_id_created_at_idx" ON "partner_wallet_transactions"("delivery_man_id", "created_at");

-- CreateIndex
CREATE INDEX "partner_wallet_transactions_order_id_idx" ON "partner_wallet_transactions"("order_id");

-- CreateIndex
CREATE INDEX "payout_accounts_vendor_id_idx" ON "payout_accounts"("vendor_id");

-- CreateIndex
CREATE INDEX "payout_accounts_delivery_man_id_idx" ON "payout_accounts"("delivery_man_id");

-- CreateIndex
CREATE INDEX "withdraw_requests_status_idx" ON "withdraw_requests"("status");

-- CreateIndex
CREATE INDEX "withdraw_requests_vendor_id_idx" ON "withdraw_requests"("vendor_id");

-- CreateIndex
CREATE INDEX "withdraw_requests_delivery_man_id_idx" ON "withdraw_requests"("delivery_man_id");

-- CreateIndex
CREATE INDEX "cash_collections_delivery_man_id_created_at_idx" ON "cash_collections"("delivery_man_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_provider_ref_key" ON "payment_transactions"("provider_ref");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_idempotency_key_key" ON "payment_transactions"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_transactions_order_id_idx" ON "payment_transactions"("order_id");

-- CreateIndex
CREATE INDEX "payment_transactions_status_idx" ON "payment_transactions"("status");

-- CreateIndex
CREATE INDEX "payment_transactions_customer_id_idx" ON "payment_transactions"("customer_id");

-- CreateIndex
CREATE INDEX "campaigns_module_id_idx" ON "campaigns"("module_id");

-- CreateIndex
CREATE INDEX "campaigns_available_date_starts_available_date_ends_idx" ON "campaigns"("available_date_starts", "available_date_ends");

-- CreateIndex
CREATE INDEX "campaign_stores_store_id_idx" ON "campaign_stores"("store_id");

-- CreateIndex
CREATE INDEX "item_campaigns_item_id_idx" ON "item_campaigns"("item_id");

-- CreateIndex
CREATE INDEX "item_campaigns_start_date_end_date_idx" ON "item_campaigns"("start_date", "end_date");

-- CreateIndex
CREATE UNIQUE INDEX "ad_placements_code_key" ON "ad_placements"("code");

-- CreateIndex
CREATE INDEX "ad_purchases_vendor_id_idx" ON "ad_purchases"("vendor_id");

-- CreateIndex
CREATE INDEX "ad_purchases_status_idx" ON "ad_purchases"("status");

-- CreateIndex
CREATE INDEX "ad_purchases_placement_id_start_date_end_date_idx" ON "ad_purchases"("placement_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "ad_purchases_item_id_idx" ON "ad_purchases"("item_id");

-- CreateIndex
CREATE INDEX "approval_requests_subject_type_status_submitted_at_idx" ON "approval_requests"("subject_type", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "approval_requests_subject_type_subject_id_idx" ON "approval_requests"("subject_type", "subject_id");

-- CreateIndex
CREATE INDEX "approval_requests_vendor_id_idx" ON "approval_requests"("vendor_id");

-- CreateIndex
CREATE INDEX "approval_requests_delivery_man_id_idx" ON "approval_requests"("delivery_man_id");

-- CreateIndex
CREATE INDEX "approval_actions_approval_request_id_idx" ON "approval_actions"("approval_request_id");

-- CreateIndex
CREATE INDEX "product_reports_status_idx" ON "product_reports"("status");

-- CreateIndex
CREATE INDEX "product_reports_item_id_idx" ON "product_reports"("item_id");

-- CreateIndex
CREATE INDEX "product_reports_store_id_idx" ON "product_reports"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_actor_channel_event_key" ON "notification_preferences"("actor_type", "actor_id", "channel", "event_group");

-- CreateIndex
CREATE INDEX "inbox_notifications_actor_type_actor_id_created_at_idx" ON "inbox_notifications"("actor_type", "actor_id", "created_at");

-- CreateIndex
CREATE INDEX "push_notification_logs_actor_type_actor_id_idx" ON "push_notification_logs"("actor_type", "actor_id");

-- CreateIndex
CREATE INDEX "push_notification_logs_status_idx" ON "push_notification_logs"("status");

-- CreateIndex
CREATE INDEX "sms_logs_phone_idx" ON "sms_logs"("phone");

-- CreateIndex
CREATE INDEX "sms_logs_status_idx" ON "sms_logs"("status");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_number_key" ON "support_tickets"("ticket_number");

-- CreateIndex
CREATE INDEX "support_tickets_status_priority_idx" ON "support_tickets"("status", "priority");

-- CreateIndex
CREATE INDEX "support_tickets_opener_type_opener_id_idx" ON "support_tickets"("opener_type", "opener_id");

-- CreateIndex
CREATE INDEX "support_tickets_order_id_idx" ON "support_tickets"("order_id");

-- CreateIndex
CREATE INDEX "support_ticket_messages_ticket_id_created_at_idx" ON "support_ticket_messages"("ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "business_settings_group_idx" ON "business_settings"("group");

-- CreateIndex
CREATE UNIQUE INDEX "app_versions_app_platform_key" ON "app_versions"("app", "platform");

-- [EXTRA] Data backfill that must run before the new foreign keys are added -----------
-- stores.vendor_id existed before the vendors table did, so any value in it cannot point
-- at a real vendor. Clear it; real vendor links are created by vendor registration or
-- by an admin assigning an owner.
UPDATE "stores" SET "vendor_id" = NULL WHERE "vendor_id" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "refresh_tokens" DROP CONSTRAINT "refresh_tokens_customer_id_fkey";
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stores" ADD CONSTRAINT "stores_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_order_group_id_fkey" FOREIGN KEY ("order_group_id") REFERENCES "order_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "banners" ADD CONSTRAINT "banners_ad_purchase_id_fkey" FOREIGN KEY ("ad_purchase_id") REFERENCES "ad_purchases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_roles" ADD CONSTRAINT "vendor_roles_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_employees" ADD CONSTRAINT "vendor_employees_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_employees" ADD CONSTRAINT "vendor_employees_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_employees" ADD CONSTRAINT "vendor_employees_vendor_role_id_fkey" FOREIGN KEY ("vendor_role_id") REFERENCES "vendor_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_types" ADD CONSTRAINT "document_types_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "document_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_men" ADD CONSTRAINT "delivery_men_dm_vehicle_id_fkey" FOREIGN KEY ("dm_vehicle_id") REFERENCES "dm_vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_man_documents" ADD CONSTRAINT "delivery_man_documents_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_man_documents" ADD CONSTRAINT "delivery_man_documents_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "document_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dm_vehicles" ADD CONSTRAINT "dm_vehicles_vehicle_class_id_fkey" FOREIGN KEY ("vehicle_class_id") REFERENCES "vehicle_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_man_locations" ADD CONSTRAINT "delivery_man_locations_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admins" ADD CONSTRAINT "admins_admin_role_id_fkey" FOREIGN KEY ("admin_role_id") REFERENCES "admin_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_attributes" ADD CONSTRAINT "category_attributes_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_attributes" ADD CONSTRAINT "category_attributes_attribute_id_fkey" FOREIGN KEY ("attribute_id") REFERENCES "attribute_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_variants" ADD CONSTRAINT "item_variants_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_listings" ADD CONSTRAINT "vehicle_listings_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_requests" ADD CONSTRAINT "delivery_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_requests" ADD CONSTRAINT "delivery_requests_assigned_delivery_man_id_fkey" FOREIGN KEY ("assigned_delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_offers" ADD CONSTRAINT "delivery_offers_delivery_request_id_fkey" FOREIGN KEY ("delivery_request_id") REFERENCES "delivery_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_offers" ADD CONSTRAINT "delivery_offers_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_requests" ADD CONSTRAINT "return_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_requests" ADD CONSTRAINT "return_requests_order_detail_id_fkey" FOREIGN KEY ("order_detail_id") REFERENCES "order_details"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_transactions" ADD CONSTRAINT "order_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_wallets" ADD CONSTRAINT "vendor_wallets_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_man_wallets" ADD CONSTRAINT "delivery_man_wallets_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_wallet_transactions" ADD CONSTRAINT "partner_wallet_transactions_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_wallet_transactions" ADD CONSTRAINT "partner_wallet_transactions_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_withdraw_method_id_fkey" FOREIGN KEY ("withdraw_method_id") REFERENCES "withdraw_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdraw_requests" ADD CONSTRAINT "withdraw_requests_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdraw_requests" ADD CONSTRAINT "withdraw_requests_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdraw_requests" ADD CONSTRAINT "withdraw_requests_payout_account_id_fkey" FOREIGN KEY ("payout_account_id") REFERENCES "payout_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_collections" ADD CONSTRAINT "cash_collections_delivery_man_id_fkey" FOREIGN KEY ("delivery_man_id") REFERENCES "delivery_men"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_stores" ADD CONSTRAINT "campaign_stores_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_stores" ADD CONSTRAINT "campaign_stores_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_campaigns" ADD CONSTRAINT "item_campaigns_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_purchases" ADD CONSTRAINT "ad_purchases_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_purchases" ADD CONSTRAINT "ad_purchases_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_purchases" ADD CONSTRAINT "ad_purchases_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "ad_placements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_purchases" ADD CONSTRAINT "ad_purchases_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_stats" ADD CONSTRAINT "ad_stats_ad_purchase_id_fkey" FOREIGN KEY ("ad_purchase_id") REFERENCES "ad_purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_actions" ADD CONSTRAINT "approval_actions_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =====================================================================================
-- [EXTRA] Data backfill for existing rows
-- =====================================================================================

-- Existing stores and items were live before approval existed: keep them visible.
UPDATE "stores" SET "approval_status" = 'approved', "approved_at" = COALESCE("approved_at", "created_at");
UPDATE "items" SET "approval_status" = 'approved';

-- Existing refresh tokens all belong to customers.
UPDATE "refresh_tokens" SET "actor_type" = 'customer', "actor_id" = "customer_id" WHERE "actor_id" IS NULL;

-- Category tree: materialised path + depth for every existing category. Top level is
-- parent_id = 0 (or a parent that no longer exists). Depth is capped to stop a cycle.
WITH RECURSIVE "tree" AS (
    SELECT c."id", 0 AS "depth", '/' || c."id" || '/' AS "path"
    FROM "categories" c
    WHERE c."parent_id" = 0
       OR NOT EXISTS (SELECT 1 FROM "categories" p WHERE p."id" = c."parent_id")
    UNION ALL
    SELECT c."id", t."depth" + 1, t."path" || c."id" || '/'
    FROM "categories" c
    JOIN "tree" t ON c."parent_id" = t."id"
    WHERE t."depth" < 32
)
UPDATE "categories" c
SET "depth" = t."depth", "path" = t."path"
FROM "tree" t
WHERE c."id" = t."id";

-- =====================================================================================
-- [EXTRA] PostGIS location sync triggers
-- stores.latitude/longitude are TEXT (client contract); delivery_men uses DOUBLE.
-- The geography column is derived, so nearest-store / nearest-driver queries can use
-- the GiST index (ST_DWithin / <-> ordering) without the app maintaining it.
-- =====================================================================================

CREATE OR REPLACE FUNCTION "addismart_store_location_sync"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    lat DOUBLE PRECISION;
    lng DOUBLE PRECISION;
BEGIN
    NEW."location" := NULL;
    IF NEW."latitude" ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$'
       AND NEW."longitude" ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' THEN
        lat := btrim(NEW."latitude")::DOUBLE PRECISION;
        lng := btrim(NEW."longitude")::DOUBLE PRECISION;
        IF lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180 THEN
            NEW."location" := ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "stores_location_sync" ON "stores";
CREATE TRIGGER "stores_location_sync"
    BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "stores"
    FOR EACH ROW EXECUTE FUNCTION "addismart_store_location_sync"();

CREATE OR REPLACE FUNCTION "addismart_delivery_man_location_sync"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."latitude" IS NOT NULL AND NEW."longitude" IS NOT NULL
       AND NEW."latitude" BETWEEN -90 AND 90
       AND NEW."longitude" BETWEEN -180 AND 180 THEN
        NEW."location" := ST_SetSRID(ST_MakePoint(NEW."longitude", NEW."latitude"), 4326)::geography;
    ELSE
        NEW."location" := NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "delivery_men_location_sync" ON "delivery_men";
CREATE TRIGGER "delivery_men_location_sync"
    BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "delivery_men"
    FOR EACH ROW EXECUTE FUNCTION "addismart_delivery_man_location_sync"();

-- Fill stores.location for existing rows (fires the trigger above).
UPDATE "stores" SET "latitude" = "latitude" WHERE "latitude" IS NOT NULL;

-- =====================================================================================
-- [EXTRA] CHECK constraints (business invariants enforced by the database)
-- =====================================================================================

ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_percent_range_check" CHECK (
    "order_commission_percent" BETWEEN 0 AND 100
    AND "delivery_commission_percent" BETWEEN 0 AND 100
    AND ("taxi_commission_percent" IS NULL OR "taxi_commission_percent" BETWEEN 0 AND 100)
);

ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_scope_target_check" CHECK (
    ("scope" = 'global'   AND "module_id" IS NULL AND "category_id" IS NULL AND "store_id" IS NULL)
 OR ("scope" = 'module'   AND "module_id" IS NOT NULL AND "category_id" IS NULL AND "store_id" IS NULL)
 OR ("scope" = 'category' AND "category_id" IS NOT NULL AND "store_id" IS NULL)
 OR ("scope" = 'store'    AND "store_id" IS NOT NULL AND "category_id" IS NULL)
);

ALTER TABLE "partner_wallet_transactions" ADD CONSTRAINT "partner_wallet_transactions_owner_check" CHECK (
    ("owner_type" = 'vendor' AND "vendor_id" IS NOT NULL AND "delivery_man_id" IS NULL)
 OR ("owner_type" = 'delivery_man' AND "delivery_man_id" IS NOT NULL AND "vendor_id" IS NULL)
);

ALTER TABLE "partner_wallet_transactions" ADD CONSTRAINT "partner_wallet_transactions_amount_check" CHECK (
    "credit" >= 0 AND "debit" >= 0
);

ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_owner_check" CHECK (
    ("owner_type" = 'vendor' AND "vendor_id" IS NOT NULL AND "delivery_man_id" IS NULL)
 OR ("owner_type" = 'delivery_man' AND "delivery_man_id" IS NOT NULL AND "vendor_id" IS NULL)
);

ALTER TABLE "withdraw_requests" ADD CONSTRAINT "withdraw_requests_owner_check" CHECK (
    ("owner_type" = 'vendor' AND "vendor_id" IS NOT NULL AND "delivery_man_id" IS NULL)
 OR ("owner_type" = 'delivery_man' AND "delivery_man_id" IS NOT NULL AND "vendor_id" IS NULL)
);

ALTER TABLE "withdraw_requests" ADD CONSTRAINT "withdraw_requests_amount_check" CHECK ("amount" > 0);

ALTER TABLE "cash_collections" ADD CONSTRAINT "cash_collections_amount_check" CHECK ("amount" > 0);

ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_amount_check" CHECK (
    "credit" >= 0 AND "debit" >= 0 AND "admin_bonus" >= 0
);

ALTER TABLE "vendor_wallets" ADD CONSTRAINT "vendor_wallets_totals_check" CHECK (
    "total_earning" >= 0 AND "total_withdrawn" >= 0 AND "pending_withdraw" >= 0
);

ALTER TABLE "delivery_man_wallets" ADD CONSTRAINT "delivery_man_wallets_totals_check" CHECK (
    "total_earning" >= 0 AND "total_withdrawn" >= 0 AND "pending_withdraw" >= 0 AND "collected_cash" >= 0
);

ALTER TABLE "item_variants" ADD CONSTRAINT "item_variants_values_check" CHECK ("price" >= 0 AND "stock" >= 0);

ALTER TABLE "ad_placements" ADD CONSTRAINT "ad_placements_values_check" CHECK (
    "price_per_day" >= 0 AND "min_days" >= 1 AND "max_days" >= "min_days" AND "max_active_slots" >= 1
);

ALTER TABLE "ad_purchases" ADD CONSTRAINT "ad_purchases_values_check" CHECK (
    "end_date" >= "start_date" AND "days" > 0 AND "total_amount" >= 0 AND "discount_amount" >= 0
);

ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_dates_check" CHECK ("available_date_ends" >= "available_date_starts");

ALTER TABLE "item_campaigns" ADD CONSTRAINT "item_campaigns_dates_check" CHECK ("end_date" >= "start_date");

ALTER TABLE "delivery_requests" ADD CONSTRAINT "delivery_requests_values_check" CHECK (
    "round" >= 1 AND "max_rounds" >= 1 AND "radius_km" > 0 AND "round_timeout_seconds" > 0
);

ALTER TABLE "return_requests" ADD CONSTRAINT "return_requests_values_check" CHECK (
    "quantity" > 0 AND "refund_amount" >= 0
);

ALTER TABLE "vehicle_classes" ADD CONSTRAINT "vehicle_classes_values_check" CHECK (
    "rank" >= 0 AND "base_fare" >= 0 AND "per_km_fare" >= 0 AND "minimum_fare" >= 0
);
