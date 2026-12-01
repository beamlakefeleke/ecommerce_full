/**
 * Shared auth identity types for every actor on the platform. The JWT a client stores
 * as its bearer `token` carries this payload; the strategy turns it into an AuthUser the
 * guards and controllers read.
 *
 * `customer` keeps working exactly as before (payload { sub, type:'customer', phone }),
 * so no existing customer route changes. The extra actor types are additive.
 */
export type ActorType =
  | 'customer'
  | 'vendor'
  | 'vendor_employee'
  | 'delivery_man'
  | 'admin';

/** JWT access-token payload. Only the fields relevant to the actor are set. */
export interface JwtPayload {
  sub: number;
  type: ActorType;
  /** customer/driver phone (back-compat with the existing customer payload). */
  phone?: string;
  /** store the vendor or employee is acting for. */
  storeId?: number;
  /** vendor owner id for a vendor_employee (the employee's parent vendor). */
  vendorId?: number;
  /** admin role / vendor employee role id (used to load permissions). */
  roleId?: number;
  /** admin super-admin flag (bypasses permission checks). */
  sa?: boolean;
}

/** Request-scoped authenticated principal exposed via @CurrentUser(). */
export interface AuthUser {
  id: number;
  type: ActorType;
  phone?: string;
  storeId?: number;
  vendorId?: number;
  roleId?: number;
  isSuperAdmin?: boolean;
  /** Permission codes resolved from the actor's role (admin staff / vendor employees). */
  permissions?: string[];
}

export const ACTOR_TYPES: ActorType[] = [
  'customer',
  'vendor',
  'vendor_employee',
  'delivery_man',
  'admin',
];
