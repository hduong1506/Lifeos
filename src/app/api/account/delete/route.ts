import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { LIMITS, rateLimit } from "@/lib/security/rate-limit";
import { RECOVERY_COOKIE, REMEMBER_COOKIE } from "@/lib/supabase/constants";

const schema = z.object({
  confirmEmail: z.string().trim().email(),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const allowed = await rateLimit(`delete:${user.id}`, LIMITS.accountDelete.limit, LIMITS.accountDelete.window);
  if (!allowed) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success || parsed.data.confirmEmail.toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json({ error: "email_mismatch" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: "service_role_missing" }, { status: 503 });
  }

  // Delete avatar files in storage if any exist.
  const { data: files } = await admin.storage.from("avatars").list(user.id);
  if (files && files.length > 0) {
    await admin.storage.from("avatars").remove(files.map((f) => `${user.id}/${f.name}`));
  }

  // Deleting auth.users cascades to all user tables via ON DELETE CASCADE.
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }

  await supabase.auth.signOut({ scope: "local" });
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(REMEMBER_COOKIE);
  res.cookies.delete(RECOVERY_COOKIE);
  return res;
}
