import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RECOVERY_COOKIE, REMEMBER_COOKIE } from "@/lib/supabase/constants";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(REMEMBER_COOKIE);
  res.cookies.delete(RECOVERY_COOKIE);
  return res;
}
