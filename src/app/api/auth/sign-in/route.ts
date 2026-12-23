import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clientIp, LIMITS, rateLimit } from "@/lib/security/rate-limit";
import { REMEMBER_COOKIE } from "@/lib/supabase/constants";
import { isSupabaseConfigured } from "@/lib/env";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
  remember: z.boolean().optional().default(true),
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
  const emailKey = parsed.data.email.toLowerCase();
  const allowedIp = await rateLimit(`signin:ip:${ip}`, LIMITS.signIn.limit * 2, LIMITS.signIn.window);
  const allowedEmail = await rateLimit(`signin:email:${emailKey}`, LIMITS.signIn.limit, LIMITS.signIn.window);
  if (!allowedIp || !allowedEmail) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    const code = error.code ?? "";
    if (code === "email_not_confirmed" || error.message.toLowerCase().includes("email not confirmed")) {
      return NextResponse.json({ error: "email_not_confirmed" }, { status: 403 });
    }
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true, userId: data.user.id });
  res.cookies.set(REMEMBER_COOKIE, parsed.data.remember ? "1" : "0", {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    ...(parsed.data.remember ? { maxAge: 60 * 60 * 24 * 365 } : {}),
  });
  return res;
}
