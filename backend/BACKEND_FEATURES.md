# addismart Backend — Feature & API Reference

A complete, service-by-service description of the backend built across Phases 1–6.
Status: **complete and compiling (0 TypeScript errors)** — 50 controllers, 67 services,
~230 HTTP endpoints plus two Socket.IO gateways.

- Stack: NestJS 11 · PostgreSQL 16 + PostGIS · Prisma · Redis · BullMQ · Socket.IO · JWT.
- Global prefix: **`/api/v1`** (the six static HTML pages are served at the root path).
- Wire format: snake_case keys; errors use the Laravel envelope
  `{ message, errors: [{ code, message }] }`.
- Actors: `customer`, `vendor`, `vendor_employee`, `delivery_man`, `admin`.

Run order (on a machine with npm): `npm install` → `npx prisma generate` →
`npx prisma migrate deploy` → `npx prisma db seed` → `npm run start:dev`.
Swagger UI: `/api/v1/docs`.

---

## Table of contents

1. [Cross-cutting foundations](#1-cross-cutting-foundations)
2. [Core services](#2-core-services)
3. [Auth & actors](#3-auth--actors)
4. [Customer features](#4-customer-features)
5. [Catalog & discovery](#5-catalog--discovery)
6. [Cart, checkout, orders, money](#6-cart-checkout-orders-money)
7. [Dispatch & tracking](#7-dispatch--tracking)
8. [Vendor API](#8-vendor-api)
9. [Delivery-man (driver) API](#9-delivery-man-driver-api)
10. [Admin API](#10-admin-api)
11. [Realtime gateways](#11-realtime-gateways)
12. [Bug fixes delivered](#12-bug-fixes-delivered)

---

## 1. Cross-cutting foundations

### `common/auth` — multi-actor authentication & permissions
- **`actor.types.ts`** — the JWT payload and `AuthUser` shape shared everywhere. The token
  carries `{ sub, type, phone?, storeId?, vendorId?, roleId?, sa? }`.
- **`jwt.strategy.ts`** — validates the bearer access token and turns the payload into an
  `AuthUser`. Re-exports `AuthUser`/`JwtPayload` so existing imports keep working.
- **`actor.decorator.ts`** — `@Actor(...types)` restricts a route to actor types;
  `@Permission(...codes)` requires permission codes.
- **`actor.guard.ts`** — global guard. Honours `@Public()`/`@OptionalAuth()`, authenticates
  the token, and enforces the allowed actor types. **Routes with no `@Actor` default to
  `customer` only**, so every legacy customer route is unchanged and non-customer tokens
  are rejected there.
- **`permission.guard.ts`** — loads the admin/vendor-employee role's permissions **per
  request** (so revocation is instant) and checks the required codes. Super admins and
  vendor owners bypass.
- **`permissions.ts`** — the permission catalogue (`ADMIN_PERMISSIONS`,
  `VENDOR_PERMISSIONS`) and the `*` wildcard.
- **`auth.decorators.ts`** — `@Public`, `@OptionalAuth`, `@CurrentUser`.

### `common` — other cross-cutting pieces
- **`filters/http-exception.filter.ts`** — produces the Laravel error envelope the client
  parses (e.g. social-login 403 with `errors[0].code === 'email'`).
- **`middleware/method-override.middleware.ts`** — turns a `POST` carrying
  `_method: put|patch|delete` into that verb (the Flutter client's convention).
- **`context/zone-context.ts`** — parses the client's custom headers (`zoneId`, `moduleId`,
  `latitude`, `longitude`, `X-localization`) into a request-scoped `@ZoneCtx()`.
- **`ws/redis-io.adapter.ts`** — the Redis Socket.IO adapter so realtime scales across
  instances.

---

## 2. Core services

### `core/prisma`, `core/redis`, `core/config`
Prisma client, a resilient Redis wrapper (degrades to no-op when Redis is down), and typed
configuration (`configuration.ts`) covering server, DB, Redis, JWT, OTP, storage, SMS,
push, email, maps, throttling.

### `core/storage` — file storage
- Public files (logos, item images, banners, proof photos) under `uploads/` (served at
  `/uploads`). Private KYC files under `storage/private`, never public.
- `StorageService.save/delete/publicUrl`, MIME + size validation, path-traversal guard.
- Private files are read only through a short-lived HMAC-**signed** link streamed by
  `StorageController` → `GET /api/v1/files/private?key=&expires=&sig=`.

### `core/queue` — BullMQ
- `QueueService.enqueue/registerWorker` over named queues (`sms`, `push`, `email`,
  `dispatch`, `scheduler`). Degrades gracefully if Redis is down.

### `core/settings` — admin platform settings
- `SettingsService` reads/writes `business_settings` (dispatch radius, driver cash limit,
  OTP toggle, referral reward, tax, delay thresholds…) with short Redis caching and
  cache-invalidation on write.

### `modules/messaging` — SMS / push / email
- `MessagingService.sendSms/sendPush/sendEmail` enqueue jobs; `MessagingWorker` processes
  them and logs to `sms_logs` / `push_notification_logs`.
- Providers: **AfroMessage** SMS (`afromessage.provider.ts`), **FCM HTTP v1** push
  (`fcm.provider.ts`, built with crypto + fetch, no SDK), SMTP/log email. Each falls back
  to a log driver when unconfigured, so dev needs no credentials.

---

## 3. Auth & actors

### `modules/auth` — customer auth (reference implementation)
Service: `auth.service.ts`, with `services/token.service.ts` and `services/otp.service.ts`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/sign-up` | register a customer → `{ token }` |
| POST | `/auth/login` | phone + password (+ optional `guest_id` merge) → `{ token, is_phone_verified }` |
| POST | `/auth/guest/request` | issue a guest id |
| POST | `/auth/social-login` / `/auth/social-register` | Google/Facebook/Apple |
| POST | `/auth/forgot-password` · `/auth/verify-token` · PUT `/auth/reset-password` | OTP password reset |
| POST | `/auth/verify-phone` · `/auth/check-email` · `/auth/verify-email` | verification |
| POST | `/auth/refresh` · `/auth/logout` | rotate / revoke refresh tokens |
| PUT | `/customer/cm-firebase-token` | store/clear FCM token (`@` clears) |
| GET | `/customer/update-zone` | refresh the customer's active zone |

- **TokenService** — issues the bearer access token + a rotating refresh token for **any**
  actor (`issueFor`). Refresh lookup is O(1) via an indexed SHA-256 `lookup_hash`, then
  argon2 verify; `rotateToken` rebuilds claims so role/store changes take effect.
- **OtpService** — hashed OTP in Redis with TTL; **delivers** the code via AfroMessage SMS
  (phone) or email, and logs it in dev.

---

## 4. Customer features

### `modules/profile` — `GET /customer/info`, `POST /customer/update-profile`, `DELETE /customer/remove-account`.
### `modules/address` — address CRUD + `ZoneService` PostGIS point-in-polygon (`ST_Contains`) to resolve a coordinate's zone ids.
- `GET/POST /customer/address/...`, `PUT /customer/address/update/:id`, `DELETE /customer/address/delete`.
### `modules/location` — map proxy endpoints (`config/geocode-api`, `get-zone-id`, `place-api-autocomplete`, `place-api-details`); returns Google-shaped envelopes, ready for a real key.
### `modules/splash` — `GET /config` (merged app config, Redis-cached), `GET /module`, `GET /flutter-landing-page`, `POST /newsletter/subscribe`.
### `modules/notification` — `GET /customer/notifications` (customer + zone/module broadcasts).
### `modules/favourite` — wishlist: `GET /customer/wish-list`, `POST /customer/wish-list/add`, `DELETE /customer/wish-list/remove`.
### `modules/loyalty` — `GET /customer/loyalty-point/transactions`, `POST /customer/loyalty-point/point-transfer` (points → wallet).
### `modules/wallet` — `GET /customer/wallet/transactions` (own `WalletTransaction` ledger, **fixes B4**), `GET /customer/wallet/bonuses`, `POST /customer/wallet/add-fund` (gateway redirect, final payment phase).
### `modules/review` — `GET /stores/reviews`, `POST /items/reviews/submit`, `POST /delivery-man/reviews/submit`; recomputes item/store ratings.
### `modules/chat` — `GET /customer/message/list|search-list|details`, `POST /customer/message/send` (multipart). Resolves the counterparty profile (vendor/driver/admin) — **fixes B10**.
### `modules/html` — static pages at root (`/about-us`, `/privacy-policy`, `/terms-and-conditions`, `/cancelation`, `/refund`, `/shipping-policy`).
### `modules/returns` — product returns within the category/module policy window: `GET /customer/returns`, `POST /customer/returns` (images), `PUT /customer/returns/:id/cancel`.

---

## 5. Catalog & discovery

### `modules/store` — `store.service.ts` + `store.serializer.ts`
`GET /stores/get-stores/:filter`, `/stores/popular|latest|recommended`,
`/stores/details/:idOrSlug`, `/customer/visit-again`, `/items/latest` (store items),
`/banners/:storeId`.

### `modules/item` — `item.service.ts` + `item.serializer.ts`
`GET /items/popular|most-reviewed|recommended|discounted|basic|set-menu|suggested`,
`/items/details/:id`, `/common-condition`, `/common-condition/items/:id`,
`/categories/featured/items`. The serializer now also carries the generic-catalog fields
(attributes, brand, variants, condition, warranty, dimensions) **additively**, so clothes/
electronics/furniture work and the existing app is unchanged.

### `modules/category` — `GET /categories`, `/categories/childes/:parentId`,
`/categories/items/:categoryId`, `/categories/stores/:categoryId`,
`POST /customer/update-interest`.

### `modules/banner` — `GET /banners`, `/banners/taxi`, `/other-banners` (merges active
sponsored vendor banners).

### `modules/flash-sale` — `GET /flash-sales`, `/flash-sales/items`.

### `modules/campaign` — `GET /campaigns/basic`, `/campaigns/basic-campaign-details`,
`/campaigns/item` (**new — fills endpoints the app already called**).

### `modules/search` — `GET /items/search` (name + **attribute/brand/price/condition
filters and sort**), `GET /stores/search`, `GET /customer/suggested-items`.

### `modules/zone` — `GET /zone/list` (zones + GeoJSON coverage for the registration forms).

### `modules/parcel` — `GET /parcel-category`, `/customer/order/parcel-instructions`,
`/other-banners/why-choose`, `/other-banners/video-content`.

### `modules/taxi` — `GET /vehicles/list|top-rated/list|brand/list`, `/trip/list`,
`/config/direction-api`, `POST /trip/place`.

---

## 6. Cart, checkout, orders, money

### `modules/cart` — `GET /customer/cart/list`, `POST /customer/cart/add`,
`PUT /customer/cart/update[/:cartId]`, `DELETE /customer/cart/remove-item/:cartId`,
`DELETE /customer/cart/remove`. Works for a customer (bearer) or a guest (`guest_id`).

### `modules/checkout` — `checkout.service.ts` + `pricing.service.ts`
- `GET /config/distance-api` (haversine, Google-shaped), `/vehicle/extra_charge`
  (admin-configured band — **fixes B11**), `/most-tips` (from real orders), 
  `/offline_payment_method_list`.
- `POST /customer/order/place`, `POST /customer/order/prescription/place`.
- **PricingService recomputes every total server-side** from DB item/variant prices, store
  discount, coupon rules and zone/distance delivery charge — client amounts are ignored
  (**fixes B2**).
- Placing an order (one transaction) **decrements stock, records coupon usage, debits the
  wallet for wallet payments, generates the delivery OTP, stamps zone/module, snapshots the
  commission, writes the first timeline entry, and clears the cart** (**fixes B3**). For
  delivery orders it then kicks off the driver search.

### `modules/order` — `order.service.ts` + `order.serializer.ts` + `order-state.service.ts`
- Reads: `GET /customer/order/running-orders|list|details|track|timeline`,
  `/cancellation-reasons`, `/refund-reasons`.
- Mutations (client `_method` override): `PUT /customer/order/cancel`,
  `PUT /customer/order/payment-method` (switch to COD), `POST /customer/order/refund-request`.
- **order.serializer** emits the full `OrderModel` (all money keys present + embedded store/
  driver + `details_count`), **fixing the order-screen crash (B1)**.
- **OrderStateService** is the single state machine every actor uses. It validates
  transitions, stamps timestamps, appends the shared `OrderStatusHistory` timeline, and on
  `delivered` writes the `OrderTransaction` money split, credits the vendor & driver
  wallets, records COD cash-in-hand, credits loyalty points, and runs the referral reward
  (**fixes B7**). Idempotent — it never pays twice.

### `modules/commission` — `CommissionService`
Resolves the admin commission with precedence **store → category → module → global**, and
provides money helpers. The resolved rates are snapshotted onto each order at placement.

### `modules/payment` — offline payment info save/update
`PUT /customer/order/offline-payment`, `PUT /customer/order/offline-payment-update`.

---

## 7. Dispatch & tracking

### `modules/dispatch`
- **`driver-search.service.ts`** — PostGIS nearest eligible drivers (`ST_DWithin` on a
  geography column with a GiST index): approved + online + available, in-zone, vehicle
  class big enough for the cart weight, under the active-order and cash-in-hand limits.
- **`dispatch.service.ts`** — the customer-requested flow:
  - `GET /customer/delivery/availability` — is a driver reachable near the store?
  - start/retry the search (`POST /customer/order/request-driver`, also auto-started at
    placement),
  - **search rounds** widen the radius each time, offer the order to the nearest batch,
    the first to accept wins (atomic claim), and if all rounds fail the order becomes
    **`no_driver`** and the customer is notified (**the "no driver available" path**).
- **`dispatch.processor.ts`** — BullMQ worker that runs the next round on timeout.
- **`tracking.gateway.ts`** — the `/tracking` Socket.IO gateway (see §11).

---

## 8. Vendor API

Module `modules/vendor`. All routes `@Actor('vendor')` (owner or employee); employees are
checked against vendor permission codes, the owner bypasses. The acting store/vendor come
from the token.

### Auth & onboarding — `vendor-auth.service.ts`
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/vendor/register` | client's `storeRegisterUri`; multipart logo/cover + optional licence/TIN/ID docs; creates a **pending** vendor + inactive store + approval request |
| POST | `/auth/vendor/login` · `/auth/vendor/employee/login` | blocks pending/rejected/suspended |
| GET | `/vendor/approval-status` | status + document checklist |

### Store / profile / dashboard — `vendor-store.service.ts`
`GET /vendor/profile`, `/vendor/store`, `/vendor/schedule`, `/vendor/dashboard`
(today/week/month counts + earnings); `PUT /vendor/update-fcm-token`,
`/vendor/update-business-setup`, `/vendor/toggle-store-open`; `POST /vendor/schedule`,
`DELETE /vendor/schedule/:id`; `POST /vendor/upload-images`.

### Items — `vendor-item.service.ts`
`GET /vendor/items`, `/vendor/items/:id`, `/vendor/items/trash`,
`/vendor/items/status-summary`; `POST /vendor/items`; `PUT /vendor/items/:id`,
`/vendor/items/:id/stock`, `/vendor/items/:id/status`, `/vendor/items/:id/restore`;
`DELETE /vendor/items/:id` (**soft delete to trash — permanent delete is admin-only**).
Supports attributes + variants; moderated modules send new/changed items to admin approval.

### Orders — `vendor-order.service.ts`
`GET /vendor/orders/current|completed|board|:id`; `PUT /vendor/orders/update-status`
(confirm/processing/handover/cancel through the shared state machine, with the progress
board).

### Wallet — `vendor-wallet.service.ts`
`GET /vendor/wallet`, `/vendor/wallet/transactions`, `/vendor/withdraw-methods`,
`/vendor/payout-accounts`, `/vendor/withdraw-requests`; `POST /vendor/payout-accounts`,
`/vendor/withdraw-requests`.

### Marketing — `vendor-marketing.service.ts`
Coupons (`GET/POST /vendor/coupons`, `DELETE /vendor/coupons/:id`), discount window
(`PUT/DELETE /vendor/discount`), campaigns (`GET /vendor/campaigns`,
`POST /vendor/campaigns/:id/join`, `DELETE /vendor/campaigns/:id/leave`), reviews
(`GET /vendor/reviews`, `POST /vendor/reviews/:id/reply`).

### Staff & roles — `vendor-staff.service.ts`
`GET/POST/PUT/DELETE /vendor/roles[...]`, `GET /vendor/roles/permissions`,
`GET/POST/PUT/DELETE /vendor/employees[...]`.

### Paid ads — `vendor-ads.service.ts`
`GET /vendor/ad-placements`, `/vendor/ads`, `/vendor/ads/quote`; `POST /vendor/ads`
(banner image), `/vendor/ads/:id/pay` (from wallet), `/vendor/ads/:id/offline-proof`;
`DELETE /vendor/ads/:id` (cancel + refund before it runs). Ads go live after admin review.

---

## 9. Delivery-man (driver) API

Module `modules/delivery-man`. Routes `@Actor('delivery_man')`.

### Auth & onboarding — `dm-auth.service.ts`
`POST /auth/delivery-man/store` (client's `dmRegisterUri`; multipart photo + ID + licence/
registration/insurance docs; **pending** until admin approval), `POST /auth/delivery-man/login`,
`GET /delivery-man/approval-status`.

### Public (customer-facing) — `dm-public.controller.ts`
`GET /get-vehicles` (registration dropdown), `GET /delivery-man/last-location?order_id=`
(customer tracker).

### Profile / status / location — `dm-profile.service.ts`
`GET /delivery-man/profile`; `PUT /delivery-man/update-active-status` (online/offline),
`/delivery-man/update-fcm-token`; `POST /delivery-man/record-location-data` (updates the
point + emits to the order's tracking room).

### Orders — `dm-order.service.ts`
`GET /delivery-man/latest-orders` (offers), `/current-orders`, `/all-orders`,
`/order-details/:id`; `PUT /delivery-man/accept-order` / `/decline-order` (via dispatch);
`PUT /delivery-man/update-order-status` (pickup / deliver — delivery needs the customer OTP
when enabled); `POST /delivery-man/order/:id/proof` (deliver with a proof photo). Delivery
settles earnings + COD cash-in-hand through the shared state machine.

### Wallet — `dm-wallet.service.ts`
`GET /delivery-man/wallet`, `/earnings`, `/wallet/transactions`, `/withdraw-requests`;
`POST /delivery-man/payout-accounts`, `/withdraw-requests`.

---

## 10. Admin API

Module `modules/admin`. All routes `@Actor('admin')` + a `@Permission(...)`; super admins
bypass. Every consequential action is written to `admin_audit_logs` via `AdminAuditService`.

### Auth — `admin-auth.service.ts` (+ `totp.util.ts`)
`POST /admin/login` (password + optional TOTP 2FA), `GET /admin/profile`,
`PUT /admin/change-password`, `POST /admin/logout`.

### Approvals — `admin-approval.service.ts`
One queue for vendors, store changes, drivers, items and ads:
`GET /admin/approvals`, `/admin/approvals/:id` (with **signed KYC document links**),
`POST /admin/approvals/:id/approve|reject|request-info`. Approval activates the subject
(store live, driver online-able, item published, banner scheduled); rejection refunds a
paid ad; the applicant is notified by SMS + push.

### Catalog tree & zones — `admin-catalog.service.ts`
Categories (**unlimited depth, admin-only**): `GET /admin/categories/tree`,
`POST /admin/categories`, `PUT /admin/categories/:id`, `/admin/categories/:id/move`,
`/admin/categories/:id/attributes`, `DELETE /admin/categories/:id` (disabled if in use).
Zones (PostGIS polygons): `GET /admin/zones`, `POST /admin/zones`,
`PUT /admin/zones/:id/coverage`.

### Catalog CRUD — `admin-catalog-crud.service.ts`
Modules, attribute definitions, brands, vehicle classes, driver vehicle types, document
types: `GET/POST /admin/modules|attributes|brands|vehicle-classes|dm-vehicles|document-types`
(+ `DELETE` for attributes/brands).

### Orders — `admin-order.service.ts`
`GET /admin/orders` (filter), `/admin/orders/live` (board/map), `/admin/orders/:id`
(details + transaction + timeline); `PUT /admin/orders/:id/status` (override),
`/admin/orders/:id/assign-driver` (**manual driver assignment fallback**),
`POST /admin/orders/:id/refund` (refunds to the customer wallet).

### Users — `admin-user.service.ts`
Customers: `GET /admin/customers`, `PUT /admin/customers/:id/status|wallet|loyalty`.
Vendors: `GET /admin/vendors`, `PUT /admin/vendors/:id/suspend|reinstate`,
`PUT /admin/stores/:id/commission`. Drivers: `GET /admin/delivery-men`,
`PUT /admin/delivery-men/:id/suspend|reinstate`.

### Finance — `admin-finance.service.ts`
Commission rules: `GET/POST /admin/commission-rules`, `DELETE /admin/commission-rules/:id`.
Withdrawals: `GET /admin/withdrawals`, `PUT /admin/withdrawals/:id/decide` (approve/reject/
paid). Cash: `POST /admin/delivery-men/:id/collect-cash`. Transactions:
`GET /admin/order-transactions`.

### Marketing — `admin-marketing.service.ts`
Banners, coupons, campaigns (+ store-join approval), flash sales, wallet bonuses, ad
placements, and `POST /admin/notifications/send` (push broadcast to customers, stored in
their feed).

### Settings — `admin-settings.service.ts`
`GET/PUT /admin/settings/business`, `/admin/settings/app-config`, `/admin/settings/pages`,
`/admin/settings/order-reasons`, `/admin/settings/app-versions`.

### Staff & roles — `admin-staff.service.ts`
`GET /admin/permissions`, `GET/POST/PUT/DELETE /admin/roles[...]`,
`GET/POST/PUT/DELETE /admin/staff[...]` (system roles & super admins protected).

### Moderation & support — `admin-moderation.service.ts`
Reported listings (`GET /admin/reports`, `PUT /admin/reports/:id/resolve`), review hide
(`PUT /admin/reviews/:id/hide`), **permanent item delete** (`DELETE /admin/items/:id`,
`item.force_delete`), support tickets (`GET /admin/tickets[...]`,
`POST /admin/tickets/:id/reply`, `PUT /admin/tickets/:id/status`).

### Dashboard & reports — `admin-report.service.ts`
`GET /admin/dashboard` (KPIs: orders, revenue, commission, actor counts, pending work,
delayed orders); `GET /admin/reports/sales` (daily series), `/reports/by-module`,
`/reports/top-stores`, `/reports/top-drivers`.

---

## 11. Realtime gateways

- **`/chat` (ChatGateway)** — each actor joins `<party>:<id>`; `message:new` is pushed to
  both sides of a conversation. Configured CORS + token-type check (**fixes B12**).
- **`/tracking` (TrackingGateway)** — rooms `order:<id>`, `store:<id>`, `admin:orders`,
  `driver:<id>`. Events: `delivery:offer`, `delivery:assigned`, `delivery:no_driver`,
  `order:status`, `driver:location`. Powers the shared live order progress for customer,
  vendor and admin, and driver offers/location.

---

## 12. Bug fixes delivered

| # | Fix |
|---|---|
| B1 | Full `OrderModel` wire — order list/tracking no longer crash on missing money keys |
| B2 | Server-side pricing; client-sent amounts ignored |
| B3 | Checkout decrements stock, records coupon use, debits wallet, generates OTP, stamps zone/module, writes timeline |
| B4 | Customer wallet has its own ledger, separate from loyalty |
| B6 | OTP actually delivered (AfroMessage SMS / email); messaging queue + logs |
| B7 | Referral reward credited on the referee's first delivered order |
| B8 | Refresh-token O(1) lookup (indexed SHA-256) + configured TTL |
| B9 | `zones.coverage` PostGIS column + GiST index in a migration |
| B10 | Chat counterparty profiles resolved |
| B11 | `extra_charge` / `most-tips` from real data |
| B12 | Socket gateways: configured CORS + token-type check |
| B13 | Actor-aware guard — non-customer tokens can't reach customer routes |
| B14 | Generic multi-category catalog (attributes/variants/brand/condition) |
| B15 | Storage service with MIME/size checks + private documents |

---

_Last updated at the end of backend Phase 6. See `IMPLEMENTATION_PLAN.md` for the phase
history and `README.md` for setup._
