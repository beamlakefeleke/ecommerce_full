/**
 * Mirror of backend `src/common/auth/permissions.ts`. Keep codes identical to the
 * backend; they gate menu items and page actions in the UI (the backend still enforces).
 */

export const WILDCARD = "*";

export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard.view",
  REPORT_VIEW: "report.view",
  AUDIT_VIEW: "audit.view",

  ORDER_VIEW: "order.view",
  ORDER_MANAGE: "order.manage",
  ORDER_ASSIGN_DRIVER: "order.assign_driver",
  ORDER_REFUND: "order.refund",

  VENDOR_VIEW: "vendor.view",
  VENDOR_APPROVE: "vendor.approve",
  VENDOR_MANAGE: "vendor.manage",
  STORE_MANAGE: "store.manage",
  DOCUMENT_VIEW: "document.view",

  DELIVERY_MAN_VIEW: "delivery_man.view",
  DELIVERY_MAN_APPROVE: "delivery_man.approve",
  DELIVERY_MAN_MANAGE: "delivery_man.manage",

  CUSTOMER_VIEW: "customer.view",
  CUSTOMER_MANAGE: "customer.manage",

  ITEM_VIEW: "item.view",
  ITEM_APPROVE: "item.approve",
  ITEM_MANAGE: "item.manage",
  ITEM_FORCE_DELETE: "item.force_delete",

  CATEGORY_MANAGE: "category.manage",
  ATTRIBUTE_MANAGE: "attribute.manage",
  BRAND_MANAGE: "brand.manage",
  MODULE_MANAGE: "module.manage",
  ZONE_MANAGE: "zone.manage",
  VEHICLE_CLASS_MANAGE: "vehicle_class.manage",

  COMMISSION_MANAGE: "commission.manage",

  AD_VIEW: "ad.view",
  AD_APPROVE: "ad.approve",
  AD_PLACEMENT_MANAGE: "ad.placement_manage",
  MARKETING_MANAGE: "marketing.manage",

  FINANCE_VIEW: "finance.view",
  WITHDRAW_MANAGE: "withdraw.manage",
  CASH_COLLECT: "cash.collect",

  SUPPORT_MANAGE: "support.manage",
  REPORTED_LISTING_MANAGE: "reported_listing.manage",

  STAFF_MANAGE: "staff.manage",
  ROLE_MANAGE: "role.manage",
  SETTINGS_MANAGE: "settings.manage"
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** True if the granted permission list satisfies the required one(s). */
export function hasPermission(
  granted: string[] | undefined,
  required: Permission | Permission[] | undefined
): boolean {
  if (!required) return true;
  if (!granted || granted.length === 0) return false;
  if (granted.includes(WILDCARD)) return true;
  const needed = Array.isArray(required) ? required : [required];
  // "any of" semantics: having at least one of the required permissions grants access.
  return needed.some((code) => granted.includes(code));
}
