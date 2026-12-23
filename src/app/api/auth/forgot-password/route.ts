import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clientIp, LIMITS, rateLimit } from "@/lib/security/rate-limit";
import { env, isSupabaseConfigured } from "@/lib/env";

const schema = z.object({
  email: z.string().trim().email().max(254),
});

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation" }, { status: 400 });
  }

  const ip = await clientIp();
  const allowed = await rateLimit(`recovery:ip:${ip}`, LIMITS.recovery.limit, LIMITS.recovery.window);
  if (!allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  // Always return ok to avoid email enumeration.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.siteUrl}/auth/callback?type=recovery&next=/reset-password`,
  });

  return NextResponse.json({ ok: true });
}
