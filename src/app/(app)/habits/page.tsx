"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { subDays } from "date-fns";
import { Check, Flame, Plus, Repeat, Trash2 } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import { messages } from "@/i18n/messages";
import {
  computeHabitMetrics,
  createHabit,
  deleteHabit,
  listHabitLogs,
  listHabits,
  updateHabit,
  upsertHabitLog,
} from "@/services/habits";
import { eachDay, formatDate, toDateKey } from "@/lib/dates";
import { formatPercent } from "@/lib/format";
import { PALETTE_DOT, PALETTE_LABEL_VI } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { PALETTE_COLORS, type Habit, type PaletteColor } from "@/types/models";

function HabitsInner() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [deleting, setDeleting] = useState<Habit | null>(null);

  const today = useMemo(() => new Date(), []);
  const last7 = useMemo(() => eachDay(subDays(today, 6), today), [today]);
  const last30 = useMemo(() => eachDay(subDays(today, 29), today), [today]);
  const from365 = useMemo(() => toDateKey(subDays(today, 364)), [today]);
  const todayStr = useMemo(() => toDateKey(today), [today]);

  const { data: habits = [], isLoading } = useQuery({ queryKey: ["habits"], queryFn: () => listHabits() });
  const { data: logs = [] } = useQuery({
    queryKey: ["habit-logs", from365, todayStr],
    queryFn: () => listHabitLogs(from365, todayStr),
  });

  useEffect(() => {
    if (params.get("new") === "1") {
      setEditing(null);
      setModalOpen(true);
      router.replace("/habits");
    }
  }, [params, router]);

  const logMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of logs) m.set(`${l.habit_id}:${l.log_date}`, l.count);
    return m;
  }, [logs]);

  const toggleMut = useMutation({
    mutationFn: ({ habitId, date, count }: { habitId: string; date: string; count: number }) =>
      upsertHabitLog(habitId, date, count),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habit-logs"] }),
  });

  const saveMut = useMutation({
    mutationFn: (d: { id?: string; name: string; color: PaletteColor; schedule_days: number[]; target_per_day: number }) =>
      d.id ? updateHabit(d.id, d) : createHabit(d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["habits"] });
      setModalOpen(false);
      toast({ title: t("common.saved"), tone: "success" });
    },
  });

  const delMut = useMutation({
    mutationFn: deleteHabit,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["habits"] });
      setDeleting(null);
    },
  });

  // Real daily completion chart across last 30 days
  const consistencyChart = useMemo(() => {
    return last30.map((day) => {
      const key = toDateKey(day);
      const dow = day.getDay();
      let scheduled = 0;
      let done = 0;
      for (const h of habits) {
        if (key < h.start_date || !h.schedule_days.includes(dow)) continue;
        scheduled += 1;
        if ((logMap.get(`${h.id}:${key}`) ?? 0) >= h.target_per_day) done += 1;
      }
      return {
        day: key.slice(5),
        rate: scheduled > 0 ? Math.round((done / scheduled) * 100) : 0,
      };
    });
  }, [habits, logMap, last30]);

  return (
    <PageTransition className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">{t("habits.title")}</h2>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          {t("habits.newHabit")}
        </Button>
      </div>

      {isLoading ? (
        <SkeletonList rows={4} />
      ) : habits.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-7 w-7" />}
          title={t("habits.empty")}
          action={
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {t("habits.newHabit")}
            </Button>
          }
        />
      ) : (
        <>
          {/* 7-day check-in matrix */}
          <div className="glass-panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-2xs font-mono uppercase text-muted">
                  <th className="text-left px-4 py-3 font-medium">{t("habits.title")}</th>
                  {last7.map((d) => (
                    <th key={toDateKey(d)} className="px-2 py-3 text-center font-medium w-14">
                      <div>{formatDate(d, "EEE", locale)}</div>
                      <div className="text-fg">{formatDate(d, "dd", locale)}</div>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right font-medium">{t("habits.streak")}</th>
                  <th className="px-3 py-3 text-right font-medium hidden sm:table-cell">30d</th>
                  <th className="w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {habits.map((h) => {
                  const metrics = computeHabitMetrics(h, logs, today);
                  return (
                    <tr key={h.id} className="hover:bg-sunken/30 transition-colors">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(h);
                            setModalOpen(true);
                          }}
                          className="flex items-center gap-2.5 text-left font-medium text-fg hover:text-accent"
                        >
                          <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", PALETTE_DOT[h.color])} />
                          <span>{h.name}</span>
                        </button>
                      </td>
                      {last7.map((d) => {
                        const dateKey = toDateKey(d);
                        const scheduled = h.schedule_days.includes(d.getDay());
                        const count = logMap.get(`${h.id}:${dateKey}`) ?? 0;
                        const done = count >= h.target_per_day;
                        return (
                          <td key={dateKey} className="px-2 py-2.5 text-center">
                            <button
                              type="button"
                              disabled={!scheduled}
                              onClick={() => {
                                const next = count >= h.target_per_day ? 0 : count + 1;
                                toggleMut.mutate({ habitId: h.id, date: dateKey, count: next });
                              }}
                              className={cn(
                                "h-7 w-7 rounded-md mx-auto flex items-center justify-center border transition-all text-2xs font-mono",
                                !scheduled && "opacity-25 cursor-not-allowed border-dashed border-line",
                                scheduled &&
                                  (done
                                    ? "bg-success border-success text-white"
                                    : count > 0
                                      ? "bg-accent/20 border-accent text-accent"
                                      : "bg-bg border-line hover:border-line-strong text-muted"),
                              )}
                            >
                              {done ? <Check className="h-3.5 w-3.5" /> : count > 0 ? count : ""}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-right font-mono text-xs">
                        <span className="inline-flex items-center gap-1 text-fg">
                          <Flame className={cn("h-3.5 w-3.5", metrics.currentStreak > 0 ? "text-accent" : "text-subtle")} />
                          {metrics.currentStreak}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-muted hidden sm:table-cell">
                        {formatPercent(metrics.consistency30, locale)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleting(h)}
                          className="p-1 text-muted hover:text-danger"
                          aria-label={t("common.delete")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 30-day consistency chart */}
          <section className="glass-panel p-5">
            <h3 className="text-xs font-medium uppercase tracking-wider text-muted mb-4">{t("habits.consistency")}</h3>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={consistencyChart}>
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: "rgb(var(--muted))" }} axisLine={false} tickLine={false} interval={4} />
                  <Tooltip
                    formatter={(v: number) => [`${v}%`, t("habits.consistency")]}
                    contentStyle={{
                      background: "rgb(var(--elevated))",
                      border: "1px solid rgb(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="rate" fill="rgb(var(--accent))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}

      <HabitFormModal
        open={modalOpen}
        habit={editing}
        onClose={() => setModalOpen(false)}
        onSave={(d) => saveMut.mutate(d)}
        loading={saveMut.isPending}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && delMut.mutate(deleting.id)}
        title={t("common.confirmDeleteTitle")}
        description={t("common.confirmDeleteDesc")}
        loading={delMut.isPending}
      />
    </PageTransition>
  );
}

function HabitFormModal({
  open,
  habit,
  onClose,
  onSave,
  loading,
}: {
  open: boolean;
  habit: Habit | null;
  onClose: () => void;
  onSave: (d: { id?: string; name: string; color: PaletteColor; schedule_days: number[]; target_per_day: number }) => void;
  loading: boolean;
}) {
  const { t, locale } = useI18n();
  const dayLabels = messages[locale].habits.daysShort;
  const [name, setName] = useState("");
  const [color, setColor] = useState<PaletteColor>("accent");
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [target, setTarget] = useState(1);

  useEffect(() => {
    if (!open) return;
    setName(habit?.name ?? "");
    setColor(habit?.color ?? "accent");
    setDays(habit?.schedule_days ?? [0, 1, 2, 3, 4, 5, 6]);
    setTarget(habit?.target_per_day ?? 1);
  }, [open, habit]);

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? (prev.length > 1 ? prev.filter((x) => x !== d) : prev) : [...prev, d].sort()));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ id: habit?.id, name: name.trim(), color, schedule_days: days, target_per_day: target });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={habit ? t("common.edit") : t("habits.newHabit")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" size="sm" onClick={submit} loading={loading}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>{t("common.title")}</Label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Đọc sách 20 phút..." />
        </div>
        <div>
          <Label>{t("habits.schedule")}</Label>
          <div className="flex gap-1.5">
            {dayLabels.map((lbl, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => toggleDay(idx)}
                className={cn(
                  "flex-1 h-8 rounded text-xs font-medium border transition-colors",
                  days.includes(idx) ? "bg-fg text-bg border-fg" : "bg-surface text-muted border-line",
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("habits.targetPerDay")}</Label>
            <Input type="number" min={1} max={50} value={target} onChange={(e) => setTarget(Math.max(1, Number(e.target.value)))} />
          </div>
          <div>
            <Label>Màu sắc</Label>
            <Select value={color} onChange={(e) => setColor(e.target.value as PaletteColor)}>
              {PALETTE_COLORS.map((c) => (
                <option key={c} value={c}>
                  {PALETTE_LABEL_VI[c]}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function HabitsPage() {
  return (
    <Suspense>
      <HabitsInner />
    </Suspense>
  );
}
