"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth, subDays, subMonths } from "date-fns";
import { Area, AreaChart, Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageTransition } from "@/components/motion/page-transition";
import { ProgressBar } from "@/components/ui/progress";
import { useI18n } from "@/i18n/provider";
import { useProfile, useSettings } from "@/hooks/use-account";
import {
  statsActiveDays,
  statsActivity,
  statsFinanceMonthly,
  statsTaskSummary,
  statsTasksDaily,
} from "@/services/analytics";
import { listGoals } from "@/services/goals";
import { computeHabitMetrics, listHabitLogs, listHabits } from "@/services/habits";
import { getNexusAnalyticsSummary } from "@/services/nexus";
import { browserTimeZone, toDateKey } from "@/lib/dates";
import { formatMoney, formatPercent, percentChange } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function AnalyticsPage() {
  const { t, locale } = useI18n();
  const { data: profile } = useProfile();
  const { data: settings } = useSettings();
  const [days, setDays] = useState<7 | 30 | 90>(30);

  const tz = profile?.timezone || browserTimeZone();
  const currency = settings?.currency || "VND";
  const hideAmounts = Boolean(settings?.privacy?.hide_amounts);

  const now = useMemo(() => new Date(), []);
  const fromDate = useMemo(() => subDays(now, days - 1), [now, days]);
  const prevFrom = useMemo(() => subDays(fromDate, days), [fromDate, days]);
  const fromKey = toDateKey(fromDate);
  const toKey = toDateKey(now);
  const financeFrom = format(subMonths(startOfMonth(now), 5), "yyyy-MM-01");
  const financeTo = format(startOfMonth(now), "yyyy-MM-01");

  const { data: dailyTasks = [] } = useQuery({
    queryKey: ["stats-tasks-daily", fromKey, toKey, tz],
    queryFn: () => statsTasksDaily(fromKey, toKey, tz),
  });
  const { data: summary } = useQuery({
    queryKey: ["stats-task-summary", fromDate.toISOString(), now.toISOString()],
    queryFn: () => statsTaskSummary(fromDate.toISOString(), now.toISOString()),
  });
  const { data: prevSummary } = useQuery({
    queryKey: ["stats-task-summary-prev", prevFrom.toISOString(), fromDate.toISOString()],
    queryFn: () => statsTaskSummary(prevFrom.toISOString(), fromDate.toISOString()),
  });
  const { data: activityCells = [] } = useQuery({
    queryKey: ["stats-activity", fromDate.toISOString(), now.toISOString(), tz],
    queryFn: () => statsActivity(fromDate.toISOString(), now.toISOString(), tz),
  });
  const { data: activeDays = [] } = useQuery({
    queryKey: ["stats-active-days", fromDate.toISOString(), now.toISOString(), tz],
    queryFn: () => statsActiveDays(fromDate.toISOString(), now.toISOString(), tz),
  });
  const { data: financeMonthly = [] } = useQuery({
    queryKey: ["stats-finance-monthly", financeFrom, financeTo],
    queryFn: () => statsFinanceMonthly(financeFrom, financeTo),
  });
  const { data: goals = [] } = useQuery({ queryKey: ["goals"], queryFn: listGoals });
  const { data: habits = [] } = useQuery({ queryKey: ["habits"], queryFn: () => listHabits() });
  const { data: habitLogs = [] } = useQuery({
    queryKey: ["habit-logs", toDateKey(subDays(now, 30)), toKey],
    queryFn: () => listHabitLogs(toDateKey(subDays(now, 30)), toKey),
  });
  const { data: nexusStats } = useQuery({
    queryKey: ["nexus-analytics"],
    queryFn: getNexusAnalyticsSummary,
    retry: false,
  });

  const onTimeRate =
    summary && summary.completed > 0 ? summary.completed_on_time / summary.completed : null;
  const completedDelta =
    summary && prevSummary ? percentChange(summary.completed, prevSummary.completed) : null;

  const avgHabitRate = useMemo(() => {
    if (habits.length === 0) return null;
    const sum = habits.reduce((acc, h) => acc + computeHabitMetrics(h, habitLogs, now).consistency30, 0);
    return sum / habits.length;
  }, [habits, habitLogs, now]);

  // Build 7x24 activity matrix from real activity_logs
  const maxHeat = Math.max(1, ...activityCells.map((c) => c.events));
  const heatMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of activityCells) m.set(`${c.dow}:${c.hour}`, c.events);
    return m;
  }, [activityCells]);

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{t("analytics.title")}</h2>
          <p className="text-xs text-muted mt-0.5">{t("analytics.subtitle")}</p>
        </div>

        <div className="inline-flex rounded-md border border-line bg-surface p-0.5 text-xs">
          {([7, 30, 90] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setDays(r)}
              className={cn(
                "px-3 py-1 rounded font-medium transition-colors",
                days === r ? "bg-sunken text-fg" : "text-muted hover:text-fg",
              )}
            >
              {t(`analytics.range${r}` as "analytics.range30")}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel p-5">
          <p className="text-xs text-muted">{t("analytics.tasksCompleted")}</p>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums">{summary?.completed ?? 0}</span>
            {completedDelta !== null && (
              <span className={cn("font-mono text-xs", completedDelta >= 0 ? "text-success" : "text-danger")}>
                {completedDelta >= 0 ? "+" : ""}
                {Math.round(completedDelta * 100)}%
              </span>
            )}
          </div>
        </div>

        <div className="glass-panel p-5">
          <p className="text-xs text-muted">{t("analytics.completionRate")}</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1.5">
            {onTimeRate === null ? "—" : formatPercent(onTimeRate, locale)}
          </p>
        </div>

        <div className="glass-panel p-5">
          <p className="text-xs text-muted">{t("analytics.activeDays")}</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1.5">
            {activeDays.length} <span className="text-xs text-muted font-normal">/ {days}</span>
          </p>
        </div>

        <div className="glass-panel p-5">
          <p className="text-xs text-muted">{t("analytics.avgHabitRate")}</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1.5">
            {avgHabitRate === null ? "—" : formatPercent(avgHabitRate, locale)}
          </p>
        </div>
      </div>

      {/* Task trend */}
      <section className="glass-panel p-5">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted mb-4">{t("analytics.taskTrend")}</h3>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyTasks}>
              <XAxis dataKey="day" tickFormatter={(v: string) => v.slice(5)} tick={{ fontSize: 11, fill: "rgb(var(--muted))" }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "rgb(var(--muted))" }} axisLine={false} tickLine={false} width={28} />
              <Tooltip
                contentStyle={{
                  background: "rgb(var(--elevated))",
                  border: "1px solid rgb(var(--border))",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Area type="monotone" dataKey="completed" name={t("tasks.statuses.completed")} stroke="rgb(var(--success))" fill="rgb(var(--success) / 0.16)" strokeWidth={2} />
              <Area type="monotone" dataKey="created" name={t("common.create")} stroke="rgb(var(--accent))" fill="rgb(var(--accent) / 0.08)" strokeWidth={1.5} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Monthly Finance */}
        <section className="glass-panel p-5">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted mb-4">{t("analytics.financeOverview")}</h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financeMonthly.map((m) => ({ ...m, label: m.month.slice(0, 7) }))}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "rgb(var(--muted))" }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  formatter={(v: number) => (hideAmounts ? "••••••" : formatMoney(v, currency, locale))}
                  contentStyle={{
                    background: "rgb(var(--elevated))",
                    border: "1px solid rgb(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="income" name={t("finance.income")} fill="rgb(var(--success))" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expense" name={t("finance.expense")} fill="rgb(var(--danger))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Goal Progress */}
        <section className="glass-panel p-5 space-y-4">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted">{t("analytics.goalProgress")}</h3>
          {goals.length === 0 ? (
            <p className="text-xs text-muted py-8 text-center">{t("analytics.noData")}</p>
          ) : (
            <ul className="space-y-3.5">
              {goals.slice(0, 6).map((g) => (
                <li key={g.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium truncate">{g.title}</span>
                    <span className="font-mono text-muted">{Math.round(Number(g.progress))}%</span>
                  </div>
                  <ProgressBar value={Number(g.progress)} tone={g.status === "completed" ? "success" : "accent"} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* NEXUS Knowledge & Learning Stats */}
      {nexusStats && (
        <section className="glass-panel p-5 space-y-3">
          <h3 className="text-xs font-medium uppercase tracking-wider text-violet">NEXUS · Tiến độ tri thức & học tập</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <p className="text-2xs text-muted">Bản đồ tri thức</p>
              <p className="text-xl font-semibold font-mono tabular-nums mt-0.5">{nexusStats.graphsCount}</p>
            </div>
            <div>
              <p className="text-2xs text-muted">Nút kiến thức</p>
              <p className="text-xl font-semibold font-mono tabular-nums mt-0.5 text-violet">{nexusStats.nodesCount}</p>
            </div>
            <div>
              <p className="text-2xs text-muted">Kết nối tri thức</p>
              <p className="text-xl font-semibold font-mono tabular-nums mt-0.5">{nexusStats.edgesCount}</p>
            </div>
            <div>
              <p className="text-2xs text-muted">Bước lộ trình hoàn thành</p>
              <p className="text-xl font-semibold font-mono tabular-nums mt-0.5 text-success">
                {nexusStats.stepsCompleted}/{nexusStats.stepsTotal}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Activity Heatmap (by Day of Week x Hour) */}
      <section className="glass-panel p-5">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted mb-4">{t("analytics.activityHeatmap")}</h3>
        {activityCells.length === 0 ? (
          <p className="text-xs text-muted py-6 text-center">{t("analytics.noData")}</p>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[540px] space-y-1">
              {[0, 1, 2, 3, 4, 5, 6].map((dow) => (
                <div key={dow} className="flex items-center gap-1">
                  <span className="w-8 font-mono text-2xs text-muted">{["CN", "T2", "T3", "T4", "T5", "T6", "T7"][dow]}</span>
                  <div className="flex-1 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1">
                    {Array.from({ length: 24 }).map((_, hour) => {
                      const val = heatMap.get(`${dow}:${hour}`) ?? 0;
                      const opacity = val === 0 ? 0.08 : 0.25 + (val / maxHeat) * 0.75;
                      return (
                        <div
                          key={hour}
                          title={`${hour}:00 — ${val}`}
                          className="h-4 rounded-[3px] bg-accent transition-opacity"
                          style={{ opacity }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </PageTransition>
  );
}
