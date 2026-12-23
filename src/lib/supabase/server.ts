import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { REMEMBER_COOKIE } from "@/lib/supabase/constants";

/**
 * Strip persistence from auth cookies when the user opted out of "remember me".
 * Session cookies (no max-age / expires) are cleared when the browser closes.
 */
export function applyRememberPreference(options: CookieOptions, remember: boolean): CookieOptions {
  if (remember) return options;
  // Deletions use maxAge 0 — keep those intact.
  if (options.maxAge === 0) return options;
  const { maxAge: _m, expires: _e, ...rest } = options;
  void _m;
  void _e;
  return rest;
}

/** Supabase client bound to the current request's cookies (Server Components, Actions, Route Handlers). */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const remember = cookieStore.get(REMEMBER_COOKIE)?.value !== "0";

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, applyRememberPreference(options, remember));
          }
        } catch {
          // Called from a Server Component: cookies are read-only there.
          // The middleware refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
