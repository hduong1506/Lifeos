import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type { Goal, GoalHorizon, GoalMilestone, GoalProgressLog, GoalStatus, Priority } from "@/types/models";

const db = () => getSupabaseBrowserClient();

export async function listGoals(): Promise<Goal[]> {
  return unwrap(await db().from("goals").select("*").order("status").order("priority", { ascending: false }).order("created_at", { ascending: false }));
}

export async function createGoal(input: {
  title: string;
  description?: string | null;
  horizon?: GoalHorizon;
  priority?: Priority;
  status?: GoalStatus;
  progress?: number;
  progress_mode?: "milestones" | "manual";
  start_date?: string;
  target_date?: string | null;
}): Promise<Goal> {
  return unwrap(await db().from("goals").insert(input).select("*").single());
}

export async function updateGoal(
  id: string,
  patch: Partial<{
    title: string;
    description: string | null;
    horizon: GoalHorizon;
    priority: Priority;
    status: GoalStatus;
    progress: number;
    progress_mode: "milestones" | "manual";
    target_date: string | null;
  }>,
): Promise<Goal> {
  return unwrap(await db().from("goals").update(patch).eq("id", id).select("*").single());
}

export async function deleteGoal(id: string): Promise<void> {
  unwrap(await db().from("goals").delete().eq("id", id));
}

export async function listMilestones(goalId?: string): Promise<GoalMilestone[]> {
  let q = db().from("goal_milestones").select("*").order("position").order("created_at");
  if (goalId) q = q.eq("goal_id", goalId);
  return unwrap(await q);
}

export async function createMilestone(input: { goal_id: string; title: string; due_date?: string | null }): Promise<GoalMilestone> {
  return unwrap(await db().from("goal_milestones").insert(input).select("*").single());
}

export async function toggleMilestone(id: string, done: boolean): Promise<GoalMilestone> {
  return unwrap(await db().from("goal_milestones").update({ done }).eq("id", id).select("*").single());
}

export async function deleteMilestone(id: string): Promise<void> {
  unwrap(await db().from("goal_milestones").delete().eq("id", id));
}

export async function listGoalProgressLogs(goalId: string): Promise<GoalProgressLog[]> {
  return unwrap(
    await db().from("goal_progress_logs").select("*").eq("goal_id", goalId).order("created_at", { ascending: true }).limit(100),
  );
}
