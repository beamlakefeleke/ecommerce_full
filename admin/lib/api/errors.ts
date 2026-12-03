/**
 * The backend speaks one error shape (Laravel envelope):
 *   { message: string, errors?: [{ code, message }] }
 * These helpers normalise it for both server and client code.
 */

export type ApiFieldError = { code: string; message: string };

export type ApiErrorBody = {
  message?: string;
  errors?: ApiFieldError[];
};

export class ApiError extends Error {
  readonly status: number;
  readonly errors: ApiFieldError[];

  constructor(status: number, body: ApiErrorBody | null, fallback = "Request failed") {
    super(body?.message || fallback);
    this.name = "ApiError";
    this.status = status;
    this.errors = body?.errors ?? [];
  }

  /** First field error code, e.g. "2fa" / "email" / "auth". */
  get code(): string | undefined {
    return this.errors[0]?.code;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}
