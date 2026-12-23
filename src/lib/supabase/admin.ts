import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let admin: SupabaseClient | null | undefined;

/**
 * Service-role client. SERVER ONLY — bypasses RLS. Used exclusively for:
 *  - deleting an auth user (account deletion),
 *  - distributed rate limiting,
 *  - verifying a password without touching the caller's session.
 * Returns null when SUPABASE_SERVICE_ROLE_KEY is not configured.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (admin !== undefined) return admin;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  admin = env.supabaseUrl && key
    ? createClient(env.supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;
  return admin;
}

/** A throwaway anon client with no persistence (no cookies touched). */
export function createStatelessClient(): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
