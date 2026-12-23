import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clientIp, LIMITS, rateLimit } from "@/lib/security/rate-limit";
import { meetsPolicy } from "@/lib/security/password";
import { env, isSupabaseConfigured } from "@/lib/env";

const schema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(72),
});

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success || !meetsPolicy(parsed.data.password)) {
    return NextResponse.json({ error: "validation" }, { status: 400 });
  }

  const ip = await clientIp();
  const allowed = await rateLimit(`signup:ip:${ip}`, LIMITS.signUp.limit, LIMITS.signUp.window);
  if (!allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=/overview`,
    },
  });

  if (error) {
    if (error.code === "user_already_exists" || error.message.toLowerCase().includes("already registered")) {
      return NextResponse.json({ error: "email_in_use" }, { status: 409 });
    }
    return NextResponse.json({ error: "signup_failed" }, { status: 400 });
  }

  // Supabase returns a user with empty identities array when email already exists and confirmation is on.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return NextResponse.json({ error: "email_in_use" }, { status: 409 });
  }

  return NextResponse.json({
    ok: true,
    requiresVerification: !data.session,
  });
}
