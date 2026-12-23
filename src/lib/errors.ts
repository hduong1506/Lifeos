import type { PostgrestError, AuthError } from "@supabase/supabase-js";

export type ErrorKey =
  | "network"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "validation"
  | "rate_limited"
  | "unknown";

export class AppError extends Error {
  constructor(
    public key: ErrorKey,
    message?: string,
    public code?: string,
  ) {
    super(message ?? key);
    this.name = "AppError";
  }
}

/** Normalise Supabase/PostgREST/network errors without leaking internals. */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return new AppError("network");

  const e = err as Partial<PostgrestError & AuthError & { status?: number }>;
  const code = e?.code ?? "";
  const status = e?.status;
  const msg = (e?.message ?? "").toLowerCase();

  if (msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("load failed")) {
    return new AppError("network", undefined, code);
  }
  if (code === "PGRST301" || code === "28000" || status === 401 || msg.includes("jwt")) return new AppError("unauthorized", undefined, code);
  if (code === "42501" || status === 403) return new AppError("forbidden", undefined, code);
  if (code === "PGRST116" || code === "P0002" || status === 404) return new AppError("not_found", undefined, code);
  if (code === "23505") return new AppError("conflict", undefined, code);
  if (code === "23514" || code === "22P02" || code === "22023" || code === "23502") return new AppError("validation", undefined, code);
  if (status === 429 || code === "over_request_rate_limit" || code === "over_email_send_rate_limit") return new AppError("rate_limited", undefined, code);
  return new AppError("unknown", undefined, code);
}

/** Unwrap a Supabase response, throwing a normalised error. */
export function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw toAppError(res.error);
  return res.data as T;
}
