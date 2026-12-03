/**
 * Server-only runtime configuration. Never import this from a client component.
 */

export const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:3000/api/v1").replace(
  /\/$/,
  ""
);

export const COOKIE_SECURE = process.env.COOKIE_SECURE === "true";

/** Session cookie names. Tokens live here (httpOnly) and never reach client JS. */
export const ACCESS_COOKIE = "addismart_at";
export const REFRESH_COOKIE = "addismart_rt";

/** Where to send unauthenticated users. */
export const LOGIN_PATH = "/dashboard/login";
export const HOME_PATH = "/dashboard/default";
