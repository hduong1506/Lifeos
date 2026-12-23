import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type { TransactionType } from "@/types/models";

const db = () => getSupabaseBrowserClient();

export interface DailyTaskStat {
  day: string;
  created: number;
  completed: number;
}

export interface TaskSummaryStat {
  created: number;
  completed: number;
  completed_on_time: number;
  open_now: number;
  overdue_now: number;
}

export interface ActivityHeatCell {
  dow: number;
  hour: number;
  events: number;
}

export interface ActiveDayStat {
  day: string;
  events: number;
  first_at: string;
  last_at: string;
}

export interface FinanceMonthStat {
  month: string;
  income: number;
  expense: number;
}

export interface FinanceCategoryStat {
  category: string;
  total: number;
  tx_count: number;
}

export async function statsTasksDaily(from: string, to: string, tz: string): Promise<DailyTaskStat[]> {
  return unwrap(await db().rpc("stats_tasks_daily", { p_from: from, p_to: to, p_tz: tz }));
}

export async function statsTaskSummary(fromIso: string, toIso: string): Promise<TaskSummaryStat> {
  const rows = unwrap<TaskSummaryStat[]>(await db().rpc("stats_task_summary", { p_from: fromIso, p_to: toIso }));
  return rows[0] ?? { created: 0, completed: 0, completed_on_time: 0, open_now: 0, overdue_now: 0 };
}

export async function statsActivity(fromIso: string, toIso: string, tz: string): Promise<ActivityHeatCell[]> {
  return unwrap(await db().rpc("stats_activity", { p_from: fromIso, p_to: toIso, p_tz: tz }));
}

export async function statsActiveDays(fromIso: string, toIso: string, tz: string): Promise<ActiveDayStat[]> {
  return unwrap(await db().rpc("stats_active_days", { p_from: fromIso, p_to: toIso, p_tz: tz }));
}

export async function statsFinanceMonthly(fromDate: string, toDate: string): Promise<FinanceMonthStat[]> {
  const rows = unwrap<FinanceMonthStat[]>(await db().rpc("stats_finance_monthly", { p_from: fromDate, p_to: toDate }));
  return rows.map((r) => ({ month: r.month, income: Number(r.income), expense: Number(r.expense) }));
}

export async function statsFinanceCategories(
  fromDate: string,
  toDate: string,
  type: TransactionType = "expense",
): Promise<FinanceCategoryStat[]> {
  const rows = unwrap<FinanceCategoryStat[]>(
    await db().rpc("stats_finance_categories", { p_from: fromDate, p_to: toDate, p_type: type }),
  );
  return rows.map((r) => ({ category: r.category, total: Number(r.total), tx_count: Number(r.tx_count) }));
}
