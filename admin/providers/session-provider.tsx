"use client";

import { createContext, useContext, useMemo } from "react";

import { hasPermission, type Permission } from "@/lib/permissions";
import type { AdminProfile } from "@/lib/auth/types";

/**
 * Holds the authenticated admin profile (with permissions) for the whole dashboard.
 * The profile is fetched on the server and passed in, so the client never calls the
 * backend just to know who is logged in.
 */

type SessionContextValue = {
  user: AdminProfile;
  can: (required: Permission | Permission[]) => boolean;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  user,
  children
}: {
  user: AdminProfile;
  children: React.ReactNode;
}) {
  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      can: (required) => hasPermission(user.permissions, required)
    }),
    [user]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within <SessionProvider>");
  }
  return ctx;
}

/** Convenience hook: does the current user hold the given permission(s)? */
export function usePermission(required: Permission | Permission[]): boolean {
  return useSession().can(required);
}
