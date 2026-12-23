import "server-only";

import { headers } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

type Bucket = { hits: number; start: number };
const memory = new Map<string, Bucket>();

function memoryHit(key: string, limit: number, windowSec: number): boolean {
  const now = Date.now();
  const b = memory.get(key);
  if (!b || now - b.start > windowSec * 1000) {
    memory.set(key, { hits: 1, start: now });
    if (memory.size > 5000) {
      for (const [k, v] of memory) if (now - v.start > windowSec * 1000) memory.delete(k);
    }
    return true;
  }
  b.hits += 1;
  return b.hits <= limit;
}

/**
 * Fixed-window rate limiter. Uses Postgres (shared across all server
 * instances) when the service role is configured; otherwise falls back to a
 * per-instance in-memory window. Supabase Auth applies its own limits too.
 */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin.rpc("rate_limit_hit", {
      p_key: key.slice(0, 200),
      p_limit: limit,
      p_window_seconds: windowSec,
    });
    if (!error) return data === true;
    console.error("rate_limit_hit failed, falling back to memory limiter", error.code);
  }
  return memoryHit(key, limit, windowSec);
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return h.get("x-real-ip") ?? "unknown";
}

export const LIMITS = {
  signIn: { limit: 8, window: 300 },
  signUp: { limit: 5, window: 3600 },
  recovery: { limit: 4, window: 3600 },
  resend: { limit: 4, window: 3600 },
  passwordChange: { limit: 6, window: 900 },
  emailChange: { limit: 4, window: 3600 },
  accountDelete: { limit: 3, window: 3600 },
  dataExport: { limit: 5, window: 3600 },
} as const;
