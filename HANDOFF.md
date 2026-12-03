# addismart — Project Handoff (read this first)

This note tells a new session where the project stands and how to continue. Keep it short;
the deep detail lives in the files it points to.

## Golden rules (do not break)
- **No test files.** Do not create `*.spec.ts` or test suites.
- **Do not run npm/npx/flutter install or build commands** — the user runs those. You may
  type-check with `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` and run
  plain `node` scripts.
- **The Flutter customer app is the contract.** Match its URLs, snake_case keys and
  response shapes. Read `ecommerce/lib/util/app_constants.dart` and the feature's
  `data/datasources` before touching a backend route it calls.
- Errors use the Laravel envelope `{ message, errors: [{ code, message }] }`.
- Read `backend/BACKEND_RULES.md` and `.agents/skills/6ammart-nestjs-backend/SKILL.md`
  before backend work.

## Where to read what
| File | What it is |
|---|---|
| `IMPLEMENTATION_PLAN.md` (root) | The full plan + a phase-by-phase progress table. The source of truth for scope and decisions. |
| `backend/BACKEND_FEATURES.md` | Every backend service and endpoint, service by service (~230 routes). |
| `backend/BACKEND_RULES.md` | Architecture/coding rules for the backend. |
| `backend/README.md` | Backend setup. |
| `backend/postman/` | Postman collection + environment + generator scripts. |

## Decisions already locked in
- Vendors sell **any category** (food, grocery, pharmacy, fashion, electronics, furniture,
  cars, general) via one generic catalog. Admin creates categories (unlimited depth);
  vendors only select.
- New vendors **and** drivers must be **approved by the admin** before they work.
- Vendors can **edit** and **soft-delete** (trash) products; **only staff permanently
  delete**.
- Vendors can **pay to post banners / boost products** (wallet or offline proof, admin
  reviews).
- Commission is **admin-set** (global → module → category → store), snapshotted per order.
- Drivers are found **on the customer's request**; if none, the order shows
  **"No driver available"**. Admin can assign manually as a fallback.
- Customer, vendor and admin share **one live order progress timeline**.
- SMS = **AfroMessage**. Push = **Firebase (FCM)**. Currency = **ETB**. Languages =
  **English + Amharic**. Admin web map = **OpenStreetMap** (or Google if a key is given).
- Payments are the **last** phase (COD, wallet, offline until then).

## Status
- **Backend (Phases 1–6): COMPLETE.** Compiles with 0 TypeScript errors: 50 controllers,
  67 services, ~230 endpoints + two Socket.IO gateways (`/chat`, `/tracking`). Covers
  customer, vendor, driver and admin, including the admin dashboard.
- **Not started:** admin web (Next.js), vendor app (Flutter), driver app (Flutter),
  customer app updates, payments.

---

## 1. Run the backend locally (infrastructure is ready)
PostGIS is required (zones, nearest-driver/store). A ready `backend/docker-compose.yml`
runs **PostGIS on host port 5433** (the user's existing Postgres sits on 5432) and Redis
on 6379. `backend/.env` already points `DATABASE_URL` at 5433.

User runs, from `backend/`:
```
docker compose up -d            # wait until `docker compose ps` shows db healthy
npx prisma generate
npx prisma migrate dev          # or: migrate deploy
npx prisma db seed              # needs SEED_ADMIN_EMAIL + SEED_ADMIN_PASSWORD (>=12 chars) in .env
npm run start:dev               # http://localhost:3000/api/v1  · Swagger /api/v1/docs
```
pgAdmin: connect to host `localhost`, port `5433`, user `postgres`, pass `root`, db
`addismart`. The seed creates the super admin, the modules, document types, vehicle
classes, withdraw methods and default settings. It does NOT create categories, zones,
stores or items (admin creates those).

---

## 2. Connect the existing customer app (`ecommerce/`) to the backend
- Base URL is in `ecommerce/lib/util/app_constants.dart`:
  `static const String baseUrl = 'https://addismart-admin.com';`
  Point it at the backend host (e.g. `http://10.0.2.2:3000` for the Android emulator, or
  the LAN IP / deployed URL). The app already appends `/api/v1`.
- The backend was built to the app's existing calls, so most screens work as-is once the
  URL points at it. Remaining **customer-app updates** (own phase, see the plan §9):
  - new module types (fashion/electronics/furniture/vehicle/general) handled like
    `ecommerce` using capability flags from `/module`,
  - attribute display + variant picker + attribute filters on search/category,
  - inquiry/test-drive flow for car modules,
  - checkout delivery-availability check and the "No driver available" state,
  - order progress: `searching` / `no_driver`, "search again", live driver location via the
    `/tracking` socket,
  - returns UI, "report listing", profile change-password / change-phone,
  - Amharic strings.
- Optional hardening already made safe server-side: null-safe `toDouble()` in
  `OrderModel` (backend now always sends the money keys).

---

## 3. Build the Vendor app (Flutter) — new project `vendor_app/`
Mirror the customer app's architecture (clean architecture + flutter_bloc, GetX routing/
i18n, a shared `ApiClient`, FCM, image_picker, cached_network_image) + `socket_io_client`.
Backend is ready — base all calls on `/api/v1` and these routes (see BACKEND_FEATURES §8):
- Auth: `POST /auth/vendor/register` (multipart logo/cover/docs), `/auth/vendor/login`,
  `/auth/vendor/employee/login`, `GET /vendor/approval-status`.
- Store/profile/dashboard, items (create/edit/variants, **trash + restore**, status
  summary), orders (board + update-status), wallet/withdrawals, marketing (coupons,
  discount, campaigns, review replies), staff/roles, paid ads.
Token is a vendor JWT; put it in `Authorization: Bearer`. Features to screen-map:
splash, auth, approval-status, dashboard, orders (+ new-order alert), items (dynamic
attribute form from the category), inquiry, store, ads, marketing, wallet, staff, reviews,
chat, notifications, profile, language, update.

## 4. Build the Driver app (Flutter) — new project `driver_app/`
Same architecture + a foreground location service + `google_maps_flutter` +
`socket_io_client`. Backend routes (BACKEND_FEATURES §9):
- Auth: `POST /auth/delivery-man/store` (multipart photo/ID/docs),
  `/auth/delivery-man/login`, `GET /delivery-man/approval-status`.
- Online/offline, `POST /delivery-man/record-location-data`, offers
  (`latest-orders`/`accept-order`/`decline-order`), orders (`current`/`all`/`details`,
  `update-order-status`, `order/:id/proof` for delivery with OTP + photo), wallet/earnings/
  withdrawals.
- Realtime: connect the `/tracking` socket with the driver JWT; the driver auto-joins
  `driver:<id>` and receives `delivery:offer`. Emit location via the REST endpoint (it
  fans out to `order:<id>`).
Screens: splash, auth, approval, home (online toggle + today earnings), offer popup with
countdown, order (navigate → pickup → OTP+photo deliver → COD collected), taxi trips,
wallet/cash-in-hand/withdraw, chat, notifications, reviews, profile, language, update.

## 5. Build the Admin web (Next.js) — new project `admin_web/`
Stack: Next.js (App Router) + TypeScript, Tailwind, TanStack Query, React Hook Form + Zod,
TanStack Table, Recharts, Leaflet + leaflet-draw (OpenStreetMap) for zone polygons,
socket.io-client for the live board.
Security: keep the JWT out of the browser — Next route handlers proxy the API (BFF) and
store access/refresh tokens in httpOnly, secure, sameSite cookies; `middleware.ts` guards
pages; hide menus/pages by permission (`GET /admin/permissions`, profile returns the
staff's permission list).
Backend routes (BACKEND_FEATURES §10): login (+2FA), dashboard, approvals queue (with
signed KYC document links), catalog tree + zones (draw polygon) + catalog CRUD, orders
(+ live map, manual assign, refund), users (customers/vendors/drivers), finance
(commission, withdrawals, cash, transactions), marketing (banners/coupons/campaigns/
flash-sales/push), settings, staff & roles, moderation + support, reports.
Pages mirror those groups; the dashboard uses `GET /admin/dashboard` and `/admin/reports/*`.

## 6. Payments (final phase)
Build last. Provider interface + `GET /payment-mobile` redirect + signed webhooks (idempotent)
+ `/payment-success|fail|cancel` pages (the customer app already detects these URLs). Real
wallet top-up and refunds, car reservation deposits. Choose gateways then (Chapa/Telebirr/
Stripe…). The DB already has `PaymentTransaction` and the wallet plumbing.

---

## How to keep working (pattern that has worked)
1. Pick the next unchecked item in `IMPLEMENTATION_PLAN.md`.
2. For a backend route, read the matching Flutter datasource/model first.
3. Build feature by feature: DTO → service → controller → wire into its module →
   register in `app.module.ts`.
4. Type-check with tsc (command above). Fix to **0 errors** before moving on.
5. Update the progress table in `IMPLEMENTATION_PLAN.md` and, for new endpoints, the
   Postman collection (`backend/postman/extend-collection.mjs`, run with plain `node`).
6. Report briefly what changed, in plain language.

## Gotchas
- Global guard defaults any route with no `@Actor(...)` to **customer** only. Vendor/
  driver/admin routes must declare `@Actor('vendor'|'delivery_man'|'admin')`.
- Vendor/driver routes read `storeId`/`vendorId` from the token, not the body.
- Private KYC files are never public; serve them via the signed link from `StorageService`.
- Migrations: Prisma can't model PostGIS geometry — the geometry columns + GiST indexes
  and location-sync triggers live in the hand-written migration SQL. Keep that pattern.
- SMS/push/email default to a **log driver** when unconfigured, so dev needs no provider.
