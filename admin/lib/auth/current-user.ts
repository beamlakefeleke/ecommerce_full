import "server-only";

import { cache } from "react";

import { backend } from "@/lib/api/server";
import { ApiError } from "@/lib/api/errors";
import { mapAdminProfile, type AdminProfile, type AdminProfileWire } from "@/lib/auth/types";

/**
 * Fetches the current admin profile from the backend using the session cookie.
 * Wrapped in React `cache` so a single render only hits the backend once.
 * Returns null when there is no valid session.
 */
export const getCurrentUser = cache(async (): Promise<AdminProfile | null> => {
  try {
    const wire = await backend<AdminProfileWire>({ path: "/admin/profile" });
    return mapAdminProfile(wire);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      return null;
    }
    // Backend unreachable or unexpected error — treat as unauthenticated for the UI.
    return null;
  }
});
