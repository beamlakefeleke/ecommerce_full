import {
  type LucideIcon,
  LayoutDashboardIcon,
  BarChart3Icon,
  ClipboardCheckIcon,
  ShoppingCartIcon,
  RadioIcon,
  MapIcon,
  LifeBuoyIcon,
  FolderTreeIcon,
  TagsIcon,
  BoxesIcon,
  LayersIcon,
  MapPinnedIcon,
  TruckIcon,
  FileBadgeIcon,
  PackageIcon,
  Trash2Icon,
  ShieldAlertIcon,
  UsersIcon,
  StoreIcon,
  BikeIcon,
  PercentIcon,
  WalletIcon,
  HandCoinsIcon,
  ReceiptTextIcon,
  ImageIcon,
  TicketPercentIcon,
  MegaphoneIcon,
  ZapIcon,
  GiftIcon,
  MonitorPlayIcon,
  BellRingIcon,
  UserCogIcon,
  KeyRoundIcon,
  SettingsIcon,
  UserIcon
} from "lucide-react";

import { PERMISSIONS, type Permission } from "@/lib/permissions";

export type NavLink = {
  title: string;
  href: string;
  icon?: LucideIcon;
  /** Permission(s) that reveal this item. "any of" semantics. Omit = always visible. */
  permission?: Permission | Permission[];
};

export type NavGroup = {
  title: string;
  items: NavLink[];
};

const B = "/dashboard";

/**
 * addismart admin navigation. Each item is gated by a backend permission code so the
 * sidebar only shows what the signed-in staff member is allowed to reach.
 */
export const navGroups: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { title: "Dashboard", href: `${B}/default`, icon: LayoutDashboardIcon, permission: PERMISSIONS.DASHBOARD_VIEW },
      { title: "Reports", href: `${B}/reports`, icon: BarChart3Icon, permission: PERMISSIONS.REPORT_VIEW }
    ]
  },
  {
    title: "Operations",
    items: [
      {
        title: "Approvals",
        href: `${B}/approvals`,
        icon: ClipboardCheckIcon,
        permission: [
          PERMISSIONS.VENDOR_APPROVE,
          PERMISSIONS.DELIVERY_MAN_APPROVE,
          PERMISSIONS.ITEM_APPROVE,
          PERMISSIONS.AD_APPROVE
        ]
      },
      { title: "Orders", href: `${B}/orders`, icon: ShoppingCartIcon, permission: PERMISSIONS.ORDER_VIEW },
      { title: "Live Board", href: `${B}/orders/live`, icon: RadioIcon, permission: PERMISSIONS.ORDER_VIEW },
      { title: "Order Map", href: `${B}/orders/map`, icon: MapIcon, permission: PERMISSIONS.ORDER_VIEW },
      { title: "Support", href: `${B}/support`, icon: LifeBuoyIcon, permission: PERMISSIONS.SUPPORT_MANAGE }
    ]
  },
  {
    title: "Catalog",
    items: [
      { title: "Categories", href: `${B}/categories`, icon: FolderTreeIcon, permission: PERMISSIONS.CATEGORY_MANAGE },
      { title: "Attributes", href: `${B}/attributes`, icon: LayersIcon, permission: PERMISSIONS.ATTRIBUTE_MANAGE },
      { title: "Brands", href: `${B}/brands`, icon: TagsIcon, permission: PERMISSIONS.BRAND_MANAGE },
      { title: "Modules", href: `${B}/modules`, icon: BoxesIcon, permission: PERMISSIONS.MODULE_MANAGE },
      { title: "Zones", href: `${B}/zones`, icon: MapPinnedIcon, permission: PERMISSIONS.ZONE_MANAGE },
      { title: "Vehicle Classes", href: `${B}/vehicle-classes`, icon: TruckIcon, permission: PERMISSIONS.VEHICLE_CLASS_MANAGE },
      { title: "Document Types", href: `${B}/document-types`, icon: FileBadgeIcon, permission: PERMISSIONS.SETTINGS_MANAGE }
    ]
  },
  {
    title: "Products",
    items: [
      { title: "Products", href: `${B}/products`, icon: PackageIcon, permission: PERMISSIONS.ITEM_VIEW },
      { title: "Trash", href: `${B}/products/trash`, icon: Trash2Icon, permission: PERMISSIONS.ITEM_FORCE_DELETE },
      { title: "Moderation", href: `${B}/moderation`, icon: ShieldAlertIcon, permission: PERMISSIONS.REPORTED_LISTING_MANAGE }
    ]
  },
  {
    title: "Users",
    items: [
      { title: "Customers", href: `${B}/customers`, icon: UsersIcon, permission: PERMISSIONS.CUSTOMER_VIEW },
      { title: "Vendors", href: `${B}/vendors`, icon: StoreIcon, permission: PERMISSIONS.VENDOR_VIEW },
      { title: "Drivers", href: `${B}/drivers`, icon: BikeIcon, permission: PERMISSIONS.DELIVERY_MAN_VIEW }
    ]
  },
  {
    title: "Finance",
    items: [
      { title: "Commission", href: `${B}/finance/commission`, icon: PercentIcon, permission: PERMISSIONS.COMMISSION_MANAGE },
      { title: "Withdrawals", href: `${B}/finance/withdrawals`, icon: WalletIcon, permission: PERMISSIONS.WITHDRAW_MANAGE },
      { title: "Cash Collection", href: `${B}/finance/cash-collection`, icon: HandCoinsIcon, permission: PERMISSIONS.CASH_COLLECT },
      { title: "Transactions", href: `${B}/finance/transactions`, icon: ReceiptTextIcon, permission: PERMISSIONS.FINANCE_VIEW }
    ]
  },
  {
    title: "Marketing",
    items: [
      { title: "Banners", href: `${B}/marketing/banners`, icon: ImageIcon, permission: PERMISSIONS.MARKETING_MANAGE },
      { title: "Coupons", href: `${B}/marketing/coupons`, icon: TicketPercentIcon, permission: PERMISSIONS.MARKETING_MANAGE },
      { title: "Campaigns", href: `${B}/marketing/campaigns`, icon: MegaphoneIcon, permission: PERMISSIONS.MARKETING_MANAGE },
      { title: "Flash Sales", href: `${B}/marketing/flash-sales`, icon: ZapIcon, permission: PERMISSIONS.MARKETING_MANAGE },
      { title: "Wallet Bonuses", href: `${B}/marketing/wallet-bonuses`, icon: GiftIcon, permission: PERMISSIONS.MARKETING_MANAGE },
      { title: "Ad Placements", href: `${B}/marketing/ad-placements`, icon: MonitorPlayIcon, permission: PERMISSIONS.AD_PLACEMENT_MANAGE },
      { title: "Push", href: `${B}/marketing/push`, icon: BellRingIcon, permission: PERMISSIONS.MARKETING_MANAGE }
    ]
  },
  {
    title: "Administration",
    items: [
      { title: "Staff", href: `${B}/staff`, icon: UserCogIcon, permission: PERMISSIONS.STAFF_MANAGE },
      { title: "Roles", href: `${B}/roles`, icon: KeyRoundIcon, permission: PERMISSIONS.ROLE_MANAGE },
      { title: "Settings", href: `${B}/settings`, icon: SettingsIcon, permission: PERMISSIONS.SETTINGS_MANAGE },
      { title: "Profile", href: `${B}/profile`, icon: UserIcon }
    ]
  }
];
