/**
 * One-off generator that appends the multi-actor (vendor / delivery-man / admin) folders
 * and the new customer endpoints (campaigns, zone, returns, dispatch) to the existing
 * addismart Postman collection, then rewrites the file. Idempotent: it removes any folder
 * it is about to add before adding it, so re-running does not duplicate.
 *
 * Run: node postman/extend-collection.mjs   (from the backend/ directory)
 */
import { readFileSync, writeFileSync } from 'fs';

const FILE = new URL('./6amMart.postman_collection.json', import.meta.url);
const col = JSON.parse(readFileSync(FILE, 'utf8'));

// ---- variables ----
const extraVars = {
  vendor_token: '',
  vendor_refresh_token: '',
  delivery_token: '',
  delivery_refresh_token: '',
  admin_token: '',
  admin_refresh_token: '',
  vendor_email: 'vendor@example.com',
  vendor_phone: '+15550000002',
  driver_phone: '+15550000003',
  admin_email: 'admin@addismart.com',
  last_approval_id: '',
  last_category_id: '',
  last_withdraw_id: '',
  last_zone_id: '',
};
col.variable = col.variable || [];
const haveVar = new Set(col.variable.map((v) => v.key));
for (const [key, value] of Object.entries(extraVars)) {
  if (!haveVar.has(key)) col.variable.push({ key, value });
}

// ---- helpers to build items ----
const H_JSON = [{ key: 'Content-Type', value: 'application/json' }];

function url(path, query) {
  const clean = path.replace(/^\//, '');
  const u = {
    raw: `{{base_url}}/${clean}${query ? '?' + query.map((q) => `${q.key}=${q.value}`).join('&') : ''}`,
    host: ['{{base_url}}'],
    path: clean.split('/'),
  };
  if (query) u.query = query;
  return u;
}

function req(name, method, path, { token, body, query, noauth, formdata } = {}) {
  const request = { method, header: [], url: url(path, query) };
  if (noauth) request.auth = { type: 'noauth' };
  else if (token)
    request.auth = {
      type: 'bearer',
      bearer: [{ key: 'token', value: `{{${token}}}`, type: 'string' }],
    };
  if (body !== undefined) {
    request.header = H_JSON;
    request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2) };
  }
  if (formdata) {
    request.body = { mode: 'formdata', formdata };
  }
  return { name, request };
}

function folder(name, items) {
  return { name, item: items };
}

// A login test script that stashes the token into a collection variable.
function saveTokenScript(varName) {
  return {
    listen: 'test',
    script: {
      type: 'text/javascript',
      exec: [
        'const b = pm.response.json();',
        `if (b.token) pm.collectionVariables.set('${varName}', b.token);`,
        `if (b.refresh_token) pm.collectionVariables.set('${varName.replace('_token','_refresh_token')}', b.refresh_token);`,
      ],
    },
  };
}
function withTest(item, varName) {
  item.event = [saveTokenScript(varName)];
  return item;
}

// ---- new customer folders ----
const customerNew = [
  folder('Campaign', [
    req('Basic campaigns', 'GET', '/campaigns/basic', { noauth: true }),
    req('Basic campaign details', 'GET', '/campaigns/basic-campaign-details', {
      noauth: true,
      query: [{ key: 'basic_campaign_id', value: '1' }],
    }),
    req('Item campaigns', 'GET', '/campaigns/item', { noauth: true }),
  ]),
  folder('Zone', [req('Zone list', 'GET', '/zone/list', { noauth: true })]),
  folder('Returns', [
    req('My returns', 'GET', '/customer/returns', { token: 'access_token' }),
    req('Request return', 'POST', '/customer/returns', {
      token: 'access_token',
      formdata: [
        { key: 'order_id', value: '{{last_order_id}}', type: 'text' },
        { key: 'reason', value: 'Damaged', type: 'text' },
      ],
    }),
    req('Cancel return', 'PUT', '/customer/returns/1/cancel', { token: 'access_token' }),
  ]),
  folder('Dispatch (customer)', [
    req('Delivery availability', 'GET', '/customer/delivery/availability', {
      token: 'access_token',
      query: [
        { key: 'store_id', value: '{{last_store_id}}' },
        { key: 'latitude', value: '{{latitude}}' },
        { key: 'longitude', value: '{{longitude}}' },
      ],
    }),
    req('Request driver', 'POST', '/customer/order/request-driver', {
      token: 'access_token',
      body: { order_id: '{{last_order_id}}' },
    }),
    req('Order timeline', 'GET', '/customer/order/timeline', {
      token: 'access_token',
      query: [{ key: 'order_id', value: '{{last_order_id}}' }],
    }),
  ]),
];

// ---- Vendor ----
const vendor = folder('Vendor', [
  withTest(
    req('Register (multipart)', 'POST', '/auth/vendor/register', {
      noauth: true,
      formdata: [
        { key: 'f_name', value: 'Store', type: 'text' },
        { key: 'l_name', value: 'Owner', type: 'text' },
        { key: 'phone', value: '{{vendor_phone}}', type: 'text' },
        { key: 'email', value: '{{vendor_email}}', type: 'text' },
        { key: 'password', value: '{{password}}', type: 'text' },
        { key: 'zone_id', value: '1', type: 'text' },
        { key: 'module_id', value: '1', type: 'text' },
        { key: 'latitude', value: '{{latitude}}', type: 'text' },
        { key: 'longitude', value: '{{longitude}}', type: 'text' },
        { key: 'name', value: 'My Shop', type: 'text' },
        { key: 'logo', type: 'file', src: [] },
        { key: 'cover_photo', type: 'file', src: [] },
        { key: 'business_license[]', type: 'file', src: [] },
      ],
    }),
    'vendor_token',
  ),
  withTest(
    req('Login', 'POST', '/auth/vendor/login', {
      noauth: true,
      body: { email: '{{vendor_email}}', password: '{{password}}' },
    }),
    'vendor_token',
  ),
  req('Employee login', 'POST', '/auth/vendor/employee/login', {
    noauth: true,
    body: { phone: '+15550000009', password: '{{password}}' },
  }),
  req('Approval status', 'GET', '/vendor/approval-status', { token: 'vendor_token' }),
  req('Profile', 'GET', '/vendor/profile', { token: 'vendor_token' }),
  req('Store', 'GET', '/vendor/store', { token: 'vendor_token' }),
  req('Dashboard', 'GET', '/vendor/dashboard', { token: 'vendor_token' }),
  req('Update business setup', 'PUT', '/vendor/update-business-setup', {
    token: 'vendor_token',
    body: { minimum_order: 50, free_delivery: false, tax: 15 },
  }),
  req('Toggle store open', 'PUT', '/vendor/toggle-store-open', {
    token: 'vendor_token',
    body: { open: true },
  }),
  req('Schedule list', 'GET', '/vendor/schedule', { token: 'vendor_token' }),
  req('Add schedule', 'POST', '/vendor/schedule', {
    token: 'vendor_token',
    body: { day: 1, opening_time: '09:00', closing_time: '21:00' },
  }),
  req('Upload item images', 'POST', '/vendor/upload-images', {
    token: 'vendor_token',
    formdata: [{ key: 'images[]', type: 'file', src: [] }],
  }),
  req('Items', 'GET', '/vendor/items', { token: 'vendor_token' }),
  req('Item status summary', 'GET', '/vendor/items/status-summary', { token: 'vendor_token' }),
  req('Items trash', 'GET', '/vendor/items/trash', { token: 'vendor_token' }),
  req('Create item', 'POST', '/vendor/items', {
    token: 'vendor_token',
    body: {
      name: 'Blue Shirt',
      category_id: 1,
      price: 300,
      stock: 20,
      attributes: { color: 'blue' },
      variants: [{ attributes: { size: 'm' }, price: 300, stock: 10 }],
    },
  }),
  req('Update item', 'PUT', '/vendor/items/1', {
    token: 'vendor_token',
    body: { name: 'Blue Shirt', category_id: 1, price: 320 },
  }),
  req('Update stock', 'PUT', '/vendor/items/1/stock', {
    token: 'vendor_token',
    body: { stock: 15 },
  }),
  req('Set item status', 'PUT', '/vendor/items/1/status', {
    token: 'vendor_token',
    body: { status: true },
  }),
  req('Soft delete item', 'DELETE', '/vendor/items/1', { token: 'vendor_token' }),
  req('Restore item', 'PUT', '/vendor/items/1/restore', { token: 'vendor_token' }),
  req('Orders current', 'GET', '/vendor/orders/current', { token: 'vendor_token' }),
  req('Orders completed', 'GET', '/vendor/orders/completed', { token: 'vendor_token' }),
  req('Orders board', 'GET', '/vendor/orders/board', { token: 'vendor_token' }),
  req('Order details', 'GET', '/vendor/orders/1', { token: 'vendor_token' }),
  req('Update order status', 'PUT', '/vendor/orders/update-status', {
    token: 'vendor_token',
    body: { order_id: 1, status: 'confirmed', processing_time: 20 },
  }),
  req('Wallet', 'GET', '/vendor/wallet', { token: 'vendor_token' }),
  req('Wallet transactions', 'GET', '/vendor/wallet/transactions', { token: 'vendor_token' }),
  req('Withdraw methods', 'GET', '/vendor/withdraw-methods', { token: 'vendor_token' }),
  req('Add payout account', 'POST', '/vendor/payout-accounts', {
    token: 'vendor_token',
    body: { method_id: 1, details: { account_number: '1000', account_holder_name: 'Owner' } },
  }),
  req('Request withdraw', 'POST', '/vendor/withdraw-requests', {
    token: 'vendor_token',
    body: { amount: 100 },
  }),
  req('Coupons', 'GET', '/vendor/coupons', { token: 'vendor_token' }),
  req('Create coupon', 'POST', '/vendor/coupons', {
    token: 'vendor_token',
    body: { code: 'SHOP10', discount: 10, discount_type: 'percent', min_purchase: 100 },
  }),
  req('Set discount', 'PUT', '/vendor/discount', {
    token: 'vendor_token',
    body: { discount: 5, discount_type: 'percent' },
  }),
  req('Campaigns', 'GET', '/vendor/campaigns', { token: 'vendor_token' }),
  req('Join campaign', 'POST', '/vendor/campaigns/1/join', { token: 'vendor_token' }),
  req('Reviews', 'GET', '/vendor/reviews', { token: 'vendor_token' }),
  req('Reply review', 'POST', '/vendor/reviews/1/reply', {
    token: 'vendor_token',
    body: { reply: 'Thank you!' },
  }),
  req('Roles', 'GET', '/vendor/roles', { token: 'vendor_token' }),
  req('Create role', 'POST', '/vendor/roles', {
    token: 'vendor_token',
    body: { name: 'Cashier', permissions: ['order.view', 'order.manage'] },
  }),
  req('Employees', 'GET', '/vendor/employees', { token: 'vendor_token' }),
  req('Create employee', 'POST', '/vendor/employees', {
    token: 'vendor_token',
    body: { f_name: 'Emp', phone: '+15550000009', password: '{{password}}', role_id: 1 },
  }),
  req('Ad placements', 'GET', '/vendor/ad-placements', { token: 'vendor_token' }),
  req('Ad quote', 'GET', '/vendor/ads/quote', {
    token: 'vendor_token',
    query: [
      { key: 'placement_id', value: '1' },
      { key: 'start_date', value: '2026-12-10' },
      { key: 'end_date', value: '2026-12-17' },
    ],
  }),
  req('Create ad', 'POST', '/vendor/ads', {
    token: 'vendor_token',
    formdata: [
      { key: 'placement_id', value: '1', type: 'text' },
      { key: 'start_date', value: '2026-12-10', type: 'text' },
      { key: 'end_date', value: '2026-12-17', type: 'text' },
      { key: 'image', type: 'file', src: [] },
    ],
  }),
  req('Pay ad from wallet', 'POST', '/vendor/ads/1/pay', { token: 'vendor_token' }),
  req('My ads', 'GET', '/vendor/ads', { token: 'vendor_token' }),
]);

// ---- Delivery man ----
const driver = folder('Delivery Man', [
  withTest(
    req('Register (multipart)', 'POST', '/auth/delivery-man/store', {
      noauth: true,
      formdata: [
        { key: 'f_name', value: 'Dawit', type: 'text' },
        { key: 'l_name', value: 'K', type: 'text' },
        { key: 'phone', value: '{{driver_phone}}', type: 'text' },
        { key: 'email', value: 'driver@example.com', type: 'text' },
        { key: 'password', value: '{{password}}', type: 'text' },
        { key: 'identity_type', value: 'national_id', type: 'text' },
        { key: 'identity_number', value: 'ID-1', type: 'text' },
        { key: 'earning', value: 'freelance', type: 'text' },
        { key: 'zone_id', value: '1', type: 'text' },
        { key: 'vehicle_id', value: '1', type: 'text' },
        { key: 'image', type: 'file', src: [] },
        { key: 'identity_image[]', type: 'file', src: [] },
      ],
    }),
    'delivery_token',
  ),
  withTest(
    req('Login', 'POST', '/auth/delivery-man/login', {
      noauth: true,
      body: { phone: '{{driver_phone}}', password: '{{password}}' },
    }),
    'delivery_token',
  ),
  req('Get vehicles (public)', 'GET', '/get-vehicles', { noauth: true }),
  req('Last location (public)', 'GET', '/delivery-man/last-location', {
    noauth: true,
    query: [{ key: 'order_id', value: '{{last_order_id}}' }],
  }),
  req('Approval status', 'GET', '/delivery-man/approval-status', { token: 'delivery_token' }),
  req('Profile', 'GET', '/delivery-man/profile', { token: 'delivery_token' }),
  req('Go online', 'PUT', '/delivery-man/update-active-status', {
    token: 'delivery_token',
    body: { active: true },
  }),
  req('Record location', 'POST', '/delivery-man/record-location-data', {
    token: 'delivery_token',
    body: { latitude: 9.03, longitude: 38.74 },
  }),
  req('Latest offers', 'GET', '/delivery-man/latest-orders', { token: 'delivery_token' }),
  req('Accept order', 'PUT', '/delivery-man/accept-order', {
    token: 'delivery_token',
    body: { order_id: '{{last_order_id}}' },
  }),
  req('Decline order', 'PUT', '/delivery-man/decline-order', {
    token: 'delivery_token',
    body: { order_id: '{{last_order_id}}' },
  }),
  req('Current orders', 'GET', '/delivery-man/current-orders', { token: 'delivery_token' }),
  req('All orders', 'GET', '/delivery-man/all-orders', { token: 'delivery_token' }),
  req('Order details', 'GET', '/delivery-man/order-details/1', { token: 'delivery_token' }),
  req('Update order status', 'PUT', '/delivery-man/update-order-status', {
    token: 'delivery_token',
    body: { order_id: 1, status: 'picked_up' },
  }),
  req('Deliver with proof (multipart)', 'POST', '/delivery-man/order/1/proof', {
    token: 'delivery_token',
    formdata: [
      { key: 'otp', value: '1234', type: 'text' },
      { key: 'order_proof[]', type: 'file', src: [] },
    ],
  }),
  req('Wallet', 'GET', '/delivery-man/wallet', { token: 'delivery_token' }),
  req('Earnings', 'GET', '/delivery-man/earnings', { token: 'delivery_token' }),
  req('Request withdraw', 'POST', '/delivery-man/withdraw-requests', {
    token: 'delivery_token',
    body: { amount: 50 },
  }),
]);

// ---- Admin ----
const admin = folder('Admin', [
  withTest(
    req('Login', 'POST', '/admin/login', {
      noauth: true,
      body: { email: '{{admin_email}}', password: '{{password}}' },
    }),
    'admin_token',
  ),
  req('Profile', 'GET', '/admin/profile', { token: 'admin_token' }),
  req('Dashboard', 'GET', '/admin/dashboard', { token: 'admin_token' }),
  // approvals
  req('Approval queue', 'GET', '/admin/approvals', {
    token: 'admin_token',
    query: [{ key: 'status', value: 'pending' }],
  }),
  req('Approval detail', 'GET', '/admin/approvals/1', { token: 'admin_token' }),
  req('Approve', 'POST', '/admin/approvals/1/approve', {
    token: 'admin_token',
    body: { note: 'Looks good' },
  }),
  req('Reject', 'POST', '/admin/approvals/1/reject', {
    token: 'admin_token',
    body: { reason: 'Documents unclear' },
  }),
  req('Request more info', 'POST', '/admin/approvals/1/request-info', {
    token: 'admin_token',
    body: { note: 'Please re-upload the licence' },
  }),
  // catalog tree + zones
  req('Category tree', 'GET', '/admin/categories/tree', { token: 'admin_token' }),
  req('Create category', 'POST', '/admin/categories', {
    token: 'admin_token',
    body: { name: 'Phones', module_id: 1, parent_id: 0 },
  }),
  req('Move category', 'PUT', '/admin/categories/1/move', {
    token: 'admin_token',
    body: { parent_id: 2 },
  }),
  req('Set category attributes', 'PUT', '/admin/categories/1/attributes', {
    token: 'admin_token',
    body: { attributes: [{ attribute_id: 1, is_required: true }] },
  }),
  req('Zones', 'GET', '/admin/zones', { token: 'admin_token' }),
  req('Create zone', 'POST', '/admin/zones', {
    token: 'admin_token',
    body: {
      name: 'Addis Central',
      coordinates: [[38.7, 9.0], [38.8, 9.0], [38.8, 9.1], [38.7, 9.1]],
      per_km_shipping_charge: 5,
    },
  }),
  // catalog crud
  req('Modules', 'GET', '/admin/modules', { token: 'admin_token' }),
  req('Upsert module', 'POST', '/admin/modules', {
    token: 'admin_token',
    body: { module_name: 'Electronics', module_type: 'electronics', slug: 'electronics' },
  }),
  req('Attributes', 'GET', '/admin/attributes', { token: 'admin_token' }),
  req('Upsert attribute', 'POST', '/admin/attributes', {
    token: 'admin_token',
    body: { code: 'storage', name: 'Storage', type: 'select', is_variant_axis: true },
  }),
  req('Brands', 'GET', '/admin/brands', { token: 'admin_token' }),
  req('Vehicle classes', 'GET', '/admin/vehicle-classes', { token: 'admin_token' }),
  req('Document types', 'GET', '/admin/document-types', { token: 'admin_token' }),
  // orders
  req('Orders', 'GET', '/admin/orders', { token: 'admin_token' }),
  req('Orders live', 'GET', '/admin/orders/live', { token: 'admin_token' }),
  req('Order detail', 'GET', '/admin/orders/1', { token: 'admin_token' }),
  req('Override status', 'PUT', '/admin/orders/1/status', {
    token: 'admin_token',
    body: { status: 'confirmed', note: 'Manual' },
  }),
  req('Assign driver', 'PUT', '/admin/orders/1/assign-driver', {
    token: 'admin_token',
    body: { delivery_man_id: 1 },
  }),
  req('Refund', 'POST', '/admin/orders/1/refund', {
    token: 'admin_token',
    body: { approve: true, note: 'Customer complaint' },
  }),
  // users
  req('Customers', 'GET', '/admin/customers', { token: 'admin_token' }),
  req('Block customer', 'PUT', '/admin/customers/1/status', {
    token: 'admin_token',
    body: { active: false },
  }),
  req('Adjust wallet', 'PUT', '/admin/customers/1/wallet', {
    token: 'admin_token',
    body: { amount: 50, reason: 'Goodwill' },
  }),
  req('Vendors', 'GET', '/admin/vendors', { token: 'admin_token' }),
  req('Suspend vendor', 'PUT', '/admin/vendors/1/suspend', { token: 'admin_token' }),
  req('Store commission', 'PUT', '/admin/stores/1/commission', {
    token: 'admin_token',
    body: { percent: 12.5 },
  }),
  req('Drivers', 'GET', '/admin/delivery-men', { token: 'admin_token' }),
  // finance
  req('Commission rules', 'GET', '/admin/commission-rules', { token: 'admin_token' }),
  req('Upsert commission rule', 'POST', '/admin/commission-rules', {
    token: 'admin_token',
    body: { scope: 'global', order_commission_percent: 10, delivery_commission_percent: 0 },
  }),
  req('Withdrawals', 'GET', '/admin/withdrawals', { token: 'admin_token' }),
  req('Decide withdrawal', 'PUT', '/admin/withdrawals/1/decide', {
    token: 'admin_token',
    body: { decision: 'approve', admin_note: 'OK' },
  }),
  req('Collect cash', 'POST', '/admin/delivery-men/1/collect-cash', {
    token: 'admin_token',
    body: { amount: 200, method: 'cash' },
  }),
  req('Order transactions', 'GET', '/admin/order-transactions', { token: 'admin_token' }),
  // marketing
  req('Banners', 'GET', '/admin/banners', { token: 'admin_token' }),
  req('Upsert banner', 'POST', '/admin/banners', {
    token: 'admin_token',
    body: { title: 'Promo', type: 'default', image: '/uploads/x.png', module_id: 1 },
  }),
  req('Coupons', 'GET', '/admin/coupons', { token: 'admin_token' }),
  req('Upsert coupon', 'POST', '/admin/coupons', {
    token: 'admin_token',
    body: { code: 'WELCOME', discount: 15, discount_type: 'percent', coupon_type: 'default' },
  }),
  req('Campaigns', 'GET', '/admin/campaigns', { token: 'admin_token' }),
  req('Create campaign', 'POST', '/admin/campaigns', {
    token: 'admin_token',
    body: {
      title: 'Holiday',
      available_date_starts: '2026-12-20',
      available_date_ends: '2026-12-31',
    },
  }),
  req('Flash sales', 'GET', '/admin/flash-sales', { token: 'admin_token' }),
  req('Create flash sale', 'POST', '/admin/flash-sales', {
    token: 'admin_token',
    body: { item_id: 1, discount: 20, start_date: '2026-12-20', end_date: '2026-12-25' },
  }),
  req('Wallet bonuses', 'GET', '/admin/wallet-bonuses', { token: 'admin_token' }),
  req('Upsert ad placement', 'POST', '/admin/ad-placements', {
    token: 'admin_token',
    body: { code: 'home_top_slider', name: 'Home top slider', price_per_day: 100 },
  }),
  req('Send push', 'POST', '/admin/notifications/send', {
    token: 'admin_token',
    body: { title: 'Hello', description: 'Big sale today!' },
  }),
  // settings
  req('Business settings', 'GET', '/admin/settings/business', { token: 'admin_token' }),
  req('Set business setting', 'PUT', '/admin/settings/business', {
    token: 'admin_token',
    body: { key: 'dispatch.max_rounds', value: 4, group: 'dispatch' },
  }),
  req('App config', 'GET', '/admin/settings/app-config', { token: 'admin_token' }),
  req('HTML pages', 'GET', '/admin/settings/pages', { token: 'admin_token' }),
  req('App versions', 'GET', '/admin/settings/app-versions', { token: 'admin_token' }),
  // staff & roles
  req('Permissions catalogue', 'GET', '/admin/permissions', { token: 'admin_token' }),
  req('Roles', 'GET', '/admin/roles', { token: 'admin_token' }),
  req('Create role', 'POST', '/admin/roles', {
    token: 'admin_token',
    body: { name: 'Support', permissions: ['dashboard.view', 'support.manage'] },
  }),
  req('Staff', 'GET', '/admin/staff', { token: 'admin_token' }),
  req('Create staff', 'POST', '/admin/staff', {
    token: 'admin_token',
    body: { f_name: 'New', email: 'new@addismart.com', password: '{{password}}', role_id: 1 },
  }),
  // moderation & support
  req('Reports', 'GET', '/admin/reports', { token: 'admin_token' }),
  req('Resolve report', 'PUT', '/admin/reports/1/resolve', {
    token: 'admin_token',
    body: { action: 'hide_item' },
  }),
  req('Hide review', 'PUT', '/admin/reviews/1/hide', {
    token: 'admin_token',
    body: { hidden: true },
  }),
  req('Permanently delete item', 'DELETE', '/admin/items/1', { token: 'admin_token' }),
  req('Tickets', 'GET', '/admin/tickets', { token: 'admin_token' }),
  req('Reply ticket', 'POST', '/admin/tickets/1/reply', {
    token: 'admin_token',
    body: { message: 'We are looking into it.' },
  }),
  // reports
  req('Sales report', 'GET', '/admin/reports/sales', { token: 'admin_token' }),
  req('Report by module', 'GET', '/admin/reports/by-module', { token: 'admin_token' }),
  req('Top stores', 'GET', '/admin/reports/top-stores', { token: 'admin_token' }),
  req('Top drivers', 'GET', '/admin/reports/top-drivers', { token: 'admin_token' }),
]);

// ---- splice: remove any of these folders if present, then append ----
const newFolders = [...customerNew, vendor, driver, admin];
const names = new Set(newFolders.map((f) => f.name));
col.item = col.item.filter((it) => !names.has(it.name));
col.item.push(...newFolders);

writeFileSync(FILE, JSON.stringify(col, null, 2) + '\n', 'utf8');
console.log(
  `Postman collection updated: ${col.item.length} folders, +${newFolders.length} new.`,
);
