/** Admin profile as returned by the backend login/profile endpoints (snake_case wire). */
export type AdminProfileWire = {
  id: number;
  f_name: string | null;
  l_name: string | null;
  email: string;
  phone?: string | null;
  image?: string | null;
  is_super_admin: boolean;
  role: { id: number; name: string } | null;
  permissions: string[];
  two_factor_enabled: boolean;
  zone_id?: number | null;
};

/** Camel-cased profile used throughout the client. */
export type AdminProfile = {
  id: number;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  image: string | null;
  isSuperAdmin: boolean;
  role: { id: number; name: string } | null;
  permissions: string[];
  twoFactorEnabled: boolean;
};

export function mapAdminProfile(wire: AdminProfileWire): AdminProfile {
  const firstName = wire.f_name ?? "";
  const lastName = wire.l_name ?? "";
  return {
    id: wire.id,
    firstName,
    lastName,
    fullName: [firstName, lastName].filter(Boolean).join(" ") || wire.email,
    email: wire.email,
    phone: wire.phone ?? null,
    image: wire.image ?? null,
    isSuperAdmin: wire.is_super_admin,
    role: wire.role,
    permissions: wire.permissions ?? [],
    twoFactorEnabled: wire.two_factor_enabled
  };
}

export type LoginResponseWire = {
  token: string;
  refresh_token: string;
  admin: AdminProfileWire;
};
