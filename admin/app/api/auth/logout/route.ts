import { NextResponse } from "next/server";

import { backend } from "@/lib/api/server";
import { clearSession } from "@/lib/auth/session";

/**
 * Logout handler. Best-effort revokes the backend session, then always clears the local
 * cookies so the user is logged out even if the backend call fails.
 */
export async function POST(): Promise<NextResponse> {
  try {
    await backend({ method: "POST", path: "/admin/logout" });
  } catch {
    // Ignore — we still clear the local session below.
  }
  await clearSession();
  return NextResponse.json({ ok: true });
}
