# addismart Admin Web — Implementation Plan (feature by feature)

This plan turns the **shadcn-ui-kit** dashboard (`admin/`) into the addismart admin web,
wired to the completed backend (`backend/`, Phases 1–6). It is the Phase 7 deliverable of
`IMPLEMENTATION_PLAN.md`.

**Read first:** root `HANDOFF.md`, `IMPLEMENTATION_PLAN.md` §5 (admin web),
`backend/BACKEND_FEATURES.md` §10 (admin routes), `backend/BACKEND_RULES.md`.

---

## 0. What exists today (template audit)

| Area | State | Verdict |
|---|---|---|
| Stack | Next.js 15 (App Router), React 19, TypeScript 5.8, Tailwind v4, shadcn/radix (49 ui components), TanStack Table, React Hook Form + Zod, Recharts, zustand, sonner, next-themes, @dnd-kit, tiptap | Matches the plan's stack. **No map library yet** — add `leaflet` + `leaflet-draw` + `react-leaflet` for zones/order map. **No socket client** — add `socket.io-client`. **No server data fetching** — add `@tanstack/react-query`. |
| Routing | `app/dashboard/(auth)` protected group + `(guest)` auth group, both with their own `layout.tsx` | Reuse these two groups. Our pages go under `(auth)`; login/2FA under `(guest)`. |
| Layout | `components/layout/sidebar/app-sidebar.tsx`, `nav-main.tsx` (menu is a hardcoded `navItems` array), header with search/notifications/user-menu/theme | Replace `navItems` with addismart menu, permission-filtered. Keep the sidebar/header shell. |
| Auth | `middleware.ts` only redirects `/` and `/dashboard` to the demo. **No real auth, no API client, no session.** | Build from scratch: BFF proxy + httpOnly cookies + guarded middleware. |
| Demo pages | `(auth)/ecommerce`, `sales`, `crm`, `finance`, `pages/{products,orders,users,settings,profile}`, many app demos (kanban, mail, chat, pos…) | Keep as **pattern references** (data-table, forms, charts, detail pages). Delete or ignore the unrelated demos (crypto, hotel, academy, hospital, AI apps) before ship. |

Backend facts this plan is built on (verified against source):
- API base: `/api/v1`. Admin login is **public**; everything else needs
  `Authorization: Bearer <admin JWT>` where the token carries `type: 'admin'`,
  `roleId`, `isSuperAdmin`.
- `POST /api/v1/admin/login` → `{ token, refresh_token, admin: { id, f_name, l_name,
  email, image, is_super_admin, role, permissions[], two_factor_enabled } }`.
  2FA: when enabled, a missing/wrong `otp` returns 401 with `errors[0].code === '2fa'`.
- `GET /api/v1/admin/profile` → same admin shape incl. `permissions[]` (super admin = `['*']`).
- Error envelope everywhere: `{ message, errors: [{ code, message }] }`.
- Realtime: Socket.IO namespace `/tracking`, room `admin:orders`; events
  `order:status`, `driver:location`, `delivery:assigned`, `delivery:no_driver`.
- 105 admin routes across 12 controllers (mapped per feature below).

---

## 1. Foundation (build before any feature)

### 1.1 Dependencies to add
`@tanstack/react-query`, `socket.io-client`, `leaflet`, `react-leaflet`, `leaflet-draw`,
`@types/leaflet`. (User runs `npm install`; I only edit `package.json` + write code.)

### 1.2 Security model — BFF (browser never holds the JWT)
```
admin/.env.example                      BACKEND_URL=http://localhost:3000/api/v1, COOKIE_SECRET
admin/src/lib/auth/session.ts           read/write httpOnly cookies (addismart_at, addismart_rt)
admin/src/lib/auth/tokens.ts            refresh via POST /auth/refresh on 401, rotate cookies
admin/app/api/[...path]/route.ts        BFF proxy: attach Bearer from cookie, forward to BACKEND_URL,
                                        pass through multipart, stream signed-doc downloads
admin/app/api/auth/login/route.ts       calls backend login, sets cookies, returns admin profile (no token)
admin/app/api/auth/logout/route.ts      calls backend logout, clears cookies
middleware.ts (rewrite)                 guard (auth) pages: no session cookie -> redirect /dashboard/login;
                                        `/` and `/dashboard` -> /dashboard/default
```
Cookies: `httpOnly`, `secure`, `sameSite=strict`. The browser calls `/api/*` (same origin);
the proxy injects the token. On a 401 the proxy tries one refresh, else clears cookies.

### 1.3 Data + API client layer
```
admin/src/lib/api/client.ts             typed fetch wrapper hitting /api/* (the BFF); unwraps error envelope
admin/src/lib/api/endpoints/*.ts        one file per feature: typed calls (orders.ts, approvals.ts, ...)
admin/src/lib/api/types.ts              shared wire types (snake_case in -> camelCase out as needed)
admin/src/providers/query-provider.tsx  QueryClientProvider (wrap (auth) layout)
admin/src/lib/socket.ts                 socket.io-client to /tracking with admin token via BFF handshake
```

### 1.4 Permissions in the UI
```
admin/src/lib/permissions.ts            ADMIN_PERMISSIONS mirror of backend permissions.ts
admin/src/providers/session-provider.tsx  holds admin profile + permissions[]; hook usePermission(code)
admin/src/components/auth/can.tsx        <Can permission="order.refund">...</Can>
```
Super admin (`is_super_admin`/`['*']`) bypasses all checks. Menu items and page actions
are hidden/disabled by permission; the backend still enforces (defense in depth).

### 1.5 Shared building blocks (reuse template patterns)
- `components/shared/data-table/` — generic TanStack Table (server pagination, sort, filter,
  column visibility) factored from `pages/orders` + `pages/users` demos.
- `components/shared/page-header.tsx`, `confirm-dialog.tsx`, `status-badge.tsx`,
  `money.tsx` (ETB formatting), `empty-state.tsx`, `form-field.tsx` (RHF + Zod + shadcn).
- `components/shared/map/` — Leaflet map + draw control (OpenStreetMap tiles, no key).
- i18n: English + Amharic string tables (per the locked decisions).

**Milestone M0:** login works end to end, session cookies set, guarded shell renders with
the addismart menu filtered by the logged-in staff's permissions.

---

## 2. Features (each maps to backend routes; build in this order)

Route paths below are under `/api/v1`. The `@Permission` code gates the menu/actions.

### F1 — Authentication (`(guest)`)
Pages: `login` (email + password, then 2FA code field when backend returns `errors[0].code='2fa'`),
`forgot-password` (reuse template page; wire later if backend adds staff reset). Reuse the
template's `(guest)/login` layout.
Backend: `POST /admin/login`, `GET /admin/profile`, `PUT /admin/change-password`, `POST /admin/logout`.
Permission: none (login) / self (profile).

### F2 — Dashboard & Reports
Pages: `(auth)/dashboard` (KPI cards, sales chart, module split, top stores/drivers),
`reports` (date-range filters, CSV export).
Backend: `GET /admin/dashboard`, `/admin/reports/sales`, `/admin/reports/by-module`,
`/admin/reports/top-stores`, `/admin/reports/top-drivers`.
Permission: `dashboard.view`, `report.view`. Reuse Recharts patterns from the `ecommerce`/`sales` demos.

### F3 — Approvals queue
Pages: `approvals` (filterable list: vendors / drivers / items / ads / store-changes),
`approvals/[id]` (subject detail + **signed KYC document viewer** via BFF stream).
Actions: approve / reject-with-reason / request-info.
Backend: `GET /admin/approvals`, `GET /admin/approvals/:id`, `POST /admin/approvals/:id/approve`,
`/:id/reject`, `/:id/request-info`.
Permission: `vendor.approve`, `delivery_man.approve`, `item.approve`, `ad.approve`, `document.view`.
Note: documents are private — fetch through the BFF signed-link proxy, never a public URL.

### F4 — Orders (+ live board & map)
Pages: `orders` (table: filter by status/zone/module/store/date),
`orders/[id]` (full timeline from `OrderStatusHistory`, items, customer, driver, money),
`orders/live` (active orders grouped by step, delay highlights, live via socket),
`orders/map` (Leaflet: active orders + online drivers, live `driver:location`).
Actions: status override, **manual driver assign**, refund.
Backend: `GET /admin/orders`, `/admin/orders/live`, `/admin/orders/:id`,
`PUT /admin/orders/:id/status`, `/:id/assign-driver`, `POST /admin/orders/:id/refund`.
Realtime: subscribe `admin:orders` room; events `order:status`, `driver:location`,
`delivery:assigned`, `delivery:no_driver`.
Permission: `order.view`, `order.manage`, `order.assign_driver`, `order.refund`.

### F5 — Catalog: category tree, zones, attributes
Pages: `categories` (drag-and-drop tree, unlimited depth, move/disable, per-category
attributes — use `@dnd-kit`), `zones` (Leaflet + leaflet-draw polygon editor),
`attributes`, `brands`, `vehicle-classes`, `dm-vehicles`, `document-types`, `modules`.
Backend:
- Tree/zones: `GET /admin/categories/tree`, `POST /admin/categories`, `PUT /admin/categories/:id`,
  `/:id/move`, `DELETE /admin/categories/:id`, `PUT /admin/categories/:id/attributes`,
  `GET /admin/zones`, `POST /admin/zones`, `PUT /admin/zones/:id/coverage`.
- CRUD: `GET/POST /admin/modules`, `/admin/attributes` (+`DELETE :id`),
  `/admin/brands` (+`DELETE :id`), `/admin/vehicle-classes`, `/admin/dm-vehicles`,
  `/admin/document-types`.
Permission: `category.manage`, `zone.manage`, `attribute.manage`, `brand.manage`,
`module.manage`, `vehicle_class.manage`, `settings.manage`.

### F6 — Items / products / moderation
Pages: `products` (all items across stores; status + stock filters),
`products/[id]` (detail), `products/trash` (restore / **permanent delete** with confirm),
`moderation` (reported listings resolve, hide reviews).
Backend: item listing comes from catalog/moderation; force delete + reports:
`DELETE /admin/items/:id`, `GET /admin/reports`, `PUT /admin/reports/:id/resolve`,
`PUT /admin/reviews/:id/hide`.
Permission: `item.view`, `item.manage`, `item.force_delete`, `reported_listing.manage`.
Reuse the `pages/products` demo table + detail layout.

### F7 — Users (customers / vendors / stores / drivers)
Pages: `customers` (block/unblock, wallet adjust, loyalty adjust),
`vendors` (suspend/reinstate, set store commission), `delivery-men` (suspend/reinstate).
Backend: `GET /admin/customers`, `PUT /admin/customers/:id/status|wallet|loyalty`,
`GET /admin/vendors`, `PUT /admin/vendors/:id/suspend|reinstate`,
`PUT /admin/stores/:id/commission`,
`GET /admin/delivery-men`, `PUT /admin/delivery-men/:id/suspend|reinstate`.
Permission: `customer.view/manage`, `vendor.view/manage`, `store.manage`, `delivery_man.view/manage`.
Reuse the `pages/users` demo.

### F8 — Finance
Pages: `finance/commission` (rules CRUD: global/module/category/store + delivery/taxi),
`finance/withdrawals` (approve/reject/mark-paid), `finance/cash-collection`
(record COD collected from a driver), `finance/transactions` (order commission ledger).
Backend: `GET/POST /admin/commission-rules` (+`DELETE :id`),
`GET /admin/withdrawals`, `PUT /admin/withdrawals/:id/decide`,
`POST /admin/delivery-men/:id/collect-cash`, `GET /admin/order-transactions`.
Permission: `commission.manage`, `finance.view`, `withdraw.manage`, `cash.collect`.

### F9 — Marketing
Pages: `banners`, `coupons`, `campaigns` (+ approve store joins), `flash-sales`,
`wallet-bonuses`, `ad-placements`, `notifications` (push broadcast composer).
Backend: `GET/POST/DELETE /admin/banners`, `/admin/coupons`, `/admin/flash-sales`;
`GET/POST /admin/campaigns`, `PUT /admin/campaigns/:id/stores/:storeId`;
`GET/POST /admin/wallet-bonuses`; `POST /admin/ad-placements`;
`POST /admin/notifications/send`.
Permission: `marketing.manage`, `ad.placement_manage`.

### F10 — Staff & roles
Pages: `staff` (admin accounts CRUD), `roles` (role CRUD with permission checkboxes from
the catalogue; system roles protected), own `profile` (+ 2FA setup).
Backend: `GET /admin/permissions`, `GET/POST /admin/roles` (+`PUT/DELETE :id`),
`GET/POST /admin/staff` (+`PUT/DELETE :id`).
Permission: `staff.manage`, `role.manage`.

### F11 — Settings
Pages: `settings/business`, `settings/app-config` (public config), `settings/pages`
(HTML pages en/am via tiptap), `settings/order-reasons`, `settings/app-versions`
(force-update per app).
Backend: `GET/PUT /admin/settings/business`, `/admin/settings/app-config`,
`/admin/settings/pages`; `GET/POST/DELETE /admin/settings/order-reasons`;
`GET /admin/settings/app-versions`, `PUT /admin/settings/app-versions/:id`.
Permission: `settings.manage`.

### F12 — Support
Pages: `support` (ticket list + filters), `support/[id]` (thread, reply, change status).
Backend: `GET /admin/tickets`, `GET /admin/tickets/:id`, `POST /admin/tickets/:id/reply`,
`PUT /admin/tickets/:id/status`.
Permission: `support.manage`.

---

## 3. Sidebar menu (replaces template `navItems`)

Groups, each item permission-gated:
- **Overview**: Dashboard, Reports
- **Operations**: Approvals, Orders, Live Board, Order Map, Support
- **Catalog**: Categories, Attributes, Brands, Modules, Zones, Vehicle Classes, Document Types
- **Products**: Products, Trash, Moderation
- **Users**: Customers, Vendors, Drivers
- **Finance**: Commission, Withdrawals, Cash Collection, Transactions
- **Marketing**: Banners, Coupons, Campaigns, Flash Sales, Wallet Bonuses, Ad Placements, Push
- **Administration**: Staff, Roles, Settings, Profile

---

## 4. Conventions (follow the template + backend rules)

- Keep snake_case on the wire; map to camelCase in a thin adapter if needed, consistently.
- Surface backend errors via the envelope (`errors[].message`) using `sonner` toasts.
- Server state = TanStack Query (keys per endpoint, invalidate on mutation). UI-only state =
  zustand/local. No tokens in client state.
- Forms = React Hook Form + Zod; tables = the shared TanStack data-table; money in ETB.
- Reuse existing shadcn `ui/` components; do not re-fork them.
- No test files (project rule). Type-check only; the user runs `npm install`/`dev`/`build`.

---

## 5. Build order & milestones

| # | Milestone | Content |
|---|---|---|
| M0 | Foundation | **Done** — BFF proxy + httpOnly session, login (+2FA step), middleware guard, Query/Session providers, permission-gated sidebar & search, dashboard overview wired to `/admin/dashboard` |
| M1 | See the business | **Done** — shared DataTable + badges + confirm-dialog; Orders list/detail (timeline, money, parties, override/assign/refund with `<Can>` gates); Reports (range presets, area chart, by-module, top stores/drivers) |
| M2 | Onboarding & ops | **Done** — Approvals queue + detail with signed-KYC viewer (approve / reject-with-reason / request-info); Live Board (step columns, delay flags); Order Map (Leaflet/OSM, order pins + driver markers). Live data via BFF REST polling (`/admin/orders/live`, 15s) — browser socket deferred because the gateway handshake needs the raw JWT, which the BFF pattern keeps server-side |
| M3 | Catalog | **Done** — Categories (recursive tree, create/edit/move/delete, per-category attribute assignment — needed a new backend `GET /admin/categories/:id/attributes`, added and backend still compiles clean); Zones (Leaflet click-to-draw polygon editor, create + redraw coverage, shipping charges); Modules (capability flags); Attributes (types, options, filter/variant flags); Brands; Vehicle Classes + driver vehicle types; Document Types |
| M4 | Products & users | **Done** — Products (status summary, approval/stock filters, search; needed new backend routes `GET /admin/items`, `GET /admin/items/status-summary`, `POST /admin/items/:id/restore` — added, backend compiles clean); Trash (restore / permanent delete, permission-gated); Moderation (reported listings, dismiss/hide-item/action-taken resolution); Customers (block/unblock, wallet + loyalty adjustments with audited reason); Vendors (status filter, suspend/reinstate, store commission override); Drivers (online state, cash-in-hand, suspend/reinstate) |
| M5 | Money | **Done** — Commission (scope-aware rule editor: global/module/category/store with target pickers; global rule protected from deletion); Withdrawals (status filter, review dialog: approve / reject / mark-paid with transaction ref); Cash Collection (driver list with cash-in-hand, collect dialog with amount/method/reference, over-limit guard); Transactions (per-order money split, store/driver ID filters) |
| M6 | Growth | **Done** — Banners (image preview, module/zone targeting, live toggle); Coupons (code/discount/coupon types, window, limits, module targeting); Campaigns (cards with store-join approve/reject — backend enriched `listCampaigns` with joins and added `GET /admin/ad-placements`); Flash Sales (item discount windows, admin-created auto-approved); Wallet Bonuses; Ad Placements (slots, price/day, active ad counts); Push broadcast composer (zone-scoped, targeted count). Support: ticket list + detail thread (internal notes, status changes) |
| M7 | Admin of admins | **Done** — Staff & Roles (two-tab page: staff CRUD with role assignment, role editor with checkbox permission catalogue from `GET /admin/permissions` — system roles protected); Settings (four-tab: business key-value editor, HTML pages with Amharic locale, order reasons, app versions force-update); Profile (identity card with permissions, change password, 2FA setup/enable/disable — backend added `POST /admin/2fa/setup|enable|disable` using the existing TOTP util); `lib/utils.ts` retitled to addismart; `next.config.ts` stripped of demo `assetPrefix` |

Each milestone ends with a short report and a clean `tsc`/`next lint` pass before the next.

---

## 6. Open questions

1. **Keep or strip the demo dashboards** (crypto, hotel, academy, hospital, AI apps,
   kanban/mail/pos)? Plan assumes strip before ship, keep a few as patterns during build.
2. **Maps**: OpenStreetMap/Leaflet (no key, assumed) vs Google (needs key)?
3. **Amharic now or after English is stable**? Plan carries both string tables from M0 but
   fills Amharic last.
4. Any admin-side **report CSV** fields beyond what `/admin/reports/*` returns today?
