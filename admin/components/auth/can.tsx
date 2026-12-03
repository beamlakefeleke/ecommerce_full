"use client";

import { usePermission } from "@/providers/session-provider";
import type { Permission } from "@/lib/permissions";

/**
 * Renders its children only when the current admin holds the required permission(s).
 * Super admins (wildcard) always pass. Use for action buttons and conditional UI.
 *
 *   <Can permission="order.refund"><RefundButton /></Can>
 *   <Can permission={["vendor.approve", "delivery_man.approve"]} fallback={<NoAccess />}>…</Can>
 */
export function Can({
  permission,
  children,
  fallback = null
}: {
  permission: Permission | Permission[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  return usePermission(permission) ? <>{children}</> : <>{fallback}</>;
}
