import "server-only";

import { cookies } from "next/headers";

import { ACCESS_COOKIE, COOKIE_SECURE, REFRESH_COOKIE } from "@/lib/config";

/**
 * Server-side session store. Tokens are kept in httpOnly cookies so the browser's
 * JavaScript never sees the JWT (BFF pattern). Only server code reads/writes them.
 */

const BASE_COOKIE = {
  httpOnly: true as const,
  secure: COOKIE_SECURE,
  sameSite: "strict" as const,
  path: "/"
};

// Access token: short-lived. Refresh token: long-lived (30 days, matches backend default).
const ACCESS_MAX_AGE = 60 * 60; // 1 hour
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export async function getAccessToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(ACCESS_COOKIE)?.value;
}

export async function getRefreshToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(REFRESH_COOKIE)?.value;
}

export async function setSession(accessToken: string, refreshToken?: string): Promise<void> {
  const store = await cookies();
  store.set(ACCESS_COOKIE, accessToken, { ...BASE_COOKIE, maxAge: ACCESS_MAX_AGE });
  if (refreshToken) {
    store.set(REFRESH_COOKIE, refreshToken, { ...BASE_COOKIE, maxAge: REFRESH_MAX_AGE });
  }
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

export async function hasSession(): Promise<boolean> {
  return Boolean(await getAccessToken());
}
