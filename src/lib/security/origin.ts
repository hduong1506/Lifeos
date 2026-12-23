/**
 * CSRF defence for Route Handlers: state-changing requests must come from
 * our own origin. (Server Actions get the same protection from Next.js.)
 * Auth cookies are also SameSite=Lax.
 */
export function isSameOrigin(origin: string | null, host: string | null, siteUrl?: string): boolean {
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  if (host && originHost === host) return true;
  if (siteUrl) {
    try {
      if (new URL(siteUrl).host === originHost) return true;
    } catch {
      /* ignore */
    }
  }
  return false;
}

/** Resolve the public origin behind reverse proxies (Render, Vercel, Nginx). */
export function getRequestOrigin(headers: Headers, fallbackOrigin: string, siteUrl?: string): string {
  const fwdHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (fwdHost) {
    const fwdProto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
    return `${fwdProto}://${fwdHost}`;
  }
  const host = headers.get("host")?.trim();
  if (host && !host.startsWith("0.0.0.0") && !host.startsWith("127.0.0.1")) {
    const proto = host.startsWith("localhost") ? "http" : "https";
    return `${proto}://${host}`;
  }
  if (siteUrl) return siteUrl.replace(/\/$/, "");
  return fallbackOrigin;
}

/** Only allow internal, path-relative redirects (prevents open redirects). */
export function safeRedirectPath(next: string | null | undefined, fallback = "/overview"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(next)) return fallback;
  return next;
}
