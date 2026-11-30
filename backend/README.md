# addismart Backend (NestJS)

Professional backend for the addismart Flutter client, built **feature by feature** and
**driven by the mobile app's data layer** — every endpoint reproduces the URL, method,
request keys, and response shape the client already sends/expects, with production-grade
additions (hashing, rotating refresh tokens, OTP, rate limiting, audit, PostGIS, Redis).

Governance: see `BACKEND_RULES.md` (authoritative spec) and the
`.agents/skills/addismart-nestjs-backend` skill.

## Stack
- **NestJS 11** (TypeScript)
- **PostgreSQL 16 + PostGIS** via **Prisma**
- **Redis** (OTP store, refresh-token revocation, throttling, caching)
- **BullMQ** (async jobs — OTP/push/webhooks, wired per feature)
- **JWT** access token (the client's bearer `token`) + rotating refresh token
- `class-validator` / `class-transformer`, `@nestjs/swagger`, `helmet`, `@nestjs/throttler`

## Prerequisites
- Node 20+ (tested on 24)
- PostgreSQL 16 with the `postgis` extension available
- Redis 6+

## Setup
```bash
cp .env.example .env            # then edit secrets / DB / Redis
npm install
npm run prisma:generate
npm run prisma:migrate          # creates tables; enables postgis (zones.coverage, triggers)
npm run prisma:seed             # roles, modules, document types, vehicle classes, settings
npm run start:dev
```
Server: `http://localhost:3000/api/v1` · Swagger: `http://localhost:3000/api/v1/docs`

## Conventions that match the client
- Wire JSON is **snake_case** (`f_name`, `ref_code`, `guest_id`, `is_phone_verified`,
  `cm_firebase_token`, `reset_token`, `confirm_password`).
- Some updates arrive as `POST` with a `_method: "put"` body field; a middleware
  rewrites the verb (`MethodOverrideMiddleware`).
- Custom headers are parsed into a request context (`ZoneContextMiddleware` + `@ZoneCtx`):
  `Authorization`, `zoneId` (JSON array), `moduleId`, `latitude`, `longitude`,
  `X-localization`.
- Errors use the Laravel envelope: `{ "message": "...", "errors": [{ "code": "...",
  "message": "..." }] }`. Social-login "needs registration" = **HTTP 403** with
  `errors[0].code === 'email'`.

## Auth module endpoints (feature #1 — done)
All under `/api/v1`.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/auth/sign-up` | `f_name,l_name,phone,email,password,ref_code` | `{ token, refresh_token }` |
| POST | `/auth/login` | `phone,password,guest_id?` | `{ token, refresh_token, is_phone_verified }` |
| POST | `/auth/guest/request` | `fcm_token?` | `{ guest_id }` |
| POST | `/auth/social-login` | `email,token,unique_id,medium,phone` | `{ token, ... }` / 403 `code=email` |
| POST | `/auth/social-register` | same | `{ token, ... }` |
| POST | `/auth/forgot-password` | `phone` | `{ message }` |
| POST | `/auth/verify-token` | `phone,reset_token` | `{ message: <resetToken> }` |
| POST→PUT | `/auth/reset-password` | `_method:put,reset_token,phone,password,confirm_password` | `{ message }` |
| POST | `/auth/verify-phone` | `phone,otp` | `{ message }` |
| POST | `/auth/check-email` | `email` | `{ message }` |
| POST | `/auth/verify-email` | `email,otp` | `{ message }` |
| POST | `/auth/refresh` | `refresh_token` | `{ token, refresh_token }` |
| POST | `/auth/logout` | — (bearer) | `{ message }` |
| POST→PUT | `/customer/cm-firebase-token` | `_method:put,cm_firebase_token` | `{}` |
| GET | `/customer/update-zone` | — (bearer + headers) | `{}` |

Set `CUSTOMER_VERIFICATION=true` in `.env` to require phone verification before a session
is considered usable (the client gates on `is_phone_verified`). OTP codes are logged in
non-production so you can test without an SMS provider.

## Address module endpoints (feature #2 — done)
All under `/api/v1`, bearer-authenticated. Wire keys mirror the Flutter `AddressModel`
(`address_type`, `contact_person_name/number/email`, `additional_address`, `road`,
`house`, `floor`, `zone_id`, `zone_ids`, `area_ids`).

| Method | Path | Body / Query | Returns |
|---|---|---|---|
| GET | `/customer/address/list` | — | `{ addresses: [...] }` |
| POST | `/customer/address/add` | address fields | `{ zone_ids: number[] }` |
| PUT | `/customer/address/update/:id` | address fields | `{ message }` |
| POST→DELETE | `/customer/address/delete?address_id=:id` | `_method:delete` | `{ message }` |

Zone resolution uses **PostGIS** (`ST_Contains` point-in-polygon against the `zones`
table). The `coverage` geometry column and its GiST index are created by the migrations. An empty zone
match returns `Out of coverage!` (HTTP 422) — the exact string the client maps to
`service_not_available_in_this_area`.

## Banner module endpoints (feature #3 — done)
Public reads, filtered by the request's `moduleId`/`zoneId` headers and cached in Redis
(5-min TTL). Shapes mirror the Flutter banner models.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/banners` | `featured=1?` | `{ campaigns: [], banners: [...] }` |
| GET | `/banners/taxi` | — | `{ campaigns: [], banners: [...] }` |
| GET | `/other-banners` | — | `{ promotional_banner_url, basic_section_nearby, bottom_section_banner, banners: [...] }` |

Note: the `/banners` payload embeds `store` and `item` objects keyed by banner `type`.
Those are returned as `null` until the **store** and **item** modules exist (the client's
`Banner.fromJson` treats both as nullable); the banner rows carry `store_id`/`item_id`
linkage so they resolve automatically once those modules land. `/other-banners` returns a
**superset** body so both the client's `PromotionalBanner` and `ParcelOtherBanner` parsers
bind from the same endpoint.

## Cart module endpoints (feature #4 — done)
Works for both a logged-in customer (bearer token) and a guest (`?guest_id=`). The owner
is the token's customer id when present, else the `guest_id` query param. Wire keys mirror
the Flutter `OnlineCartModel` (response) and `OnlineCart` (request).

| Method | Path | Body / Query | Returns |
|---|---|---|---|
| GET | `/customer/cart/list` | `guest_id?` | `OnlineCartModel[]` |
| POST | `/customer/cart/add` | cart line + `guest_id?` | `OnlineCartModel[]` |
| PUT | `/customer/cart/update` | cart line (with `cart_id`) + `guest_id?` | `OnlineCartModel[]` |
| PUT | `/customer/cart/update/:cartId` | `{ price, quantity }` + `guest_id?` | `{ message }` |
| DELETE | `/customer/cart/remove-item/:cartId` | `guest_id?` | `{ message }` |
| DELETE | `/customer/cart/remove` | `guest_id?` | `{ message }` |

Request wire keys: `cart_id`, `item_id`, `item_campaign_id`, `price`, `variant`,
`variation[]`, `quantity`, `add_on_ids[]`, `add_on_qtys[]`, `add_ons[]`, `model`,
`item_type`. Variation/add-on structures are stored as JSON (their shape comes from the
item/campaign payloads). The embedded `item` object returns `null` until the **item**
module exists; `item_id`/`item_campaign_id` keep the linkage. On login the client passes
`guest_id` to auth so the guest cart can be merged (handled in the auth guest-merge hook).

## Category module endpoints (feature #5 — done)
Category listing is public and module-scoped; interest-save is authenticated. Wire keys
mirror the Flutter `CategoryModel` (`parent_id`, `position`, `image`, timestamps).

| Method | Path | Query / Body | Returns |
|---|---|---|---|
| GET | `/categories` | — | `CategoryModel[]` (top-level, cached) |
| GET | `/categories/childes/:parentId` | — | `CategoryModel[]` (subcategories) |
| GET | `/categories/items/:categoryId` | `limit,offset,type` | `{ total_size, limit, offset, items }` |
| GET | `/categories/stores/:categoryId` | `limit,offset,type` | `{ total_size, limit, offset, stores }` |
| POST | `/customer/update-interest` | `{ interest: number[] }` | `{ message }` |

`Category` is self-referencing (`parent_id = 0` for top-level, else the parent id). The
`items`/`stores` endpoints return the exact paginated envelopes the client's `ItemModel`
/`StoreModel` parsers expect, with empty lists until the **item** and **store** modules
populate them (category id/type/offset are already wired through). Category search belongs
to the **search** module and is implemented on its turn.

## Chat module endpoints (feature #6 — done)
Bearer-authenticated. REST for history/sending plus a **Socket.IO** gateway for live
delivery. Wire shapes mirror the Flutter `ConversationsModel` / `ChatModel`.

| Method | Path | Query / Body | Returns |
|---|---|---|---|
| GET | `/customer/message/list` | `offset,type` | `{ total_size, limit, offset, conversations }` |
| GET | `/customer/message/search-list` | `name` | same shape |
| GET | `/customer/message/details` | `conversation_id` \| `admin_id` \| `vendor_id` \| `delivery_man_id`, `offset` | `{ ..., status, conversation, messages }` |
| POST | `/customer/message/send` | multipart: `message`, `receiver_type`, `conversation_id`\|`receiver_id`, files under `image[]` | `{ ..., conversation, messages }` |

- **Realtime**: Socket.IO namespace `/chat`; clients join `customer:<id>` (JWT in the
  handshake `auth.token`). New messages emit `message:new`. Scales across instances via
  the **Redis adapter** (`RedisIoAdapter`, with an in-memory fallback when Redis is down).
- **Files**: uploaded under `image[]`, stored in `uploads/chat`, served from `/uploads`.
  The message `file` field is returned as a **JSON-encoded string** because the client
  `jsonDecode`s it.
- Counterparty (admin/vendor/delivery_man) profiles resolve to a minimal embed carrying
  the linkage ids until those modules exist; `sender_type`/`receiver_type` are honored.
- Opening a thread marks the counterparty's unseen messages as seen (drives the client's
  unread badge).

## Checkout module endpoints (feature #7 — done)
Pricing reads are public; order placement works for both a customer (bearer) and a guest
(`guest_id`). Wire keys mirror the Flutter `PlaceOrderBodyModel`, `DistanceModel`, and
`OfflineMethodModel`.

| Method | Path | Body / Query | Returns |
|---|---|---|---|
| GET | `/config/distance-api` | `origin_lat,origin_lng,destination_lat,destination_lng,mode` | Google-Distance-Matrix envelope |
| GET | `/vehicle/extra_charge` | `distance` | bare number |
| GET | `/most-tips` | — | `{ most_tips_amount }` |
| GET | `/offline_payment_method_list` | — | `OfflineMethodModel[]` |
| POST | `/customer/order/place` | multipart place-order fields + `order_attachment` | `{ message, order_id }` |
| POST | `/customer/order/prescription/place` | multipart + `order_attachment[]` | `{ message, order_id }` |

- **Distance** is computed server-side (haversine) and returned in the exact Google
  envelope shape the client parses — no external Google key required. `/vehicle/extra_charge`
  returns a bare JSON number because the client parses the raw body.
- **Place order** snapshots the cart (sent as a JSON-encoded `cart` string) into
  `Order` + `OrderDetail`, then clears the owner's cart (buy-now skips clearing) inside a
  transaction. Address fields, tips, coupon, tax, discount, schedule, cutlery and
  partial-payment flags are all persisted from the wire body.
- **Order attachments / prescription images** upload under `order_attachment` /
  `order_attachment[]`, stored in `uploads/orders`, served from `/uploads`.
- **Time slots**: the client generates/validates schedule slots purely from the store's
  opening hours, so the server owns no time-slot endpoint (matches the client).
- The `Order`/`OrderDetail` and `OfflinePaymentMethod` models are created here as the
  shared surface the **order** and **payment** modules reuse on their turns.

## Coupon module endpoints (feature #8 — done)
Listing is public and module-scoped; applying reads the customer (optional auth) for the
per-customer usage limit. Wire keys mirror the Flutter `CouponModel`.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/coupon/list` | — | `CouponModel[]` |
| GET | `/coupon/list/taxi` | — | `CouponModel[]` |
| GET | `/coupon/apply` | `code,restaurant_id` | `CouponModel` (validated) |
| GET | `/coupon/apply/taxi` | `code,provider_id` | `CouponModel` (validated) |

The actual discount (min-purchase, percent/max-discount, free-delivery) is computed
**client-side**; the server validates existence, status, date window, per-customer usage
`limit` (`CouponUsage`), and store scope for `store_wise` coupons, returning the coupon or
a Laravel-style error the client surfaces. One `Coupon` table serves both normal and taxi
coupons via an `isTaxi` flag; the embedded `store` is `{ id, name }` until the store
module resolves it fully.

## Review module endpoints (feature #28 — done)
Store review listing is public; submission is bearer-authenticated.

| Method | Path | Body / Query | Returns |
|---|---|---|---|
| GET | `/stores/reviews` | `store_id` | `ReviewModel[]` |
| POST | `/items/reviews/submit` | `item_id,order_id,comment,rating` + `attachment[]` | `{ message }` |
| POST | `/delivery-man/reviews/submit` | `delivery_man_id,order_id,comment,rating` + `attachment[]` | `{ message }` |

Store reviews are the item reviews for that store, serialized with the item name/image and
customer name the client's `ReviewModel` expects. Submitting an item review recomputes the
item's and store's `avg_rating`/`rating_count` (keeping the item/store listings accurate).
Attachments upload to `uploads/reviews`.

## Search module endpoints (feature #29 — done)
Public item/store search; suggested-items is optional-auth. Returns the same paginated
envelopes as the item/store modules, reusing their serializers.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/items/search` | `name,store_id?,category_id?,type?,offset,limit` | `ItemModel` envelope |
| GET | `/stores/search` | `name,category_id?,offset,limit` | `StoreModel` envelope |
| GET | `/customer/suggested-items` | — | `Item[]` |

Searches the existing `Item`/`Store` tables (case-insensitive name match), zone/module
scoped, with the optional store/category/type filters the client sends. **This also
backfills** the category (`getSearchData`) and store (`getStoreSearchItemList`) search
calls, which hit `/items/search` and `/stores/search`. Search history is stored
client-side (SharedPreferences), so the server owns none.

## Splash module endpoints (feature #30 — done)
Public bootstrap config. These are the first calls the client makes on launch.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/config` | — | global `ConfigModel` object (cached) |
| GET | `/module` | — | `ModuleModel[]` |
| GET | `/flutter-landing-page` | — | landing content (optional) |
| POST | `/newsletter/subscribe` | `{ email }` | `{ message }` |

`/config` merges the admin-set JSON blob (`AppConfig`, one row) over sensible defaults so
every key the client's `ConfigModel` reads is present (business info, currency, payment
toggles, shipping charges, slot duration, maintenance mode, etc.), Redis-cached (5-min).
The `customer_verification` flag always reflects the `CUSTOMER_VERIFICATION` env so the
client, splash config, and auth module agree on the verification gate. `Module` is the
storefront-module table that `moduleId` scoping references across the app.

## Support (feature #31 — N/A)
UI-only in the client — the support screen launches a `mailto:`/phone link built from the
config contact details (served by `/config`). No data source or API of its own.

## Verification (feature #33 — done within auth)
The client's `verification` feature calls `/auth/forgot-password`, `/auth/verify-token`,
`/auth/reset-password` and `/auth/verify-phone` — all built in the **auth** module (OTP via
Redis, reset-token flow). Nothing extra to build.

## Update (feature #34 — N/A)
UI-only — the force/soft-update gate reads `app_minimum_version_*` / `app_url_*` from
`/config` (served by splash). No data source of its own.

## Taxi booking module endpoints (feature #32 — done)
Vehicle browsing is public; trip place/list is bearer-authenticated.

| Method | Path | Query / Body | Returns |
|---|---|---|---|
| GET | `/vehicles/top-rated/list` | `offset` | `VehicleModel` ({ total_size, vehicles }) |
| GET | `/vehicles/list` | `offset,filter_min_price?,filter_max_price?,filter_brand?,search?` | `VehicleModel` |
| GET | `/vehicles/brand/list` | — | `BrandModel[]` |
| POST | `/trip/place` | trip fields (vehicle_id, fares, coords) | `{ trip_id, message }` |
| GET | `/trip/list` | `offset` | running `TripModel` ({ total_size, orders }) |
| GET | `/config/direction-api` | `origin_lat,origin_lng,destination_lat,destination_lng` | directions envelope |

`Vehicle`/`VehicleBrand`/`Trip` models mirror the client wire keys. Taxi **coupons** and
**banners** are served by the coupon/banner modules (via their `isTaxi` flag), and
place-details by the location module — no duplication. `direction-api` returns a
Google-shaped routes envelope (haversine distance/duration; polyline left for a real maps
provider), coexisting with checkout's `distance-api` and location's `geocode-api` under
`/config`.

## Wallet module endpoints (feature #35 — done)
Transactions/add-fund are bearer-authenticated; bonus offers are public.

| Method | Path | Query / Body | Returns |
|---|---|---|---|
| GET | `/customer/wallet/transactions` | `offset,type` | `{ total_size, limit, offset, data }` |
| GET | `/customer/wallet/bonuses` | — | `FundBonusModel[]` |
| POST | `/customer/wallet/add-fund` | `amount,payment_method,payment_platform,callback` | `{ redirect_link }` |

Wallet transactions reuse the shared **`LoyaltyTransaction`** ledger (the client shares one
`TransactionModel` across loyalty + wallet), filtered by `type` (credit/debit). `add-fund`
returns a payment-gateway `redirect_link` carrying the amount/method/callback the client
opens; a real payment provider can back the completion route later without changing the
contract. The wallet access token the client stores is local (SharedPreferences), so no
server endpoint. `WalletBonus` holds the admin-configured add-fund offers.

## Refer and earn (feature #27 — N/A)
UI-only in the client — the referral screen reads its content from splash config and the
user's `ref_code` from `/customer/info` (already served). No data source of its own.

## Dashboard (feature #9 — N/A)
UI-only in the client (bottom-nav shell composing other features' screens). No data
source, controller, or API of its own, so there is nothing to build server-side — skipped,
matching the client's own treatment of it.

## Favourite module endpoints (feature #10 — done)
Per-customer wishlist, bearer-authenticated.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/customer/wish-list` | — | `{ item: [...], store: [...] }` |
| POST | `/customer/wish-list/add` | `item_id` \| `store_id` | `{ message }` |
| DELETE | `/customer/wish-list/remove` | `item_id` \| `store_id` | `{ message }` |

A `Favourite` row links a customer to either an item or a store (unique per pair, so
adds are idempotent and a duplicate returns a Laravel-style conflict). The list groups
rows under `item`/`store`; full item/store objects resolve once those modules exist
(`item_id`/`store_id` keep the linkage, which is enough for the client's wish-state
reads). `clear(customerId)` is exposed for the logout `FavouriteCleared` flow.

## Flash-sale module endpoints (feature #11 — done)
Public reads, module-scoped. Wire keys mirror the Flutter `FlashSaleModel` and
`ProductFlashSale` (paginated).

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/flash-sales` | — | `FlashSaleModel` (active sale + `active_products`) or `[]` |
| GET | `/flash-sales/items` | `flash_sale_id,offset,limit` | `{ total_size, limit, offset, flash_sale, products }` |

"Active" means published (`is_publish=1`), status on, and now within `[start_date,
end_date]`, filtered to the request's `moduleId`. Each product carries stock/sold/
available-stock and the discount fields; the embedded `item` is resolved from the item
module. The flash-sale countdown is driven entirely by the client from `start_date`/
`end_date`, so no server ticker is needed.

## Item module endpoints (feature #15 — done)
Public, zone/module-scoped. Lists return either a bare `Item[]` or the paginated
`ItemModel` envelope, exactly as each client call parses it. The shared `itemToWire`
serializer is reused by banner/cart/favourite/flash-sale/category/store.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/items/popular` | `type` | `Item[]` |
| GET | `/items/most-reviewed` | `type` | `ItemModel` envelope |
| GET | `/items/recommended` | `filter`, `store_id?` | `Item[]` |
| GET | `/items/discounted` | `type` | `Item[]` |
| GET | `/items/basic` | — | `ItemModel` envelope (pharmacy) |
| GET | `/items/details/:id` | — | single `Item` |
| GET | `/categories/featured/items` | — | `ItemModel` envelope |
| GET | `/common-condition` | — | `CommonCondition[]` |
| GET | `/common-condition/items/:id` | — | `Item[]` |

Dynamic structures (`variations`, `food_variations`, `add_ons`, `choice_options`,
`category_ids`, `images`) are stored as JSON because their shape depends on module type.

## Store module endpoints (feature #28 — built early, with item)
Public, zone/module-scoped (visit-again is bearer). `storeToWire` is the shared store
serializer. `Store` has `discount` (relation) and `schedules` (relation) embedded.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/stores/get-stores/:filter` | `offset,limit,featured?` | `StoreModel` envelope |
| GET | `/stores/popular` | — | `{ stores: [...] }` |
| GET | `/stores/latest` | — | `{ stores: [...] }` |
| GET | `/stores/recommended` | — | `{ stores: [...] }` |
| GET | `/stores/details/:idOrSlug` | — | single `Store` (+ `total_items`) |
| GET | `/items/latest` | `store_id,category_id,offset,type` | `ItemModel` envelope |
| GET | `/customer/visit-again` | — | `Store[]` |
| GET | `/banners/:storeId` | — | store banners |

`/banners/:storeId` (store) and `/banners/taxi` (banner module) coexist: the banner module
is registered first so the literal `taxi` matches before the numeric `:storeId` param
(which is `ParseIntPipe`-guarded).

## Home / Interest (features #13, #14 — N/A)
Both are UI-only in the client (composition screens; `interest` reuses category's
`/customer/update-interest`). No data source of their own, so nothing to build.

## Location module endpoints (feature #17 — done)
Public map/zone helpers. Wire shapes mirror the Flutter location data source.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/config/geocode-api` | `lat,lng` | `{ status, results: [{ formatted_address }] }` |
| GET | `/config/get-zone-id` | `lat,lng` | `{ zone_id: "<json array string>", zone_data: [...] }` |
| GET | `/config/place-api-autocomplete` | `search_text` | `{ status, predictions: [...] }` |
| GET | `/config/place-api-details` | `placeid` | `{ status, result: { geometry: { location } } }` |

`get-zone-id` is fully functional via the shared **PostGIS** `ZoneService` (imported from
the address module). Note `zone_id` is returned as a **JSON-encoded string** because the
client `jsonDecode`s it. The geocode/place endpoints return the exact Google-shaped
envelope the client parses; a real Maps provider key can be wired later without changing
the contract (they return valid best-effort envelopes until then).

## Loyalty module endpoints (feature #18 — done)
Bearer-authenticated. Wire keys mirror the Flutter loyalty transaction.

| Method | Path | Query / Body | Returns |
|---|---|---|---|
| GET | `/customer/loyalty-point/transactions` | `offset,limit` | `{ total_size, data: [...] }` |
| POST | `/customer/loyalty-point/point-transfer` | `{ point }` | `{ message }` |

Point-to-wallet converts loyalty points to wallet balance at `LOYALTY_POINT_VALUE`
(env, default 1) in a transaction that decrements `loyaltyPoint`, increments
`walletBalance`, and writes a `LoyaltyTransaction` ledger row. Insufficient points return a
Laravel-style error. The `LoyaltyTransaction` model is the shared ledger surface the
**wallet** module reuses.

## Parcel module endpoints (feature #24 — done)
Public reads for the parcel-delivery content. Order placement / distance / offline methods
reuse the **checkout** module; place-details reuses **location** — exactly as the client
delegates them.

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/parcel-category` | — | `ParcelCategoryModel[]` |
| GET | `/customer/order/parcel-instructions` | `offset` | `{ total_size, limit, offset, data }` |
| GET | `/other-banners/why-choose` | — | `{ why_choose_url, data: [...] }` |
| GET | `/other-banners/video-content` | — | `{ promotional_banner_url, ... }` |

`ParcelCategory` carries the per-km/minimum shipping charges the client uses to price a
parcel. Why-choose/video-content are promotional content served from the shared
`OtherBanner` table (typed rows), so no duplicate content tables. A parcel order is placed
through the checkout `/customer/order/place` endpoint with `order_type=parcel` and the
parcel fields (`parcel_category_id`, `charge_payer`, `receiver_details`) the place-order
body already carries.

## Payment module endpoints (feature #25 — done)
Offline-payment info submission. The offline-method **list** (`/offline_payment_method_list`)
is served by the **checkout** module (same URI, not duplicated).

| Method | Path | Body | Returns |
|---|---|---|---|
| PUT | `/customer/order/offline-payment` | `order_id, method_id, customer_note, + dynamic fields` | `{ message }` |
| PUT | `/customer/order/offline-payment-update` | same | `{ message }` |

Both are sent by the client as POST + `_method:put`. The body carries **dynamic keys**
(each method's `customer_input` field names), so the controller takes the raw body object
(no DTO whitelist) and the service stores the extra fields as a JSON blob in
`OfflinePaymentInfo` (one record per order, upserted). Submitting marks the order
`payment_method=offline_payment`.

## Profile module endpoints (feature #26 — done)
Bearer-authenticated. `UserInfoModel` maps onto the `Customer` model plus derived fields.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/customer/info` | — | `UserInfoModel` |
| POST | `/customer/update-profile` | multipart: `f_name,l_name,email`, optional `image`, optional `password` | `{ message }` |
| DELETE | `/customer/remove-account` | — | `{ message }` |

`/customer/update-profile` serves both profile update (with an `image` upload to
`uploads/profile`) and password change — the client posts `password` on the same endpoint,
so the service branches on its presence (hashing with argon2). `order_count` and
`member_since_days` are derived at read time. Account deletion cascades the customer's
addresses/cart/favourites/refresh-tokens via the schema relations.

## Online payment (feature #22 — N/A)
Dead scaffolding in the client (removed there — empty controller/service/repo). Nothing to
build; offline-method listing lives in checkout/payment.

## Order module endpoints (feature #23 — done)
Reads/mutations work for a customer (bearer) or guest (`guest_id`). Built on the `Order`/
`OrderDetail` schema created during checkout.

| Method | Path | Body / Query | Returns |
|---|---|---|---|
| GET | `/customer/order/running-orders` | `offset` | `PaginatedOrderModel` (running) |
| GET | `/customer/order/list` | `offset` | `PaginatedOrderModel` (history) |
| GET | `/customer/order/details` | `order_id,guest_id?` | `OrderDetailsModel[]` |
| GET | `/customer/order/track` | `order_id,guest_id?,contact_number?` | `OrderModel` |
| GET | `/customer/order/cancellation-reasons` | — | `{ reasons: [...] }` |
| GET | `/customer/order/refund-reasons` | — | `{ refund_reasons: [...] }` |
| PUT | `/customer/order/cancel` | `order_id,reason,guest_id?` (POST+`_method:put`) | `{ message }` |
| PUT | `/customer/order/payment-method` | `order_id,guest_id?` | `{ message }` (switch to COD) |
| POST | `/customer/order/refund-request` | multipart + `image[]` | `{ message }` |

Order rows carry the status-timeline timestamps (`pending`, `accepted`, `confirmed`,
`processing`, `handover`, `picked_up`, `delivered`, `canceled`, `refund_requested`,
`refunded`) the client reads for tracking. Running vs history is split by `order_status`.
Line-item details resolve the embedded `item_details` from the item module. Cancel/refund
enforce state (only running orders cancel) and record the reason. Reasons come from the
admin-configured `OrderReason` table. Refund images upload to `uploads/refunds`.

## Onboard (feature #21 — N/A)
The client's onboarding slides are static and local — built from bundled image assets
(`Images.onboard_1..3`) and localized strings, with no network call. There is no
onboarding API the client requests, so nothing is built server-side (adding one would be
unused surface the client never calls).

## Menu (feature #19 — N/A)
UI-only in the client (a settings/links shell under `presentation/` reading other
features' state). No data source, so nothing to build.

## Notification module endpoints (feature #20 — done)
Bearer-authenticated. Wire shape mirrors the Flutter `NotificationModel` (nested `data`).

| Method | Path | Returns |
|---|---|---|
| GET | `/customer/notifications` | `[{ id, data: { title, description, image, type }, created_at, updated_at }]` |

Returns notifications addressed to the customer plus zone/module broadcasts (a row targets
a customer, a zone, or everyone), newest first. The unread badge is computed client-side
(list length vs a locally-stored seen count), so the server only serves the list.

## Language (feature #16 — N/A, server-side covered)
The client's `language` feature is entirely local: it saves the chosen locale in
SharedPreferences and sends it on every request via the `X-localization` header. There is
**no language API** the client calls. The server side is already handled by
`ZoneContextMiddleware`, which parses `X-localization` into the request context
(consumed by the html module and available to every module for localized content). No new
endpoint is added — doing so would be unused surface the client never calls.

## HTML module endpoints (feature #12 — done)
Static page content, served as **raw HTML strings** at **root paths** (not under
`/api/v1`) because the client fetches them that way. These six paths are excluded from the
global prefix in `main.ts`. Locale comes from the `X-localization` header.

| Method | Path | Returns |
|---|---|---|
| GET | `/about-us` | raw HTML |
| GET | `/privacy-policy` | raw HTML |
| GET | `/terms-and-conditions` | raw HTML |
| GET | `/cancelation` | raw HTML (client's spelling — single `l`) |
| GET | `/refund` | raw HTML |
| GET | `/shipping-policy` | raw HTML |

Content is stored per `(key, locale)` in `HtmlPage`, with an English/any-locale fallback.
The link-rewrite (`href=` → `target="_blank" href=`) is done client-side, so the server
returns the stored HTML unchanged.

### Cross-module backfill (completed earlier)
With item + store live, the earlier placeholders are now resolved from real data:
- **banner** `/banners` — `store`/`item` embeds resolved from their ids.
- **cart** `/customer/cart/list` — the embedded `item` resolved.
- **favourite** `/customer/wish-list` — full `item`/`store` objects returned.
- **flash-sale** — each product's embedded `item` resolved.
- **category** `/categories/items/:id` and `/categories/stores/:id` — real paginated
  items/stores instead of empty lists.

## Tests
```bash
npm test          # unit (auth.service.spec.ts)
npm run test:e2e  # e2e (add specs under test/)
```

## Next features
Build order follows the client feature list. Each new module: read the Flutter
`data/datasources`, add Prisma models + migration, DTOs (snake_case), service, controller
(paths matching the client), wire-compat check, tests, Swagger. See `BACKEND_RULES.md` §10.
