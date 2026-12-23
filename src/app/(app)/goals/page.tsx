"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, Target, Trash2 } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import {
  createGoal,
  createMilestone,
  deleteGoal,
  deleteMilestone,
  listGoalProgressLogs,
  listGoals,
  listMilestones,
  toggleMilestone,
  updateGoal,
} from "@/services/goals";
import { cn } from "@/lib/utils";
import type { Goal, GoalHorizon, GoalStatus, Priority } from "@/types/models";

function GoalsInner() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();

  const [horizonFilter, setHorizonFilter] = useState<"all" | GoalHorizon>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [newMilestone, setNewMilestone] = useState("");

  const { data: goals = [], isLoading } = useQuery({ queryKey: ["goals"], queryFn: listGoals });
  const selected = goals.find((g) => g.id === selectedId) ?? goals[0] ?? null;

  const { data: milestones = [] } = useQuery({
    queryKey: ["goal-milestones", selected?.id],
    queryFn: () => listMilestones(selected!.id),
    enabled: Boolean(selected),
  });
  const { data: progressLogs = [] } = useQuery({
    queryKey: ["goal-logs", selected?.id],
    queryFn: () => listGoalProgressLogs(selected!.id),
    enabled: Boolean(selected),
  });

  useEffect(() => {
    if (params.get("new") === "1") {
      setEditing(null);
      setModalOpen(true);
      router.replace("/goals");
    } else if (params.get("goal")) {
      setSelectedId(params.get("goal"));
    }
  }, [params, router]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["goals"] });
    qc.invalidateQueries({ queryKey: ["goal-milestones"] });
    qc.invalidateQueries({ queryKey: ["goal-logs"] });
  };

  const saveMut = useMutation({
    mutationFn: (d: {
      id?: string;
      title: string;
      description: string | null;
      horizon: GoalHorizon;
      priority: Priority;
      status: GoalStatus;
      progress_mode: "milestones" | "manual";
      progress: number;
      target_date: string | null;
    }) => (d.id ? updateGoal(d.id, d) : createGoal(d)),
    onSuccess: (g) => {
      invalidate();
      setSelectedId(g.id);
      setModalOpen(false);
      toast({ title: t("common.saved"), tone: "success" });
    },
  });

  const delMut = useMutation({
    mutationFn: deleteGoal,
    onSuccess: () => {
      invalidate();
      setDeleting(null);
      setSelectedId(null);
    },
  });

  const addMs = useMutation({
    mutationFn: () => createMilestone({ goal_id: selected!.id, title: newMilestone.trim() }),
    onSuccess: () => {
      invalidate();
      setNewMilestone("");
    },
  });

  const toggleMs = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => toggleMilestone(id, done),
    onSuccess: invalidate,
  });

  const delMs = useMutation({
    mutationFn: deleteMilestone,
    onSuccess: invalidate,
  });

  const manualProgressMut = useMutation({
    mutationFn: (progress: number) => updateGoal(selected!.id, { progress }),
    onSuccess: invalidate,
  });

  const filtered = goals.filter((g) => horizonFilter === "all" || g.horizon === horizonFilter);

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-line bg-surface p-0.5 text-xs">
          {(
            [
              ["all", t("common.all")],
              ["short", t("goals.shortTerm")],
              ["long", t("goals.longTerm")],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setHorizonFilter(val)}
              className={cn(
                "px-3 py-1 rounded font-medium transition-colors",
                horizonFilter === val ? "bg-sunken text-fg" : "text-muted hover:text-fg",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          {t("goals.newGoal")}
        </Button>
      </div>

      {isLoading ? (
        <SkeletonList rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Target className="h-7 w-7" />}
          title={t("goals.empty")}
          action={
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {t("goals.newGoal")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <div className="lg:col-span-2 space-y-2.5">
            {filtered.map((g) => (
              <div
                key={g.id}
                onClick={() => setSelectedId(g.id)}
                className={cn(
                  "bg-surface border rounded-xl p-4 cursor-pointer transition-colors space-y-2.5",
                  selected?.id === g.id ? "border-accent" : "border-line hover:border-line-strong",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-fg leading-snug">{g.title}</h3>
                  <Badge color={g.status === "completed" ? "success" : "neutral"}>
                    {t(`goals.statuses.${g.status}` as "goals.statuses.active")}
                  </Badge>
                </div>
                <div className="flex items-center gap-3">
                  <ProgressBar value={Number(g.progress)} tone={g.status === "completed" ? "success" : "accent"} />
                  <span className="font-mono text-xs text-muted w-10 text-right">{Math.round(Number(g.progress))}%</span>
                </div>
                <div className="flex items-center justify-between text-2xs font-mono text-muted">
                  <span>{g.horizon === "short" ? t("goals.shortTerm") : t("goals.longTerm")}</span>
                  {g.target_date && <span>→ {g.target_date}</span>}
                </div>
              </div>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-3 glass-panel p-6 space-y-6 h-fit">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge color="accent">{selected.horizon === "short" ? t("goals.shortTerm") : t("goals.longTerm")}</Badge>
                    <Badge color="neutral">{t(`goals.statuses.${selected.status}` as "goals.statuses.active")}</Badge>
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight">{selected.title}</h2>
                  {selected.description && <p className="text-sm text-muted mt-1.5 leading-relaxed">{selected.description}</p>}
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setEditing(selected);
                      setModalOpen(true);
                    }}
                  >
                    {t("common.edit")}
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => setDeleting(selected)}>
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              </div>

              {selected.progress_mode === "manual" && (
                <div className="space-y-2 pt-3 border-t border-line">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted">Cập nhật tiến độ thủ công</span>
                    <span className="font-mono font-medium">{Math.round(Number(selected.progress))}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(Number(selected.progress))}
                    onChange={(e) => manualProgressMut.mutate(Number(e.target.value))}
                    className="w-full accent-accent"
                  />
                </div>
              )}

              {/* Milestones */}
              <div className="space-y-3 pt-4 border-t border-line">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{t("goals.milestones")}</h3>
                <ul className="space-y-2">
                  {milestones.map((m) => (
                    <li key={m.id} className="flex items-center gap-2.5 text-sm group">
                      <button
                        type="button"
                        onClick={() => toggleMs.mutate({ id: m.id, done: !m.done })}
                        className={cn(
                          "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                          m.done ? "bg-success border-success text-white" : "border-line-strong hover:border-accent",
                        )}
                      >
                        {m.done && <Check className="h-3 w-3" />}
                      </button>
                      <span className={cn("flex-1", m.done && "line-through text-muted")}>{m.title}</span>
                      <button
                        type="button"
                        onClick={() => delMs.mutate(m.id)}
                        className="opacity-0 group-hover:opacity-100 text-muted hover:text-danger transition-opacity"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newMilestone.trim()) addMs.mutate();
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={newMilestone}
                    onChange={(e) => setNewMilestone(e.target.value)}
                    placeholder={t("goals.addMilestone")}
                    className="h-8"
                  />
                  <Button type="submit" size="sm" variant="secondary" loading={addMs.isPending}>
                    {t("common.add")}
                  </Button>
                </form>
              </div>

              {/* Progress History Chart */}
              <div className="space-y-2 pt-4 border-t border-line">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{t("goals.progressHistory")}</h3>
                {progressLogs.length < 2 ? (
                  <p className="text-xs text-muted py-4">Biểu đồ sẽ hiển thị khi có ít nhất 2 mốc cập nhật tiến độ.</p>
                ) : (
                  <div className="h-40 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={progressLogs.map((l) => ({ date: l.created_at.slice(0, 10), progress: Number(l.progress) }))}
                      >
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "rgb(var(--muted))" }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "rgb(var(--muted))" }} axisLine={false} tickLine={false} width={32} />
                        <Tooltip
                          contentStyle={{
                            background: "rgb(var(--elevated))",
                            border: "1px solid rgb(var(--border))",
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                        />
                        <Line type="monotone" dataKey="progress" stroke="rgb(var(--accent))" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <GoalFormModal
        open={modalOpen}
        goal={editing}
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

function GoalFormModal({
  open,
  goal,
  onClose,
  onSave,
  loading,
}: {
  open: boolean;
  goal: Goal | null;
  onClose: () => void;
  onSave: (d: {
    id?: string;
    title: string;
    description: string | null;
    horizon: GoalHorizon;
    priority: Priority;
    status: GoalStatus;
    progress_mode: "milestones" | "manual";
    progress: number;
    target_date: string | null;
  }) => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [horizon, setHorizon] = useState<GoalHorizon>("short");
  const [priority, setPriority] = useState<Priority>(2);
  const [status, setStatus] = useState<GoalStatus>("active");
  const [mode, setMode] = useState<"milestones" | "manual">("milestones");
  const [targetDate, setTargetDate] = useState("");

  useEffect(() => {
    if (!open) return;
    setTitle(goal?.title ?? "");
    setDescription(goal?.description ?? "");
    setHorizon(goal?.horizon ?? "short");
    setPriority(goal?.priority ?? 2);
    setStatus(goal?.status ?? "active");
    setMode(goal?.progress_mode ?? "milestones");
    setTargetDate(goal?.target_date ?? "");
  }, [open, goal]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      id: goal?.id,
      title: title.trim(),
      description: description.trim() || null,
      horizon,
      priority,
      status,
      progress_mode: mode,
      progress: Number(goal?.progress ?? 0),
      target_date: targetDate || null,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={goal ? t("common.edit") : t("goals.newGoal")}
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
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <Label>{t("common.description")}</Label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <Label>Kỳ hạn</Label>
            <Select value={horizon} onChange={(e) => setHorizon(e.target.value as GoalHorizon)}>
              <option value="short">{t("goals.shortTerm")}</option>
              <option value="long">{t("goals.longTerm")}</option>
            </Select>
          </div>
          <div>
            <Label>{t("common.status")}</Label>
            <Select value={status} onChange={(e) => setStatus(e.target.value as GoalStatus)}>
              {(["active", "paused", "completed", "abandoned"] as GoalStatus[]).map((s) => (
                <option key={s} value={s}>
                  {t(`goals.statuses.${s}` as "goals.statuses.active")}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{t("tasks.dueDate")}</Label>
            <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
        </div>
        <div>
          <Label>{t("goals.progressMode")}</Label>
          <Select value={mode} onChange={(e) => setMode(e.target.value as "milestones" | "manual")}>
            <option value="milestones">{t("goals.modeMilestones")}</option>
            <option value="manual">{t("goals.modeManual")}</option>
          </Select>
        </div>
      </form>
    </Modal>
  );
}

export default function GoalsPage() {
  return (
    <Suspense>
      <GoalsInner />
    </Suspense>
  );
}
