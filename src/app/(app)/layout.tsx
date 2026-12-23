import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { AppShell } from "@/components/shell/app-shell";
import type { Profile, UserSettings } from "@/types/models";

export default async function ProtectedAppLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured) redirect("/setup");

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_settings").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  return (
    <AppShell
      initialProfile={(profile as Profile | null) ?? null}
      initialSettings={(settings as UserSettings | null) ?? null}
    >
      {children}
    </AppShell>
  );
}
