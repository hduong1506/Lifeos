import { addDays, format, subDays } from "date-fns";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import { fromDateKey, toDateKey } from "@/lib/dates";
import type { Habit, HabitLog, PaletteColor } from "@/types/models";

const db = () => getSupabaseBrowserClient();

export async function listHabits(includeArchived = false): Promise<Habit[]> {
  let q = db().from("habits").select("*").order("position").order("created_at");
  if (!includeArchived) q = q.is("archived_at", null);
  return unwrap(await q);
}

export async function createHabit(input: {
  name: string;
  description?: string | null;
  color?: PaletteColor;
  schedule_days?: number[];
  target_per_day?: number;
  start_date?: string;
}): Promise<Habit> {
  return unwrap(await db().from("habits").insert(input).select("*").single());
}

export async function updateHabit(
  id: string,
  patch: Partial<{
    name: string;
    description: string | null;
    color: PaletteColor;
    schedule_days: number[];
    target_per_day: number;
    archived_at: string | null;
  }>,
): Promise<Habit> {
  return unwrap(await db().from("habits").update(patch).eq("id", id).select("*").single());
}

export async function deleteHabit(id: string): Promise<void> {
  unwrap(await db().from("habits").delete().eq("id", id));
}

export async function listHabitLogs(fromDate: string, toDate: string): Promise<HabitLog[]> {
  return unwrap(
    await db().from("habit_logs").select("id, habit_id, log_date, count").gte("log_date", fromDate).lte("log_date", toDate),
  );
}

export async function upsertHabitLog(habitId: string, logDate: string, count: number): Promise<void> {
  if (count <= 0) {
    unwrap(await db().from("habit_logs").delete().eq("habit_id", habitId).eq("log_date", logDate));
    return;
  }
  unwrap(
    await db()
      .from("habit_logs")
      .upsert({ habit_id: habitId, log_date: logDate, count }, { onConflict: "habit_id,log_date" }),
  );
}

// ── Pure streak & consistency metrics (strictly from real logs) ────────

export interface HabitMetrics {
  currentStreak: number;
  bestStreak: number;
  consistency30: number; // 0..1
  completedDays30: number;
  scheduledDays30: number;
}

export function computeHabitMetrics(habit: Habit, logs: HabitLog[], today = new Date()): HabitMetrics {
  const scheduled = new Set(habit.schedule_days);
  const doneSet = new Set<string>();
  for (const log of logs) {
    if (log.habit_id === habit.id && log.count >= habit.target_per_day) {
      doneSet.add(log.log_date);
    }
  }

  const start = fromDateKey(habit.start_date);
  const todayKey = toDateKey(today);

  // Current streak: walk backwards from today (if today is scheduled and not yet done, start from yesterday).
  let currentStreak = 0;
  let cursor = today;
  if (scheduled.has(cursor.getDay()) && !doneSet.has(todayKey)) {
    cursor = subDays(cursor, 1);
  }
  for (let i = 0; i < 3650 && cursor >= start; i++) {
    const key = toDateKey(cursor);
    if (scheduled.has(cursor.getDay())) {
      if (doneSet.has(key)) currentStreak += 1;
      else break;
    }
    cursor = subDays(cursor, 1);
  }

  // Best streak over the last 365 days (from habit start_date).
  const yearAgo = subDays(today, 364);
  const scanStart = start > yearAgo ? start : yearAgo;
  let bestStreak = 0;
  let run = 0;
  for (let d = scanStart; d <= today; d = addDays(d, 1)) {
    if (!scheduled.has(d.getDay())) continue;
    if (doneSet.has(toDateKey(d))) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 0;
    }
  }

  // 30-day consistency: only count scheduled days on or after start_date.
  const d30 = subDays(today, 29);
  const windowStart = start > d30 ? start : d30;
  let scheduledDays30 = 0;
  let completedDays30 = 0;
  for (let d = windowStart; d <= today; d = addDays(d, 1)) {
    if (!scheduled.has(d.getDay())) continue;
    scheduledDays30 += 1;
    if (doneSet.has(format(d, "yyyy-MM-dd"))) completedDays30 += 1;
  }

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    consistency30: scheduledDays30 > 0 ? completedDays30 / scheduledDays30 : 0,
    completedDays30,
    scheduledDays30,
  };
}
