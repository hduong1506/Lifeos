import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LIMITS, rateLimit } from "@/lib/security/rate-limit";
import { env } from "@/lib/env";

const schema = z.object({
  email: z.string().trim().email().max(254),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const allowed = await rateLimit(`email:${user.id}`, LIMITS.emailChange.limit, LIMITS.emailChange.window);
  if (!allowed) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "validation" }, { status: 400 });
  if (parsed.data.email.toLowerCase() === (user.email ?? "").toLowerCase()) {
    return NextResponse.json({ error: "same_email" }, { status: 400 });
  }

  const { error } = await supabase.auth.updateUser(
    { email: parsed.data.email },
    { emailRedirectTo: `${env.siteUrl}/auth/callback?next=/settings` },
  );

  if (error) return NextResponse.json({ error: "update_failed" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
