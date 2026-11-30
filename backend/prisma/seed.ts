/* eslint-disable no-console */
/**
 * addismart reference-data seed. Run with `npx prisma db seed` after
 * `npx prisma migrate deploy`.
 *
 * Idempotent and non-destructive: every block only CREATES rows that are missing. It
 * never overwrites values an admin has changed in the admin web, so it is safe to run
 * again after every deploy.
 *
 * Deliberately NOT seeded (the admin creates them in the admin web):
 *   - categories / sub-categories (fully admin-managed, unlimited)
 *   - zones (drawn as polygons), brands, stores, items, coupons, banners
 *   - real prices: ad placement prices, vehicle fares and the global commission start
 *     at 0 and inactive where relevant, so nothing is charged before the admin sets it.
 *
 * Super admin: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (min 12 chars) in the
 * environment. If they are missing, the super admin is skipped with a warning.
 */
import {
  AdKind,
  AppKind,
  AppPlatform,
  AttributeType,
  CommissionScope,
  DocumentOwnerType,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import * as argon2 from 'argon2';
import {
  ADMIN_PERMISSIONS as P,
  WILDCARD_PERMISSION,
} from '../src/common/auth/permissions';

const prisma = new PrismaClient();

const DOC_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

type Option = { value: string; label: { en: string } };
const opts = (...values: string[]): Option[] =>
  values.map((v) => ({
    value: v.toLowerCase().replace(/\s+/g, '_'),
    label: { en: v },
  }));

// ------------------------------------------------------------------ admin roles -----

const ADMIN_ROLES: {
  name: string;
  description: string;
  permissions: string[];
}[] = [
  {
    name: 'Super Admin',
    description: 'Full access to everything.',
    permissions: [WILDCARD_PERMISSION],
  },
  {
    name: 'Approval Officer',
    description: 'Reviews and approves new vendors, drivers, documents, items and ads.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.VENDOR_VIEW,
      P.VENDOR_APPROVE,
      P.DELIVERY_MAN_VIEW,
      P.DELIVERY_MAN_APPROVE,
      P.DOCUMENT_VIEW,
      P.ITEM_VIEW,
      P.ITEM_APPROVE,
      P.AD_VIEW,
      P.AD_APPROVE,
      P.REPORTED_LISTING_MANAGE,
    ],
  },
  {
    name: 'Catalog Manager',
    description: 'Manages modules, categories, attributes, brands and products.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.MODULE_MANAGE,
      P.CATEGORY_MANAGE,
      P.ATTRIBUTE_MANAGE,
      P.BRAND_MANAGE,
      P.ITEM_VIEW,
      P.ITEM_MANAGE,
      P.ITEM_APPROVE,
      P.ITEM_FORCE_DELETE,
      P.VEHICLE_CLASS_MANAGE,
    ],
  },
  {
    name: 'Order Manager',
    description: 'Monitors all orders, assigns drivers, handles cancellations and refunds.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.ORDER_VIEW,
      P.ORDER_MANAGE,
      P.ORDER_ASSIGN_DRIVER,
      P.ORDER_REFUND,
      P.CUSTOMER_VIEW,
      P.VENDOR_VIEW,
      P.DELIVERY_MAN_VIEW,
      P.ITEM_VIEW,
    ],
  },
  {
    name: 'Finance Manager',
    description: 'Commission, withdrawals, cash collection and financial reports.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.FINANCE_VIEW,
      P.COMMISSION_MANAGE,
      P.WITHDRAW_MANAGE,
      P.CASH_COLLECT,
      P.REPORT_VIEW,
      P.AD_VIEW,
    ],
  },
  {
    name: 'Marketing Manager',
    description: 'Banners, coupons, campaigns, flash sales, ad placements and push campaigns.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.MARKETING_MANAGE,
      P.AD_VIEW,
      P.AD_APPROVE,
      P.AD_PLACEMENT_MANAGE,
      P.REPORT_VIEW,
    ],
  },
  {
    name: 'Support Agent',
    description: 'Support tickets, disputes and order look-up.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.SUPPORT_MANAGE,
      P.ORDER_VIEW,
      P.CUSTOMER_VIEW,
      P.VENDOR_VIEW,
      P.DELIVERY_MAN_VIEW,
    ],
  },
];

async function seedAdminRoles(): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const role of ADMIN_ROLES) {
    const row = await prisma.adminRole.upsert({
      where: { name: role.name },
      update: {}, // never overwrite permissions an admin has edited
      create: { ...role, isSystem: true },
    });
    ids.set(role.name, row.id);
  }
  return ids;
}

async function seedSuperAdmin(superRoleId: number | undefined): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn(
      '[seed] SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set: super admin skipped.',
    );
    return;
  }
  if (password.length < 12) {
    throw new Error('[seed] SEED_ADMIN_PASSWORD must be at least 12 characters.');
  }
  const existing = await prisma.admin.findUnique({ where: { email } });
  if (existing) {
    console.log(`[seed] super admin ${email} already exists, left unchanged.`);
    return;
  }
  await prisma.admin.create({
    data: {
      fName: process.env.SEED_ADMIN_FIRST_NAME ?? 'Super',
      lName: process.env.SEED_ADMIN_LAST_NAME ?? 'Admin',
      email,
      phone: process.env.SEED_ADMIN_PHONE || null,
      password: await argon2.hash(password, { type: argon2.argon2id }),
      isSuperAdmin: true,
      adminRoleId: superRoleId ?? null,
    },
  });
  console.log(`[seed] super admin ${email} created.`);
}

// ---------------------------------------------------------------------- modules -----

interface ModuleSeed {
  slug: string;
  moduleName: string;
  moduleType: string;
  description: string;
  /** New business types stay inactive until the customer app supports them. */
  status: boolean;
  position: number;
  supportsCart?: boolean;
  inquiryOnly?: boolean;
  supportsVariants?: boolean;
  supportsReturns?: boolean;
  returnDays?: number;
  requiresVehicleClass?: boolean;
  itemApprovalRequired?: boolean;
}

const MODULES: ModuleSeed[] = [
  {
    slug: 'food',
    moduleName: 'Food',
    moduleType: 'food',
    description: 'Restaurants and food delivery',
    status: true,
    position: 1,
  },
  {
    slug: 'grocery',
    moduleName: 'Grocery',
    moduleType: 'grocery',
    description: 'Supermarkets and grocery stores',
    status: true,
    position: 2,
  },
  {
    slug: 'pharmacy',
    moduleName: 'Pharmacy',
    moduleType: 'pharmacy',
    description: 'Pharmacies and health products',
    status: true,
    position: 3,
    itemApprovalRequired: true,
  },
  {
    slug: 'shop',
    moduleName: 'Shop',
    moduleType: 'ecommerce',
    description: 'General shops',
    status: true,
    position: 4,
    supportsReturns: true,
    returnDays: 7,
  },
  {
    slug: 'fashion',
    moduleName: 'Fashion & Clothing',
    moduleType: 'fashion',
    description: 'Clothes, shoes and accessories',
    status: false,
    position: 5,
    supportsReturns: true,
    returnDays: 7,
  },
  {
    slug: 'electronics',
    moduleName: 'Electronics',
    moduleType: 'electronics',
    description: 'Phones, computers, TVs and appliances',
    status: false,
    position: 6,
    supportsReturns: true,
    returnDays: 7,
  },
  {
    slug: 'furniture',
    moduleName: 'Furniture',
    moduleType: 'furniture',
    description: 'Home and office furniture',
    status: false,
    position: 7,
    supportsReturns: true,
    returnDays: 3,
    requiresVehicleClass: true,
  },
  {
    slug: 'vehicles',
    moduleName: 'Cars & Vehicles',
    moduleType: 'vehicle',
    description: 'Car dealers: listings, inquiries and test drives',
    status: false,
    position: 8,
    supportsCart: false,
    inquiryOnly: true,
    supportsVariants: false,
    itemApprovalRequired: true,
  },
  {
    slug: 'parcel',
    moduleName: 'Parcel',
    moduleType: 'parcel',
    description: 'Send parcels across the city',
    status: true,
    position: 9,
    supportsCart: false,
    supportsVariants: false,
  },
];

/**
 * Finds an existing module by slug, else adopts an existing un-slugged module of the
 * same type (created before this migration), else creates it. Existing modules only get
 * their slug filled in; nothing an admin set is changed.
 */
async function seedModules(): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const m of MODULES) {
    let row = await prisma.module.findUnique({ where: { slug: m.slug } });
    if (!row) {
      const legacy = await prisma.module.findFirst({
        where: { moduleType: m.moduleType, slug: null },
        orderBy: { id: 'asc' },
      });
      row = legacy
        ? await prisma.module.update({
            where: { id: legacy.id },
            data: { slug: m.slug },
          })
        : await prisma.module.create({
            data: {
              slug: m.slug,
              moduleName: m.moduleName,
              moduleType: m.moduleType,
              description: m.description,
              status: m.status,
              position: m.position,
              supportsCart: m.supportsCart ?? true,
              inquiryOnly: m.inquiryOnly ?? false,
              supportsVariants: m.supportsVariants ?? true,
              supportsReturns: m.supportsReturns ?? false,
              returnDays: m.returnDays ?? 0,
              requiresVehicleClass: m.requiresVehicleClass ?? false,
              itemApprovalRequired: m.itemApprovalRequired ?? false,
            },
          });
    }
    ids.set(m.slug, row.id);
  }
  return ids;
}

// ---------------------------------------------------------- attribute library -------

interface AttributeSeed {
  code: string;
  name: string;
  type: AttributeType;
  unit?: string;
  options?: Option[];
  isVariantAxis?: boolean;
  isFilterable?: boolean;
}

/**
 * Starter attribute library per module. The admin links them to categories (and can
 * add, edit or disable any of them). Car make/model/year/mileage live in the
 * vehicle_listings table, not here.
 */
const ATTRIBUTES: Record<string, AttributeSeed[]> = {
  fashion: [
    {
      code: 'size',
      name: 'Size',
      type: AttributeType.select,
      isVariantAxis: true,
      options: opts('XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'),
    },
    { code: 'color', name: 'Color', type: AttributeType.color, isVariantAxis: true },
    {
      code: 'material',
      name: 'Material',
      type: AttributeType.select,
      options: opts('Cotton', 'Polyester', 'Wool', 'Leather', 'Denim', 'Silk', 'Linen'),
    },
    {
      code: 'gender',
      name: 'Gender',
      type: AttributeType.select,
      options: opts('Men', 'Women', 'Unisex', 'Kids'),
    },
    {
      code: 'shoe_size',
      name: 'Shoe size',
      type: AttributeType.select,
      isVariantAxis: true,
      options: opts('36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'),
    },
  ],
  electronics: [
    {
      code: 'storage',
      name: 'Storage',
      type: AttributeType.select,
      isVariantAxis: true,
      options: opts('32GB', '64GB', '128GB', '256GB', '512GB', '1TB', '2TB'),
    },
    {
      code: 'ram',
      name: 'RAM',
      type: AttributeType.select,
      isVariantAxis: true,
      options: opts('2GB', '3GB', '4GB', '6GB', '8GB', '12GB', '16GB', '32GB'),
    },
    { code: 'color', name: 'Color', type: AttributeType.color, isVariantAxis: true },
    { code: 'screen_size', name: 'Screen size', type: AttributeType.number, unit: 'inch' },
    { code: 'processor', name: 'Processor', type: AttributeType.text, isFilterable: false },
    { code: 'battery_capacity', name: 'Battery capacity', type: AttributeType.number, unit: 'mAh' },
    {
      code: 'connectivity',
      name: 'Connectivity',
      type: AttributeType.multiselect,
      options: opts('WiFi', 'Bluetooth', '4G', '5G', 'NFC'),
    },
  ],
  furniture: [
    {
      code: 'material',
      name: 'Material',
      type: AttributeType.select,
      options: opts('Wood', 'Metal', 'Glass', 'Fabric', 'Leather', 'Plastic'),
    },
    { code: 'color', name: 'Color', type: AttributeType.color, isVariantAxis: true },
    { code: 'assembly_required', name: 'Assembly required', type: AttributeType.boolean },
    { code: 'seating_capacity', name: 'Seating capacity', type: AttributeType.number },
    {
      code: 'room',
      name: 'Room',
      type: AttributeType.select,
      options: opts('Living room', 'Bedroom', 'Dining', 'Office', 'Outdoor'),
    },
  ],
  vehicles: [
    {
      code: 'drive_type',
      name: 'Drive type',
      type: AttributeType.select,
      options: opts('FWD', 'RWD', 'AWD', '4WD'),
    },
    { code: 'doors', name: 'Doors', type: AttributeType.number },
  ],
};

async function seedAttributes(moduleIds: Map<string, number>): Promise<void> {
  for (const [slug, list] of Object.entries(ATTRIBUTES)) {
    const moduleId = moduleIds.get(slug);
    if (moduleId == null) continue;
    for (const [index, a] of list.entries()) {
      const exists = await prisma.attributeDefinition.findUnique({
        where: { moduleId_code: { moduleId, code: a.code } },
      });
      if (exists) continue;
      await prisma.attributeDefinition.create({
        data: {
          moduleId,
          code: a.code,
          name: a.name,
          type: a.type,
          unit: a.unit ?? null,
          options: (a.options ?? undefined) as Prisma.InputJsonValue | undefined,
          isVariantAxis: a.isVariantAxis ?? false,
          isFilterable: a.isFilterable ?? true,
          position: index,
        },
      });
    }
  }
}

// ------------------------------------------------------------- document types -------

interface DocumentSeed {
  code: string;
  name: string;
  ownerType: DocumentOwnerType;
  moduleSlug?: string;
  isRequired?: boolean;
  hasExpiry?: boolean;
  hasNumber?: boolean;
  description: string;
}

const DOCUMENTS: DocumentSeed[] = [
  // vendors (all modules)
  {
    code: 'business_license',
    name: 'Business licence',
    ownerType: DocumentOwnerType.vendor,
    hasExpiry: true,
    hasNumber: true,
    description: 'Trade / business licence issued by the trade bureau',
  },
  {
    code: 'tin_certificate',
    name: 'TIN certificate',
    ownerType: DocumentOwnerType.vendor,
    hasNumber: true,
    description: 'Taxpayer identification number certificate',
  },
  {
    code: 'owner_national_id',
    name: 'Owner national ID / passport',
    ownerType: DocumentOwnerType.vendor,
    hasNumber: true,
    description: 'Identity document of the business owner',
  },
  // vendors (module-specific)
  {
    code: 'pharmacy_license',
    name: 'Pharmacy licence',
    ownerType: DocumentOwnerType.vendor,
    moduleSlug: 'pharmacy',
    hasExpiry: true,
    hasNumber: true,
    description: 'Licence from the food and drug authority',
  },
  {
    code: 'food_safety_certificate',
    name: 'Food safety / health certificate',
    ownerType: DocumentOwnerType.vendor,
    moduleSlug: 'food',
    isRequired: false,
    hasExpiry: true,
    description: 'Health and hygiene certificate for food businesses',
  },
  {
    code: 'dealer_license',
    name: 'Vehicle dealer licence',
    ownerType: DocumentOwnerType.vendor,
    moduleSlug: 'vehicles',
    hasExpiry: true,
    hasNumber: true,
    description: 'Licence to sell vehicles',
  },
  // delivery men
  {
    code: 'driver_national_id',
    name: 'National ID / passport',
    ownerType: DocumentOwnerType.delivery_man,
    hasNumber: true,
    description: 'Identity document of the driver',
  },
  {
    code: 'driving_license',
    name: 'Driving licence',
    ownerType: DocumentOwnerType.delivery_man,
    hasExpiry: true,
    hasNumber: true,
    description: 'Valid driving licence for the vehicle class',
  },
  {
    code: 'vehicle_registration',
    name: 'Vehicle registration (libre)',
    ownerType: DocumentOwnerType.delivery_man,
    hasExpiry: true,
    hasNumber: true,
    description: 'Registration document of the vehicle used for deliveries',
  },
  {
    code: 'vehicle_insurance',
    name: 'Vehicle insurance',
    ownerType: DocumentOwnerType.delivery_man,
    hasExpiry: true,
    description: 'Third-party insurance of the vehicle',
  },
];

async function seedDocumentTypes(moduleIds: Map<string, number>): Promise<void> {
  for (const [index, d] of DOCUMENTS.entries()) {
    const exists = await prisma.documentType.findUnique({ where: { code: d.code } });
    if (exists) continue;
    const moduleId = d.moduleSlug ? moduleIds.get(d.moduleSlug) : undefined;
    if (d.moduleSlug && moduleId == null) continue;
    await prisma.documentType.create({
      data: {
        code: d.code,
        name: d.name,
        ownerType: d.ownerType,
        moduleId: moduleId ?? null,
        description: d.description,
        isRequired: d.isRequired ?? true,
        hasExpiry: d.hasExpiry ?? false,
        hasNumber: d.hasNumber ?? false,
        allowedMimeTypes: DOC_MIME,
        position: index,
      },
    });
  }
}

// --------------------------------------------------------- vehicles for delivery ----

const VEHICLE_CLASSES = [
  { code: 'bicycle', name: 'Bicycle', rank: 0, maxWeightKg: 10, maxLengthCm: 50 },
  { code: 'motorbike', name: 'Motorbike', rank: 1, maxWeightKg: 25, maxLengthCm: 70 },
  { code: 'car', name: 'Car', rank: 2, maxWeightKg: 150, maxLengthCm: 150 },
  { code: 'van', name: 'Van', rank: 3, maxWeightKg: 800, maxLengthCm: 300 },
  { code: 'truck', name: 'Truck', rank: 4, maxWeightKg: 5000, maxLengthCm: 600 },
];

async function seedVehicles(): Promise<void> {
  for (const v of VEHICLE_CLASSES) {
    const cls = await prisma.vehicleClass.upsert({
      where: { code: v.code },
      update: {},
      create: {
        code: v.code,
        name: v.name,
        rank: v.rank,
        maxWeightKg: new Prisma.Decimal(v.maxWeightKg),
        maxLengthCm: new Prisma.Decimal(v.maxLengthCm),
      },
    });
    // Driver vehicle type served by GET /get-vehicles ({ id, type }).
    const dm = await prisma.dmVehicle.findFirst({ where: { type: v.name } });
    if (!dm) {
      await prisma.dmVehicle.create({
        data: { type: v.name, vehicleClassId: cls.id },
      });
    }
  }
}

// ------------------------------------------------------------------ commission ------

async function seedGlobalCommission(): Promise<void> {
  const exists = await prisma.commissionRule.findFirst({
    where: { scope: CommissionScope.global },
  });
  if (exists) return;
  await prisma.commissionRule.create({
    data: {
      scope: CommissionScope.global,
      orderCommissionPercent: new Prisma.Decimal(0),
      deliveryCommissionPercent: new Prisma.Decimal(0),
      note: 'Platform default. Set the real rate in the admin web.',
    },
  });
}

// ----------------------------------------------------------- business settings ------

const SETTINGS: {
  key: string;
  group: string;
  value: Prisma.InputJsonValue;
  isPublic?: boolean;
  description: string;
}[] = [
  { key: 'currency.code', group: 'general', value: 'ETB', isPublic: true, description: 'ISO currency code' },
  { key: 'currency.symbol', group: 'general', value: 'Br', isPublic: true, description: 'Currency symbol shown in the apps' },
  { key: 'languages', group: 'general', value: ['en', 'am'], isPublic: true, description: 'Enabled languages' },
  { key: 'tax.default_vat_percent', group: 'tax', value: 15, description: 'Default VAT % when a store has none set' },
  { key: 'tax.prices_include_tax', group: 'tax', value: false, description: 'Whether listed prices already include VAT' },
  { key: 'dispatch.dispatch_on', group: 'dispatch', value: 'order_placed', description: 'When the driver search starts: order_placed | vendor_confirmed' },
  { key: 'dispatch.initial_radius_km', group: 'dispatch', value: 3, description: 'Search radius of the first round' },
  { key: 'dispatch.radius_step_km', group: 'dispatch', value: 2, description: 'Radius added on each next round' },
  { key: 'dispatch.max_rounds', group: 'dispatch', value: 3, description: 'Rounds before the order is marked no_driver' },
  { key: 'dispatch.round_timeout_seconds', group: 'dispatch', value: 60, description: 'How long drivers have to accept an offer' },
  { key: 'dispatch.drivers_per_round', group: 'dispatch', value: 5, description: 'Nearest drivers offered per round' },
  { key: 'driver.max_active_orders', group: 'driver', value: 1, description: 'Orders a driver can carry at once' },
  { key: 'driver.max_cash_in_hand', group: 'driver', value: 0, description: 'COD cash limit before new COD offers stop (0 = no limit)' },
  { key: 'driver.location_stale_minutes', group: 'driver', value: 10, description: 'Driver is set offline after this long without a location update' },
  { key: 'driver.min_withdraw_amount', group: 'finance', value: 0, description: 'Minimum driver withdrawal' },
  { key: 'vendor.min_withdraw_amount', group: 'finance', value: 0, description: 'Minimum vendor withdrawal' },
  { key: 'order.delivery_otp_required', group: 'order', value: true, description: 'Driver must enter the customer OTP to complete delivery' },
  { key: 'order.vendor_confirm_timeout_minutes', group: 'order', value: 15, description: 'Unconfirmed orders are auto-cancelled after this time' },
  {
    key: 'order.delay_alert_minutes',
    group: 'order',
    value: { pending: 10, confirmed: 30, searching: 15, assigned: 20, picked_up: 60 },
    description: 'Flag an order stuck in a step longer than this (minutes)',
  },
  { key: 'referral.referrer_reward_amount', group: 'marketing', value: 0, description: 'Wallet credit to the referrer on the referee’s first delivered order' },
  { key: 'ads.review_required', group: 'marketing', value: true, description: 'Paid banners need admin approval before going live' },
];

async function seedSettings(): Promise<void> {
  for (const s of SETTINGS) {
    await prisma.businessSetting.upsert({
      where: { key: s.key },
      update: {},
      create: {
        key: s.key,
        group: s.group,
        value: s.value,
        isPublic: s.isPublic ?? false,
        description: s.description,
      },
    });
  }
}

// --------------------------------------------------------------- ad placements ------

const PLACEMENTS: { code: string; name: string; kind: AdKind; description: string }[] = [
  { code: 'home_top_slider', name: 'Home top slider', kind: AdKind.banner, description: 'Main slider on the home screen' },
  { code: 'home_middle_banner', name: 'Home middle banner', kind: AdKind.banner, description: 'Banner in the middle of the home screen' },
  { code: 'category_page_banner', name: 'Category page banner', kind: AdKind.banner, description: 'Top of a category page' },
  { code: 'search_results_banner', name: 'Search results banner', kind: AdKind.banner, description: 'Top of search results' },
  { code: 'store_page_banner', name: 'Store page banner', kind: AdKind.banner, description: 'Vendor’s own store page' },
  { code: 'product_boost', name: 'Product boost', kind: AdKind.product_boost, description: 'Product shown first in its category and in search' },
];

async function seedPlacements(): Promise<void> {
  for (const [index, p] of PLACEMENTS.entries()) {
    await prisma.adPlacement.upsert({
      where: { code: p.code },
      update: {},
      create: {
        code: p.code,
        name: p.name,
        kind: p.kind,
        description: p.description,
        pricePerDay: new Prisma.Decimal(0),
        position: index,
        // Inactive until the admin sets a price.
        status: false,
      },
    });
  }
}

// ------------------------------------------------------------ withdraw methods ------

const WITHDRAW_METHODS = [
  {
    methodName: 'Bank transfer',
    isDefault: true,
    methodFields: [
      { input_name: 'bank_name', input_type: 'text', placeholder: 'Bank name', is_required: true },
      { input_name: 'account_holder_name', input_type: 'text', placeholder: 'Account holder name', is_required: true },
      { input_name: 'account_number', input_type: 'text', placeholder: 'Account number', is_required: true },
    ],
  },
  {
    methodName: 'Telebirr',
    isDefault: false,
    methodFields: [
      { input_name: 'phone_number', input_type: 'phone', placeholder: 'Telebirr phone number', is_required: true },
      { input_name: 'account_holder_name', input_type: 'text', placeholder: 'Account holder name', is_required: true },
    ],
  },
  {
    methodName: 'CBE Birr',
    isDefault: false,
    methodFields: [
      { input_name: 'phone_number', input_type: 'phone', placeholder: 'CBE Birr phone number', is_required: true },
      { input_name: 'account_holder_name', input_type: 'text', placeholder: 'Account holder name', is_required: true },
    ],
  },
];

async function seedWithdrawMethods(): Promise<void> {
  for (const m of WITHDRAW_METHODS) {
    const exists = await prisma.withdrawMethod.findFirst({
      where: { methodName: m.methodName },
    });
    if (exists) continue;
    await prisma.withdrawMethod.create({
      data: {
        methodName: m.methodName,
        isDefault: m.isDefault,
        methodFields: m.methodFields as Prisma.InputJsonValue,
      },
    });
  }
}

// --------------------------------------------------------------- app versions -------

async function seedAppVersions(): Promise<void> {
  for (const app of [AppKind.customer, AppKind.vendor, AppKind.driver]) {
    for (const platform of [AppPlatform.android, AppPlatform.ios]) {
      await prisma.appVersion.upsert({
        where: { app_platform: { app, platform } },
        update: {},
        create: {
          app,
          platform,
          minimumVersion: '1.0.0',
          latestVersion: '1.0.0',
        },
      });
    }
  }
}

// ---------------------------------------------------------------------- main --------

async function main(): Promise<void> {
  const roleIds = await seedAdminRoles();
  await seedSuperAdmin(roleIds.get('Super Admin'));
  const moduleIds = await seedModules();
  await seedAttributes(moduleIds);
  await seedDocumentTypes(moduleIds);
  await seedVehicles();
  await seedGlobalCommission();
  await seedSettings();
  await seedPlacements();
  await seedWithdrawMethods();
  await seedAppVersions();
  console.log('[seed] done.');
}

main()
  .catch((err: unknown) => {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
