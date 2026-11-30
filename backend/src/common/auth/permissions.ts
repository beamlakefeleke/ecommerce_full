/**
 * Permission catalogue. These codes are stored in admin_roles.permissions and
 * vendor_roles.permissions and checked by the PermissionGuard. Super admins
 * (admins.is_super_admin) and vendor owners bypass the check. The wildcard grants all.
 *
 * Add new codes here only; never rename an existing code (it is persisted in roles).
 */
export const WILDCARD_PERMISSION = '*';

export const ADMIN_PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',
  REPORT_VIEW: 'report.view',
  AUDIT_VIEW: 'audit.view',

  ORDER_VIEW: 'order.view',
  ORDER_MANAGE: 'order.manage',
  ORDER_ASSIGN_DRIVER: 'order.assign_driver',
  ORDER_REFUND: 'order.refund',

  VENDOR_VIEW: 'vendor.view',
  VENDOR_APPROVE: 'vendor.approve',
  VENDOR_MANAGE: 'vendor.manage',
  STORE_MANAGE: 'store.manage',
  DOCUMENT_VIEW: 'document.view',

  DELIVERY_MAN_VIEW: 'delivery_man.view',
  DELIVERY_MAN_APPROVE: 'delivery_man.approve',
  DELIVERY_MAN_MANAGE: 'delivery_man.manage',

  CUSTOMER_VIEW: 'customer.view',
  CUSTOMER_MANAGE: 'customer.manage',

  ITEM_VIEW: 'item.view',
  ITEM_APPROVE: 'item.approve',
  ITEM_MANAGE: 'item.manage',
  ITEM_FORCE_DELETE: 'item.force_delete',

  CATEGORY_MANAGE: 'category.manage',
  ATTRIBUTE_MANAGE: 'attribute.manage',
  BRAND_MANAGE: 'brand.manage',
  MODULE_MANAGE: 'module.manage',
  ZONE_MANAGE: 'zone.manage',
  VEHICLE_CLASS_MANAGE: 'vehicle_class.manage',

  COMMISSION_MANAGE: 'commission.manage',

  AD_VIEW: 'ad.view',
  AD_APPROVE: 'ad.approve',
  AD_PLACEMENT_MANAGE: 'ad.placement_manage',
  MARKETING_MANAGE: 'marketing.manage',

  FINANCE_VIEW: 'finance.view',
  WITHDRAW_MANAGE: 'withdraw.manage',
  CASH_COLLECT: 'cash.collect',

  SUPPORT_MANAGE: 'support.manage',
  REPORTED_LISTING_MANAGE: 'reported_listing.manage',

  STAFF_MANAGE: 'staff.manage',
  ROLE_MANAGE: 'role.manage',
  SETTINGS_MANAGE: 'settings.manage',
} as const;

export type AdminPermission =
  (typeof ADMIN_PERMISSIONS)[keyof typeof ADMIN_PERMISSIONS];

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] =
  Object.values(ADMIN_PERMISSIONS);

/** Permissions a vendor owner can grant to their own employees. */
export const VENDOR_PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',
  ORDER_VIEW: 'order.view',
  ORDER_MANAGE: 'order.manage',
  ITEM_VIEW: 'item.view',
  ITEM_MANAGE: 'item.manage',
  STOCK_MANAGE: 'stock.manage',
  STORE_MANAGE: 'store.manage',
  MARKETING_MANAGE: 'marketing.manage',
  AD_MANAGE: 'ad.manage',
  INQUIRY_MANAGE: 'inquiry.manage',
  REVIEW_REPLY: 'review.reply',
  CHAT: 'chat',
  WALLET_VIEW: 'wallet.view',
  WITHDRAW_REQUEST: 'withdraw.request',
  EMPLOYEE_MANAGE: 'employee.manage',
  REPORT_VIEW: 'report.view',
} as const;

export type VendorPermission =
  (typeof VENDOR_PERMISSIONS)[keyof typeof VENDOR_PERMISSIONS];

export const ALL_VENDOR_PERMISSIONS: VendorPermission[] =
  Object.values(VENDOR_PERMISSIONS);
