# addismart Postman Collection

Dynamic collection for the backend — **you never copy tokens or ids by hand**.

## Files
- `addismart.postman_collection.json` — all endpoints, grouped by feature.
- `addismart.postman_environment.json` — `addismart - Local` environment (base URL, tokens, zone context).

## Import
1. Postman → Import → drop both files.
2. Top-right environment selector → choose **addismart - Local**.

## How the "dynamic" part works
- **Bearer auth is set once** at the collection level: `Authorization: Bearer {{access_token}}`. Every request inherits it (public endpoints override to no-auth).
- A **collection-level test script** runs after every response and auto-saves any `token`, `refresh_token`, or `guest_id` it sees into collection variables. So:
  - Run **Auth → Login** or **Register** → `access_token` + `refresh_token` are stored. Every protected request now works.
  - Run **Auth → Guest request** → `guest_id` is stored and reused by cart/order/etc.
  - Run **Auth → Refresh token** → tokens rotate automatically.
- A **collection-level pre-request script** injects the custom headers (`zoneId`, `moduleId`, `latitude`, `longitude`, `X-localization`) on every request from variables — no need to add them per request. Change them once in the environment.
- A few requests stash ids for dependent calls: **Item → Details** sets `last_item_id`, **Store → Details** sets `last_store_id`, **Checkout → Place order** sets `last_order_id`, **Address → List** sets `last_address_id`, **Cart → List/Add** sets `last_cart_id`. So Update/Delete/Track requests just work after you run the matching List/Details.

## Typical flow (customer)
1. **Splash → Config / Modules** (public) to confirm the server is up.
2. **Auth → Register** (or Login) — tokens captured.
3. **Store → Details**, **Item → Details** — ids captured.
4. **Cart → Add → List**, **Checkout → Place order** — order id captured.
5. **Order → Track / Details**, **Profile → Info**, **Wallet → Transactions**, etc.

## Multi-actor folders (vendor, driver, admin)
The collection now also covers the four actors. Each actor's **Login** request has its own
test script that saves a separate token, so the three sessions never clash:

| Folder | Login saves | Used by |
|---|---|---|
| **Vendor** | `vendor_token` / `vendor_refresh_token` | all `/vendor/*` and `/auth/vendor/*` |
| **Delivery Man** | `delivery_token` / `delivery_refresh_token` | all `/delivery-man/*` |
| **Admin** | `admin_token` / `admin_refresh_token` | all `/admin/*` |

New customer folders: **Campaign**, **Zone**, **Returns**, **Dispatch (customer)**.

Flows:
- **Vendor**: Register (multipart, attach logo/cover/licence) → wait for admin approval →
  Login → Dashboard, Items (create with variants), Orders, Wallet, Coupons, Ads.
- **Delivery Man**: Register (multipart, attach photo/ID) → approval → Login → Go online →
  Record location → Latest offers → Accept → Update status → Deliver with proof.
- **Admin**: Login (super admin from the seed) → Dashboard → Approvals (approve a vendor/
  driver) → Catalog/Zones → Orders (assign driver) → Finance → Marketing → Settings.

Multipart requests (vendor/driver register, item/ad images, delivery proof) have empty
file fields — attach a file before sending.

## Regenerating the actor folders
`postman/extend-collection.mjs` is the generator for the vendor/driver/admin/new-customer
folders. If routes change, edit it and run `node postman/extend-collection.mjs` from
`backend/`; it is idempotent (replaces those folders, never duplicates).

## Notes
- Laravel-style updates are sent as `POST` with `"_method": "put"` / `"delete"` in the body (Address delete, Order cancel, Payment save, etc.) — matching the mobile client; the server rewrites the verb.
- HTML pages live under the **root URL** (`{{root_url}}`), not `/api/v1`.
- File-upload requests (chat send, place order, refund, profile image, reviews) use form-data with empty file fields — attach a file before sending.
