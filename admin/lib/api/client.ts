import { ApiError, type ApiErrorBody } from "@/lib/api/errors";

/**
 * Browser-side API client. It calls the same-origin BFF (`/api/...`), which injects the
 * admin token server-side. No tokens are ever handled here. Used by TanStack Query hooks.
 */

export type Query = Record<string, string | number | boolean | undefined | null>;

function buildPath(path: string, query?: Query): string {
  const base = `/api${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return base;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

async function parse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function request<T>(
  method: string,
  path: string,
  options: { query?: Query; body?: unknown; formData?: FormData } = {}
): Promise<T> {
  const init: RequestInit = { method, headers: {} };

  if (options.formData) {
    init.body = options.formData; // browser sets multipart boundary
  } else if (options.body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(options.body);
  }

  const res = await fetch(buildPath(path, options.query), init);
  const data = await parse(res);

  if (!res.ok) {
    throw new ApiError(res.status, (data ?? null) as ApiErrorBody | null);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>("GET", path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, { body }),
  delete: <T>(path: string, body?: unknown) => request<T>("DELETE", path, { body }),
  upload: <T>(path: string, formData: FormData, method: "POST" | "PUT" = "POST") =>
    request<T>(method, path, { formData })
};

/** Dedicated auth endpoints on the BFF (not the generic proxy). */
export const authApi = {
  login: (body: { email: string; password: string; otp?: string }) =>
    request<{ admin: import("@/lib/auth/types").AdminProfile }>("POST", "/auth/login", { body }),
  logout: () => request<{ ok: boolean }>("POST", "/auth/logout", {})
};
