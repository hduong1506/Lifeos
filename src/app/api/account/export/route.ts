import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LIMITS, rateLimit } from "@/lib/security/rate-limit";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const allowed = await rateLimit(`export:${user.id}`, LIMITS.dataExport.limit, LIMITS.dataExport.window);
  if (!allowed) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const [
    profile,
    settings,
    categories,
    projects,
    tasks,
    goals,
    milestones,
    goalLogs,
    habits,
    habitLogs,
    folders,
    notes,
    events,
    transactions,
    budgets,
    notifications,
    activity,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_settings").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("task_categories").select("*"),
    supabase.from("projects").select("*"),
    supabase.from("tasks").select("*"),
    supabase.from("goals").select("*"),
    supabase.from("goal_milestones").select("*"),
    supabase.from("goal_progress_logs").select("*"),
    supabase.from("habits").select("*"),
    supabase.from("habit_logs").select("*"),
    supabase.from("note_folders").select("*"),
    supabase.from("notes").select("*"),
    supabase.from("events").select("*"),
    supabase.from("transactions").select("*"),
    supabase.from("budgets").select("*"),
    supabase.from("notifications").select("*"),
    supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(2000),
  ]);

  const payload = {
    exported_at: new Date().toISOString(),
    app: "LIFEOS",
    schema_version: 1,
    user: { id: user.id, email: user.email },
    profile: profile.data,
    settings: settings.data,
    task_categories: categories.data ?? [],
    projects: projects.data ?? [],
    tasks: tasks.data ?? [],
    goals: goals.data ?? [],
    goal_milestones: milestones.data ?? [],
    goal_progress_logs: goalLogs.data ?? [],
    habits: habits.data ?? [],
    habit_logs: habitLogs.data ?? [],
    note_folders: folders.data ?? [],
    notes: notes.data ?? [],
    events: events.data ?? [],
    transactions: transactions.data ?? [],
    budgets: budgets.data ?? [],
    notifications: notifications.data ?? [],
    activity_logs: activity.data ?? [],
  };

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="lifeos-export-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
