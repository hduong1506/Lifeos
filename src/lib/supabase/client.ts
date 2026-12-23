"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { REMEMBER_COOKIE } from "@/lib/supabase/constants";

let client: SupabaseClient | null = null;

function rememberMe(): boolean {
  if (typeof document === "undefined") return true;
  return !document.cookie.split("; ").some((c) => c === `${REMEMBER_COOKIE}=0`);
}

/**
 * Browser Supabase client. Sessions are stored in cookies managed by
 * @supabase/ssr (never in localStorage). When "remember me" is off, auth
 * cookies are written without max-age so they end with the browser session.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (client) return client;
  client = createBrowserClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookieOptions: rememberMe()
      ? { sameSite: "lax", secure: location.protocol === "https:", path: "/" }
      : { sameSite: "lax", secure: location.protocol === "https:", path: "/", maxAge: undefined },
  });
  return client;
}

/** Drop the cached client (e.g. after sign-out or remember-me change). */
export function resetSupabaseBrowserClient() {
  client = null;
}
