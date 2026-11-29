---
name: addismart-nestjs-backend
description: Use this skill whenever writing, editing, reviewing, or extending the addismart NestJS backend under backend/ — building a feature module (auth, store, item, cart, checkout, order, payment, chat, etc.), adding endpoints, DTOs, Prisma models/migrations, guards, Redis caching, BullMQ jobs, or tests. The backend is built feature by feature, driven by the Flutter client's data layer, to a professional production standard.
---

# addismart — NestJS Backend (client-driven, feature by feature)

## When this skill applies
- Any task touching `backend/**` (the NestJS server)
- "Build the backend for <feature>", "add the <feature> endpoints", "implement auth
  backend", "add a module", "add a migration", "fix the <feature> API"
- Writing or updating DTOs, services, controllers, Prisma schema, guards, interceptors,
  Redis/BullMQ wiring, or tests for the backend

## What to do first (non-negotiable)
1. Read `backend/BACKEND_RULES.md` in full — it is the authoritative spec for structure,
   naming, the wire contract, auth/security, data/cache/queue layers, and the per-feature
   checklist. Do not improvise conventions that conflict with it.
2. **The Flutter client is the contract.** Before building a feature's backend, read:
   - `ecommerce/lib/features/<feature>/data/datasources/<feature>_remote_data_source.dart`
   - `ecommerce/lib/features/<feature>/data/models/*.dart` (the exact JSON keys)
   - `ecommerce/lib/features/<feature>/data/repositories/*_repository_impl.dart` (how the
     client interprets status codes and response branches)
   - `ecommerce/lib/util/app_constants.dart` (the `*_Uri` constants = the route table)
   Reproduce the URL, method, request keys and response shape the app already uses.
3. Identify gaps and fill them professionally. If the client is missing something a
   production API needs (refresh tokens, rate limiting, validation, audit, indexes),
   ADD it server-side — additive, without breaking the request/response the app relies on.

## Non-negotiables
- Wire keys stay **snake_case** exactly as the client sends/expects (`f_name`, `ref_code`,
  `guest_id`, `is_phone_verified`, `cm_firebase_token`, `reset_token`, `confirm_password`).
  Never rename to camelCase on the wire or change a path the client calls.
- Honor the Laravel-style `_method: "put"` override in POST bodies.
- Parse the client's custom headers (`Authorization`, `zoneId`, `moduleId`, `latitude`,
  `longitude`, `X-localization`) via middleware + a request-scoped context.
- Error responses use the Laravel envelope: `{ message, errors: [{ code, message }] }`.
  Social-login "needs registration" = HTTP 403 with `errors[0].code === 'email'`.
- Controllers: routing/validation/guards/Swagger only — NO business logic, never touch
  `res`. Services hold logic; persistence via Prisma. Cross-module = inject the other
  module's service, never its repository/model.
- Passwords Argon2id/bcrypt≥12; OTPs/refresh tokens hashed with TTL in Redis; never log
  secrets. Money as integer minor units or Decimal, never float. Geo/zone via PostGIS.

## Stack (fixed)
NestJS 11 (TypeScript) · PostgreSQL 16 + PostGIS · Prisma · Redis (cache/session/OTP/
throttler) · BullMQ (async jobs) · JWT access + refresh · class-validator/-transformer ·
@nestjs/swagger · helmet/throttler/CORS · Jest (unit + e2e).

## Module layout — where things go
```
backend/src/
├── main.ts                        # global prefix /api/v1, ValidationPipe, Helmet, Swagger
├── app.module.ts
├── core/                          # config, prisma.service, redis, queue, logger
├── common/                        # guards, interceptors, filters (HttpExceptionFilter),
│                                  # pipes, decorators (@ZoneContext), middleware
└── modules/<feature>/
    ├── <feature>.module.ts
    ├── <feature>.controller.ts    # routes match client paths/methods; guards; @ApiTags
    ├── <feature>.service.ts       # business logic, transactions, cross-module calls
    ├── dto/*.dto.ts               # snake_case request DTOs + response DTOs
    └── <feature>.*.spec.ts        # unit + e2e
backend/prisma/schema.prisma       # models + PostGIS; migrations via Prisma Migrate
```

## Reference implementation: `auth` (build this first)
Derived from `auth_remote_data_source.dart`, `verification_remote_data_source.dart`,
`signup_body_model.dart`, `social_log_in_body.dart`, and the `auth_repository_impl.dart`
branching. See `BACKEND_RULES.md` §9 for the full route table. Key behaviors to reproduce:
- `sign-up` → `{ token }`; `login` → `{ token, is_phone_verified }` (+ accepts `guest_id`).
- `guest/request` → `{ guest_id }` (client also accepts `{ content: { guest_id } }`).
- `social-login`: token present → authenticated; token empty or 403 `errors[0].code=email`
  → needs registration; `is_phone_verified==0` under verification-on → needs verification.
- OTP/password flows (`forgot-password`, `verify-token`, `reset-password` with
  `_method:put`, `verify-phone`) return `{ message }`.
- `customer/cm-firebase-token` (POST `_method:put`) stores FCM token; `'@'` clears it.
Professional additions (additive): `/auth/refresh`, `/auth/logout`, argon2, throttling,
OTP delivery via BullMQ, auth audit log.

## Per-feature checklist (BACKEND_RULES.md §10)
Read client → Prisma model + migration → DTOs (snake_case) → service → controller (paths
match client) → wire-compat check against the Flutter model → tests (success + error
envelope + guards) → Swagger. One feature at a time, in the client's feature order
(auth first).

## Output expectations
- Build a feature's backend end to end: schema/migration + DTOs + service + controller +
  module wiring + tests + Swagger — not just a controller stub.
- Verify request keys and response JSON match the Flutter model's `fromJson`/`toJson`
  before declaring done; prefer adding a missing field over renaming an existing one.
- Flag (don't silently change) any place where matching the client's existing contract
  conflicts with a security/best-practice goal, and propose the additive fix.
