"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { subDays } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Network,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ProgressBar } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { AnimatedCounter } from "@/components/ui/animated-counter";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import { useProfile, useSettings, useUpdateSettings } from "@/hooks/use-account";
import { listTasks, updateTask } from "@/services/tasks";
import { listGoals } from "@/services/goals";
import { listHabits, listHabitLogs, upsertHabitLog } from "@/services/habits";
import { listEvents } from "@/services/events";
import { listActivityLogs } from "@/services/account";
import { statsTasksDaily } from "@/services/analytics";
import { browserTimeZone, dayPeriod, dayRange, dueState, formatDate, humanDue, relativeTime, toDateKey, todayKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ACTION_LABEL_VI, ENTITY_LABEL_VI } from "@/lib/palette";
import type { DashboardLayout, WidgetConfig, WidgetId } from "@/types/models";

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: "tasks_summary", visible: true, span: 2 },
  { id: "quick_actions", visible: true, span: 1 },
  { id: "upcoming", visible: true, span: 2 },
  { id: "schedule", visible: true, span: 1 },
  { id: "habits", visible: true, span: 1 },
  { id: "goals", visible: true, span: 1 },
  { id: "activity", visible: true, span: 1 },
  { id: "progress", visible: true, span: 3 },
];

export default function OverviewPage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: profile } = useProfile();
  const { data: settings } = useSettings();
  const updateSettings = useUpdateSettings();
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const today = useMemo(() => new Date(), []);
  const todayStr = todayKey();
  const { start: dayStart, end: dayEnd } = useMemo(() => dayRange(today), [today]);
  const from14 = useMemo(() => toDateKey(subDays(today, 13)), [today]);
  const tz = profile?.timezone || browserTimeZone();

  const { data: tasks = [], isLoading: loadingTasks } = useQuery({ queryKey: ["tasks"], queryFn: () => listTasks() });
  const { data: goals = [] } = useQuery({ queryKey: ["goals"], queryFn: listGoals });
  const { data: habits = [] } = useQuery({ queryKey: ["habits"], queryFn: () => listHabits() });
  const { data: habitLogs = [] } = useQuery({
    queryKey: ["habit-logs", todayStr],
    queryFn: () => listHabitLogs(todayStr, todayStr),
  });
  const { data: todayEvents = [] } = useQuery({
    queryKey: ["events", "today", todayStr],
    queryFn: () => listEvents(dayStart.toISOString(), dayEnd.toISOString()),
  });
  const { data: activity = [] } = useQuery({ queryKey: ["activity"], queryFn: () => listActivityLogs(10) });
  const { data: dailyStats = [] } = useQuery({
    queryKey: ["stats-tasks-daily", from14, todayStr, tz],
    queryFn: () => statsTasksDaily(from14, todayStr, tz),
  });

  const completeTask = useMutation({
    mutationFn: (id: string) => updateTask(id, { status: "completed" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["stats-tasks-daily"] });
      toast({ title: t("tasks.completedUndo"), tone: "success" });
    },
  });

  const toggleHabit = useMutation({
    mutationFn: ({ habitId, nextCount }: { habitId: string; nextCount: number }) =>
      upsertHabitLog(habitId, todayStr, nextCount),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habit-logs"] }),
  });

  const layout: Required<DashboardLayout> = useMemo(() => {
    const saved = settings?.dashboard_layout;
    const savedWidgets = Array.isArray(saved?.widgets) && saved.widgets.length > 0 ? saved.widgets : DEFAULT_WIDGETS;
    return {
      columns: saved?.columns === 2 ? 2 : 3,
      widgets: savedWidgets,
    };
  }, [settings]);

  const saveLayout = (next: DashboardLayout) => {
    updateSettings.mutate({ dashboard_layout: next });
  };

  const toggleWidget = (id: WidgetId) => {
    const next = layout.widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    saveLayout({ ...layout, widgets: next });
  };

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= layout.widgets.length) return;
    const copy = [...layout.widgets];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item!);
    saveLayout({ ...layout, widgets: copy });
  };

  const topTasks = tasks.filter((x) => !x.parent_id);
  const openTasks = topTasks.filter((x) => x.status !== "completed" && x.status !== "archived");
  const inProgressCount = openTasks.filter((x) => x.status === "in_progress").length;
  const completedCount = topTasks.filter((x) => x.status === "completed").length;
  const overdueCount = openTasks.filter((x) => dueState(x.due_at) === "overdue").length;

  const upcomingTasks = openTasks
    .filter((x) => x.due_at)
    .sort((a, b) => (a.due_at! < b.due_at! ? -1 : 1))
    .slice(0, 6);

  const activeGoals = goals.filter((g) => g.status === "active").slice(0, 4);
  const todayDow = today.getDay();
  const todayHabits = habits.filter((h) => h.schedule_days.includes(todayDow));
  const logByHabit = new Map(habitLogs.map((l) => [l.habit_id, l.count]));

  const greetingKey = `greeting.${dayPeriod(today)}` as "greeting.morning";
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? "";

  const renderWidget = (w: WidgetConfig) => {
    const spanClass =
      layout.columns === 2
        ? w.span >= 2
          ? "lg:col-span-2"
          : "lg:col-span-1"
        : w.span === 3
          ? "lg:col-span-3"
          : w.span === 2
            ? "lg:col-span-2"
            : "lg:col-span-1";

    switch (w.id) {
      case "tasks_summary":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{t("overview.widgets.tasks_summary")}</h2>
              <Link href="/tasks" className="text-xs text-accent hover:underline">
                {t("common.viewAll")}
              </Link>
            </div>
            {loadingTasks ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 divide-x divide-line/60">
                <div className="first:pl-0 pl-3">
                  <p className="text-2xs text-muted">{t("tasks.statuses.todo")}</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums mt-1">
                    <AnimatedCounter value={openTasks.length} />
                  </p>
                </div>
                <div className="pl-3">
                  <p className="text-2xs text-muted">{t("tasks.statuses.in_progress")}</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-accent">
                    <AnimatedCounter value={inProgressCount} />
                  </p>
                </div>
                <div className="pl-3">
                  <p className="text-2xs text-muted">{t("tasks.statuses.completed")}</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-success">
                    <AnimatedCounter value={completedCount} />
                  </p>
                </div>
                <div className="pl-3">
                  <p className="text-2xs text-muted">Quá hạn</p>
                  <p className={cn("text-2xl font-semibold font-mono tabular-nums mt-1", overdueCount > 0 ? "text-danger" : "text-muted")}>
                    <AnimatedCounter value={overdueCount} />
                  </p>
                </div>
              </div>
            )}
          </section>
        );

      case "quick_actions":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mb-3.5">{t("overview.widgets.quick_actions")}</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/nexus"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-violet/12 hover:bg-violet/20 border border-violet/30 text-xs font-semibold text-violet transition-all active:scale-[0.97]"
              >
                <Network className="h-4 w-4 shrink-0" />
                NEXUS Tri thức
              </Link>
              <Link
                href="/quiz"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-accent/12 hover:bg-accent/20 border border-accent/25 text-xs font-semibold text-accent transition-all active:scale-[0.97]"
              >
                <FileCheck2 className="h-4 w-4 shrink-0" />
                Trắc nghiệm Word
              </Link>
              <Link
                href="/tasks?new=1"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-sunken/55 hover:bg-sunken border border-line/70 text-xs font-medium transition-all active:scale-[0.97]"
              >
                <CheckSquare className="h-4 w-4 text-accent shrink-0" />
                {t("tasks.newTask")}
              </Link>
              <Link
                href="/notes?new=1"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-sunken/55 hover:bg-sunken border border-line/70 text-xs font-medium transition-all active:scale-[0.97]"
              >
                <FileText className="h-4 w-4 text-accent shrink-0" />
                {t("notes.newNote")}
              </Link>
            </div>
          </section>
        );

      case "upcoming":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{t("overview.widgets.upcoming")}</h2>
              <Link href="/tasks" className="text-xs text-accent hover:underline">
                {t("common.viewAll")}
              </Link>
            </div>
            {upcomingTasks.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
            ) : (
              <ul className="divide-y divide-line/60">
                {upcomingTasks.map((task) => {
                  const state = dueState(task.due_at);
                  return (
                    <li key={task.id} className="flex items-center gap-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => completeTask.mutate(task.id)}
                        className="h-4 w-4 rounded border border-line-strong hover:border-accent flex items-center justify-center shrink-0 transition-colors"
                        aria-label={t("tasks.statuses.completed")}
                      />
                      <Link href={`/tasks?task=${task.id}`} className="flex-1 text-sm text-fg hover:text-accent truncate">
                        {task.title}
                      </Link>
                      {task.due_at && (
                        <span
                          className={cn(
                            "text-2xs font-mono shrink-0",
                            state === "overdue" ? "text-danger" : state === "today" ? "text-accent" : "text-muted",
                          )}
                        >
                          {humanDue(task.due_at, task.due_all_day, locale, {
                            today: t("common.today"),
                            tomorrow: t("common.tomorrow"),
                            yesterday: t("common.yesterday"),
                          })}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );

      case "schedule":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{t("overview.widgets.schedule")}</h2>
              <Link href="/calendar" className="text-xs text-accent hover:underline">
                {t("common.viewAll")}
              </Link>
            </div>
            {todayEvents.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
            ) : (
              <ul className="space-y-2.5">
                {todayEvents.slice(0, 5).map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 text-sm">
                    <span className="font-mono text-2xs text-muted w-12 pt-0.5 shrink-0">
                      {ev.all_day ? t("calendar.allDay") : formatDate(ev.start_at, "HH:mm", locale)}
                    </span>
                    <div className="flex-1 min-w-0 border-l-2 border-accent/60 pl-2.5">
                      <p className="font-medium text-fg truncate">{ev.title}</p>
                      {ev.location && <p className="text-2xs text-muted truncate">{ev.location}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case "habits":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{t("overview.widgets.habits")}</h2>
              <Link href="/habits" className="text-xs text-accent hover:underline">
                {t("common.viewAll")}
              </Link>
            </div>
            {todayHabits.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
            ) : (
              <ul className="space-y-2">
                {todayHabits.map((h) => {
                  const count = logByHabit.get(h.id) ?? 0;
                  const done = count >= h.target_per_day;
                  return (
                    <li key={h.id} className="flex items-center justify-between gap-2 py-1">
                      <button
                        type="button"
                        onClick={() => toggleHabit.mutate({ habitId: h.id, nextCount: done ? 0 : h.target_per_day })}
                        className="flex items-center gap-2.5 text-sm text-left flex-1 min-w-0"
                      >
                        <span
                          className={cn(
                            "h-4 w-4 rounded flex items-center justify-center border transition-colors shrink-0",
                            done ? "bg-success border-success text-white" : "border-line-strong hover:border-accent",
                          )}
                        >
                          {done && <Check className="h-3 w-3" />}
                        </span>
                        <span className={cn("truncate", done && "line-through text-muted")}>{h.name}</span>
                      </button>
                      <span className="font-mono text-2xs text-muted">
                        {count}/{h.target_per_day}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );

      case "goals":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{t("overview.widgets.goals")}</h2>
              <Link href="/goals" className="text-xs text-accent hover:underline">
                {t("common.viewAll")}
              </Link>
            </div>
            {activeGoals.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
            ) : (
              <ul className="space-y-3.5">
                {activeGoals.map((g) => (
                  <li key={g.id}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <Link href={`/goals?goal=${g.id}`} className="font-medium text-fg hover:text-accent truncate">
                        {g.title}
                      </Link>
                      <span className="font-mono text-2xs text-muted ml-2">{Math.round(Number(g.progress))}%</span>
                    </div>
                    <ProgressBar value={Number(g.progress)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case "activity":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <h2 className="text-xs font-medium uppercase tracking-wider text-muted mb-3">{t("overview.widgets.activity")}</h2>
            {activity.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
            ) : (
              <ul className="space-y-2.5">
                {activity.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-fg truncate">
                      <span className="text-2xs font-medium text-accent mr-1.5">
                        {ACTION_LABEL_VI[a.action] ?? a.action}
                      </span>
                      {a.summary || ENTITY_LABEL_VI[a.entity_type] || a.entity_type}
                    </span>
                    <span className="font-mono text-2xs text-subtle shrink-0">{relativeTime(a.created_at, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case "progress":
        return (
          <section key={w.id} className={cn("glass-panel p-6", spanClass)}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{t("overview.widgets.progress")}</h2>
              <Link href="/analytics" className="text-xs text-accent hover:underline">
                {t("nav.analytics")}
              </Link>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyStats} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <XAxis
                    dataKey="day"
                    tickFormatter={(v: string) => v.slice(5)}
                    tick={{ fontSize: 11, fill: "rgb(var(--muted))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "rgb(var(--elevated))",
                      border: "1px solid rgb(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name={t("tasks.statuses.completed")}
                    stroke="rgb(var(--success))"
                    fill="rgb(var(--success) / 0.14)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="created"
                    name={t("common.create")}
                    stroke="rgb(var(--accent))"
                    fill="rgb(var(--accent) / 0.08)"
                    strokeWidth={1.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">
            {formatDate(today, "EEEE, d MMMM yyyy", locale)}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg mt-1">
            {t(greetingKey)}
            {firstName ? `, ${firstName}` : ""}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setCustomizeOpen(true)}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t("overview.customize")}
          </Button>
          <Link href="/tasks?new=1">
            <Button variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              {t("tasks.newTask")}
            </Button>
          </Link>
        </div>
      </div>

      <div className={cn("grid grid-cols-1 gap-4", layout.columns === 2 ? "lg:grid-cols-2" : "lg:grid-cols-3")}>
        {layout.widgets.filter((w) => w.visible).map(renderWidget)}
      </div>

      <Modal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title={t("overview.customize")}
        size="md"
        footer={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => saveLayout({ columns: 3, widgets: DEFAULT_WIDGETS })}
          >
            {t("overview.resetLayout")}
          </Button>
        }
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-fg">{t("overview.columns")}</span>
            <div className="flex gap-1.5">
              {([2, 3] as const).map((cols) => (
                <Button
                  key={cols}
                  size="xs"
                  variant={layout.columns === cols ? "primary" : "secondary"}
                  onClick={() => saveLayout({ ...layout, columns: cols })}
                >
                  {cols}
                </Button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-line border border-line rounded-lg">
            {layout.widgets.map((w, idx) => (
              <li key={w.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                <span className={cn(!w.visible && "text-muted line-through")}>
                  {t(`overview.widgets.${w.id}` as "overview.widgets.tasks_summary")}
                </span>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => moveWidget(idx, -1)} disabled={idx === 0}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => moveWidget(idx, 1)}
                    disabled={idx === layout.widgets.length - 1}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => toggleWidget(w.id)}>
                    {w.visible ? <Eye className="h-3.5 w-3.5 text-accent" /> : <EyeOff className="h-3.5 w-3.5 text-muted" />}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Modal>
    </PageTransition>
  );
}
