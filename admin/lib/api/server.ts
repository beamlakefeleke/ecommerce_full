import "server-only";

import { BACKEND_URL } from "@/lib/config";
import { ApiError, type ApiErrorBody } from "@/lib/api/errors";
import { getAccessToken, getRefreshToken, setSession } from "@/lib/auth/session";

/**
 * Server-only client for talking to the NestJS backend. Route handlers and server
 * components use this; it attaches the admin Bearer token from the httpOnly cookie and
 * transparently refreshes an expired access token once.
 */

type RequestBody = BodyInit | Record<string, unknown> | null | undefined;

export type BackendRequest = {
  method?: string;
  /** Path relative to the backend base, e.g. "/admin/orders". */
  path: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: RequestBody;
  /** Extra headers; Authorization is added automatically unless `auth: false`. */
  headers?: Record<string, string>;
  auth?: boolean;
  /** Next.js fetch cache control. Defaults to no-store (always fresh). */
  cache?: RequestCache;
};

function buildUrl(path: string, query?: BackendRequest["query"]): string {
  const url = new URL(BACKEND_URL + (path.startsWith("/") ? path : `/${path}`));
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

function isPlainObject(value: RequestBody): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !(value instanceof FormData) &&
    !(value instanceof URLSearchParams) &&
    !(value instanceof ArrayBuffer) &&
    !(value instanceof ReadableStream)
  );
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function doFetch(req: BackendRequest, token: string | undefined): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json", ...req.headers };
  let body: BodyInit | undefined;

  if (isPlainObject(req.body)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(req.body);
  } else if (req.body != null) {
    body = req.body as BodyInit;
  }

  if (req.auth !== false && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(buildUrl(req.path, req.query), {
    method: req.method ?? "GET",
    headers,
    body,
    cache: req.cache ?? "no-store"
  });
}

/** Attempt a single refresh of the access token. Returns the new token or null. */
async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  const res = await fetch(buildUrl("/auth/refresh"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
    cache: "no-store"
  });
  if (!res.ok) return null;

  const data = (await parseBody(res)) as { token?: string; refresh_token?: string } | null;
  if (!data?.token) return null;

  await setSession(data.token, data.refresh_token ?? refreshToken);
  return data.token;
}

/** Low-level call returning the raw Response (used by the streaming proxy). */
export async function backendRaw(req: BackendRequest): Promise<Response> {
  let token = req.auth === false ? undefined : await getAccessToken();
  let res = await doFetch(req, token);

  if (res.status === 401 && req.auth !== false) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      token = refreshed;
      res = await doFetch(req, token);
    }
  }
  return res;
}

/** Typed JSON call. Throws ApiError on non-2xx. */
export async function backend<T = unknown>(req: BackendRequest): Promise<T> {
  const res = await backendRaw(req);
  const data = await parseBody(res);

  if (!res.ok) {
    throw new ApiError(res.status, (data ?? null) as ApiErrorBody | null);
  }
  return data as T;
}
