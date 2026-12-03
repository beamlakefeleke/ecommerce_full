import { NextRequest, NextResponse } from "next/server";

import { backend } from "@/lib/api/server";
import { ApiError } from "@/lib/api/errors";
import { setSession } from "@/lib/auth/session";
import { mapAdminProfile, type LoginResponseWire } from "@/lib/auth/types";

/**
 * Login handler (BFF). Takes credentials, calls the backend, and stores the access +
 * refresh tokens in httpOnly cookies. Only the (non-sensitive) admin profile is returned
 * to the browser — never the tokens.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  let payload: { email?: string; password?: string; otp?: string };
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ message: "Invalid request body" }, { status: 400 });
  }

  try {
    const data = await backend<LoginResponseWire>({
      method: "POST",
      path: "/admin/login",
      auth: false,
      body: {
        email: payload.email,
        password: payload.password,
        ...(payload.otp ? { otp: payload.otp } : {})
      }
    });

    await setSession(data.token, data.refresh_token);
    return NextResponse.json({ admin: mapAdminProfile(data.admin) });
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json(
        { message: err.message, errors: err.errors },
        { status: err.status }
      );
    }
    return NextResponse.json({ message: "Login failed" }, { status: 500 });
  }
}
