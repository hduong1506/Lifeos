import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createStatelessClient } from "@/lib/supabase/admin";
import { LIMITS, rateLimit } from "@/lib/security/rate-limit";
import { meetsPolicy } from "@/lib/security/password";
import { RECOVERY_COOKIE } from "@/lib/supabase/constants";

const schema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().min(10).max(72),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const allowed = await rateLimit(`pw:${user.id}`, LIMITS.passwordChange.limit, LIMITS.passwordChange.window);
  if (!allowed) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success || !meetsPolicy(parsed.data.newPassword)) {
    return NextResponse.json({ error: "validation" }, { status: 400 });
  }

  const cookieStore = await cookies();
  const isRecovery = cookieStore.get(RECOVERY_COOKIE)?.value === "1";

  // Outside of an email-recovery session, verify the current password before changing it.
  if (!isRecovery && user.email) {
    if (!parsed.data.currentPassword) {
      return NextResponse.json({ error: "current_password_required" }, { status: 400 });
    }
    const stateless = createStatelessClient();
    const { error: verifyErr } = await stateless.auth.signInWithPassword({
      email: user.email,
      password: parsed.data.currentPassword,
    });
    if (verifyErr) {
      return NextResponse.json({ error: "invalid_current_password" }, { status: 403 });
    }
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.newPassword });
  if (error) {
    return NextResponse.json({ error: "update_failed" }, { status: 400 });
  }

  // Invalidate recovery cookie so the recovery session can't be reused for another password change.
  const res = NextResponse.json({ ok: true });
  if (isRecovery) res.cookies.delete(RECOVERY_COOKIE);
  return res;
}
