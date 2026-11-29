# addismart Backend — Architecture & Coding Rules

### Target stack: NestJS 11 (TypeScript) · PostgreSQL + PostGIS · Prisma · Redis · BullMQ · JWT

These rules govern how every module of the addismart backend is structured, named, and
implemented. The backend is built **feature by feature, driven by the Flutter client**:
for each feature we read the client's `lib/features/<feature>/data/datasources/*` and
models, reproduce the exact endpoints/payloads the app already calls, and fill gaps with
professional, production-grade implementations.

---

## 0. Golden rule — the mobile client is the contract

Before writing any module, read the matching Flutter feature's data layer:

```
ecommerce/lib/features/<feature>/data/datasources/<feature>_remote_data_source.dart
ecommerce/lib/features/<feature>/data/models/*.dart
ecommerce/lib/features/<feature>/data/repositories/*_repository_impl.dart
ecommerce/lib/util/app_constants.dart   # the *_Uri constants = the route table
```

- **URL, method, request keys, and response shape must match what the app sends/expects.**
  The app uses snake_case JSON (`f_name`, `l_name`, `ref_code`, `guest_id`,
  `is_phone_verified`, `cm_firebase_token`, `reset_token`, `confirm_password`). Preserve
  these exactly. Do NOT rename keys to camelCase on the wire.
- The app sends Laravel-style `_method: "put"` in POST bodies for some updates
  (`/customer/cm-firebase-token`, `/auth/reset-password`). Accept these via a method-
  override: treat a POST carrying `_method: put|patch|delete` as that verb.
- When the client expects a field the current backend doesn't model, **add it** — do not
  break the client. When the client is missing something a professional API needs
  (refresh tokens, rate limiting, validation, audit), **add it server-side** without
  breaking the existing request/response the app relies on.

---

## 1. Custom request headers the client always sends

Every authenticated/zoned request from the app carries these headers (see
`ApiClient.updateHeader`). Parse them into a request-scoped context; never ignore them:

| Header | Meaning | Type |
|---|---|---|
| `Authorization` | `Bearer <token>` (customer JWT) | string, optional |
| `zoneId` | JSON array of zone ids, e.g. `[1,3]` | JSON string |
| `moduleId` | active module id | int string |
| `latitude` / `longitude` | current user location | string |
| `X-localization` | language code (e.g. `en`) | string |

A `ZoneContextMiddleware` + a `@ZoneContext()` param decorator must expose these to
controllers/services. Guest requests send `guest_id` in the body, not a header.

---

## 2. Layering (per feature module)

Every feature is a NestJS module under `src/modules/<feature>/`. Clean separation:

```
src/modules/<feature>/
├── <feature>.module.ts
├── <feature>.controller.ts          # HTTP only: routes, DTO binding, guards, swagger
├── <feature>.service.ts             # business logic, orchestration, transactions
├── dto/
│   ├── <action>.dto.ts              # request DTOs (class-validator); @Expose snake_case
│   └── <entity>-response.dto.ts     # response shaping (serialization)
├── entities/ or prisma model        # persistence model (Prisma schema)
├── <feature>.repository.ts          # optional: data-access wrapper over PrismaService
└── <feature>.*.spec.ts              # unit + e2e tests
```

**Rule:** controllers contain NO business logic — only routing, validation binding,
guards, and Swagger decoration. Services never touch `req`/`res`. Persistence goes
through Prisma (optionally wrapped in a repository). Cross-module calls go through the
other module's **service**, never its repository or Prisma model directly.

---

## 3. Dependency direction & module boundaries

```
controller → service → repository/prisma
                  ↘ other feature's service (injected)
```

- A module imports another module (via `imports: [OtherModule]`) and injects its exported
  service. No reaching into another module's internals.
- Shared cross-cutting code lives in `src/common/` (guards, interceptors, filters, pipes,
  decorators) and `src/core/` (config, prisma, redis, queue, logger). Promote to
  `common`/`core` only when a second module needs it.

---

## 4. Response envelope & errors (match the client's expectations)

The Flutter `ApiClient` reads `response.statusCode` and `response.body`. Observed shapes:

- **Success**: raw JSON object/array with the data (e.g. `{ "token": "...",
  "is_phone_verified": 1 }`). Return the shape the client parses — do not wrap success in
  a non-matching envelope for endpoints the app already calls.
- **Validation/erroring (Laravel style)**: the app reads `response.body['errors'][0]
  ['code']` and `response.body['message']`. Error responses MUST be:
  ```json
  { "message": "human message", "errors": [ { "code": "email", "message": "..." } ] }
  ```
  A global `HttpExceptionFilter` produces exactly this. Social-login specifically returns
  HTTP 403 with `errors[0].code === 'email'` to signal "needs registration" — preserve.
- No-internet sentinels (`statusCode` null/0/1) are client-side only; the server never
  produces them.

---

## 5. Validation & DTOs

- Every request body/query is a DTO class validated by `class-validator` with a global
  `ValidationPipe({ whitelist: true, transform: true })`.
- DTO property names are camelCase in TS but map to the snake_case wire via
  `@Expose({ name: 'f_name' })` (+ `class-transformer`), OR the DTO uses snake_case
  property names directly. Pick ONE approach per project and keep it consistent — default:
  **snake_case DTO properties** so the wire contract is obvious and matches the client.
- Reject unknown fields, coerce types, and return the Laravel-style error envelope (§4).

---

## 6. Auth & security (professional defaults — add what the client lacks)

- **Passwords**: Argon2id (preferred) or bcrypt cost ≥ 12. Never store or log plaintext.
- **Tokens**: the client stores a single bearer `token`. Issue a **JWT access token** as
  that `token` (short-lived, e.g. 1h) AND add a **refresh token** flow server-side
  (rotating, stored hashed in Redis/DB) exposed on a new endpoint — additive, does not
  break the app. Access-token payload: `sub` (user id), `type: 'customer'`.
- **Guest flow**: `/auth/guest/request` issues a `guest_id` (uuid) persisted so guest
  carts/orders attach to it; on login the client sends `guest_id` to merge.
- **Phone verification**: honor `is_phone_verified` (0/1 integers on the wire). When a
  config flag `customer_verification` is on, registration/login returns the user but the
  client gates on `is_phone_verified`. OTP endpoints: `verify-phone`, `verify-token`,
  `forgot-password`, `reset-password` (see §9). Store OTPs hashed with TTL in Redis.
- **cm_firebase_token**: `/customer/cm-firebase-token` (POST + `_method:put`) stores the
  FCM token per user/guest for push. `'@'` means "clear".
- Rate-limit auth endpoints (`@nestjs/throttler` backed by Redis): login, register, OTP
  request/verify, forgot-password. Defaults e.g. 5/min per IP+phone.
- Helmet, CORS (allow the web client origin), request-id, and structured logging on by
  default. Never log tokens, passwords, OTPs, or full auth bodies.

---

## 7. Data layer

- **PostgreSQL 16 + PostGIS**. Prisma is the ORM. Geo/zone columns use PostGIS
  (`geography`/`geometry`); zone membership (`zoneId` header) is resolved with
  `ST_Contains`/`ST_Intersects`, not app-side loops.
- Migrations via Prisma Migrate; every schema change is a checked-in migration. Never edit
  the DB by hand.
- Money is stored as integer minor units or `Decimal`, never float.
- Multi-tenant-ish by module + zone: queries that list stores/items/banners filter by the
  request's `moduleId` and `zoneId` context (§1).

---

## 8. Caching, queues, realtime

- **Redis** for: session/refresh-token store, OTP store, throttler, and caching hot
  read endpoints (config, module list, store/banner listings) with explicit TTLs and
  cache-key namespacing (`cache:<module>:<zone>:<key>`). Invalidate on write.
- **BullMQ** (Redis-backed) for async work: sending OTP SMS/email, push notifications,
  payment webhooks, order-state side effects. Controllers enqueue; processors do the work.
- Realtime (chat, order/trip tracking) uses a Socket.IO gateway with the Redis adapter so
  it scales across instances — add when the chat/order/taxi modules are built.

---

## 9. Auth module — the reference implementation (build first)

Routes derived from the client (`app_constants.dart` + auth/verification data sources).
All under global prefix matching the client base `/api/v1`:

| Method | Path | Body (wire keys) | Returns |
|---|---|---|---|
| POST | `/api/v1/auth/sign-up` | `f_name,l_name,phone,email,password,ref_code` | `{ token }` (200) |
| POST | `/api/v1/auth/login` | `phone,password,guest_id?` | `{ token, is_phone_verified }` |
| POST | `/api/v1/auth/guest/request` | `fcm_token` | `{ guest_id }` or `{ content:{ guest_id } }` |
| POST | `/api/v1/auth/social-login` | `email,token,unique_id,medium,phone` | `{ token, is_phone_verified, phone }` / 403 `errors[0].code=email` |
| POST | `/api/v1/auth/social-register` | same as social-login | `{ token, is_phone_verified }` |
| POST | `/api/v1/auth/forgot-password` | `phone` | `{ message }` |
| POST | `/api/v1/auth/verify-token` | `phone,reset_token` | `{ message }` |
| POST | `/api/v1/auth/reset-password` | `_method:put,reset_token,phone,password,confirm_password` | `{ message }` |
| POST | `/api/v1/auth/verify-phone` | `phone,otp` | `{ message }` |
| POST | `/api/v1/auth/check-email` | `email` | `{ message }` (add) |
| POST | `/api/v1/auth/verify-email` | `email,otp` | `{ message }` (add) |
| POST | `/api/v1/customer/cm-firebase-token` | `_method:put,cm_firebase_token` | `{}` |
| GET | `/api/v1/customer/update-zone` | — (uses headers) | `{}` |

Professional additions (additive, non-breaking): `POST /auth/refresh`,
`POST /auth/logout` (revoke refresh token), argon2 hashing, throttling, OTP via BullMQ,
audit log of auth events. `medium` ∈ `google|facebook|apple`.

---

## 10. Per-feature build checklist (repeat for each feature, in client order)

1. **Read the client** data source + models + the `*_Uri` constants for the feature.
2. **Schema** — add/confirm Prisma models + migration (PostGIS where geo).
3. **DTOs** — request DTOs (snake_case, class-validator) + response DTO matching the wire.
4. **Service** — business logic; transactions; cross-module via injected services; cache
   reads / enqueue async side effects as appropriate.
5. **Controller** — routes exactly matching the client paths/methods; guards; Swagger.
6. **Wire-compat check** — assert request keys and response JSON match the Flutter model's
   `fromJson`/`toJson`. Add missing fields rather than renaming.
7. **Tests** — unit (service) + e2e (controller) covering success + the Laravel error
   envelope + auth/guard paths.
8. **Docs** — Swagger (`@nestjs/swagger`) annotations; the endpoint appears in `/docs`.

---

## 11. What NOT to do

- Don't rename wire keys to camelCase or change paths the client already calls.
- Don't put business logic in controllers or DB access in controllers.
- Don't reach into another module's repository/Prisma model — call its service.
- Don't store plaintext passwords/OTPs; don't log secrets.
- Don't use floats for money; don't do geo filtering in app code when PostGIS can.
- Don't wrap already-working success responses in a new envelope the client can't parse.
- Don't skip validation, Swagger, or tests for a "quick" endpoint.
- Don't introduce a second ORM or a second cache; Prisma + Redis only.
