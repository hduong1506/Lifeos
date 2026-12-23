import { describe, expect, it } from "vitest";
import { computeHabitMetrics } from "@/services/habits";
import type { Habit, HabitLog } from "@/types/models";

const baseHabit: Habit = {
  id: "h1",
  user_id: "u1",
  name: "Read",
  description: null,
  color: "accent",
  schedule_days: [0, 1, 2, 3, 4, 5, 6],
  target_per_day: 1,
  start_date: "2026-12-01",
  archived_at: null,
  position: 0,
  created_at: "2026-12-01T00:00:00Z",
};

const mkLog = (log_date: string, count = 1): HabitLog => ({
  id: log_date,
  habit_id: "h1",
  log_date,
  count,
});

describe("computeHabitMetrics", () => {
  it("computes consecutive daily streak including today", () => {
    const today = new Date(2026, 11, 10); // Dec 10, 2026
    const logs = [mkLog("2026-12-08"), mkLog("2026-12-09"), mkLog("2026-12-10")];
    const m = computeHabitMetrics(baseHabit, logs, today);
    expect(m.currentStreak).toBe(3);
    expect(m.bestStreak).toBe(3);
    expect(m.completedDays30).toBe(3);
    expect(m.scheduledDays30).toBe(10); // Dec 1..Dec 10
  });

  it("keeps streak alive if today is not yet logged but yesterday was", () => {
    const today = new Date(2026, 11, 10);
    const logs = [mkLog("2026-12-08"), mkLog("2026-12-09")];
    const m = computeHabitMetrics(baseHabit, logs, today);
    expect(m.currentStreak).toBe(2);
  });

  it("skips unscheduled days when computing streak", () => {
    // Mon/Wed/Fri schedule: Dec 7 (Mon), Dec 9 (Wed), Dec 11 (Fri)
    const mwf: Habit = { ...baseHabit, schedule_days: [1, 3, 5] };
    const today = new Date(2026, 11, 11);
    const logs = [mkLog("2026-12-07"), mkLog("2026-12-09"), mkLog("2026-12-11")];
    const m = computeHabitMetrics(mwf, logs, today);
    expect(m.currentStreak).toBe(3);
  });

  it("does not count partial progress below target_per_day", () => {
    const habit2: Habit = { ...baseHabit, target_per_day: 3 };
    const today = new Date(2026, 11, 10);
    const logs = [mkLog("2026-12-09", 3), mkLog("2026-12-10", 2)];
    const m = computeHabitMetrics(habit2, logs, today);
    expect(m.currentStreak).toBe(1);
  });
});
