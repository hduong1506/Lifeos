import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env, isSupabaseConfigured } from "@/lib/env";
import { AUTH_ROUTES, PROTECTED_PREFIXES, REMEMBER_COOKIE } from "@/lib/supabase/constants";
import { isSameOrigin } from "@/lib/security/origin";

function isProtected(pathname: string) {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Runs on every request:
 *  1. CSRF: rejects cross-origin state-changing requests to /api/*.
 *  2. Refreshes the Supabase session (rotating cookies).
 *  3. Redirects based on authentication state.
 */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const effectiveHost =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ?? request.headers.get("host");
    if (!isSameOrigin(request.headers.get("origin"), effectiveHost, env.siteUrl)) {
      return NextResponse.json({ error: "forbidden_origin" }, { status: 403 });
    }
  }

  if (!isSupabaseConfigured) {
    // Without credentials the app shows the setup screen; do not pretend auth works.
    if (isProtected(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/setup";
      return NextResponse.redirect(url);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const remember = request.cookies.get(REMEMBER_COOKIE)?.value !== "0";

  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          const opts = { ...options };
          if (!remember && opts.maxAge !== 0) {
            delete opts.maxAge;
            delete opts.expires;
          }
          response.cookies.set(name, value, opts);
        }
      },
    },
  });

  // IMPORTANT: getUser() validates the JWT with the Auth server (getSession() does not).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const redirect = NextResponse.redirect(url);
    // Preserve refreshed auth cookies on redirects.
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  };

  if (!user && isProtected(pathname)) {
    return redirectTo("/login", { next: pathname + request.nextUrl.search });
  }
  if (user && AUTH_ROUTES.includes(pathname)) {
    return redirectTo("/overview");
  }
  if (pathname === "/") {
    return redirectTo(user ? "/overview" : "/login");
  }

  return response;
}
