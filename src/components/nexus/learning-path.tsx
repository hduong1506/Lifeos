"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Circle, ExternalLink, Loader2, Plus, Target, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { ProgressBar } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import {
  createLearningPath,
  createLearningStep,
  deleteLearningPath,
  deleteLearningStep,
  listLearningPaths,
  listLearningSteps,
  updateLearningPath,
  updateLearningStep,
} from "@/services/nexus";
import type { NexusNode, NexusStepStatus } from "@/types/nexus";
import type { Goal } from "@/types/models";
import { cn } from "@/lib/utils";

const STATUS_META: Record<NexusStepStatus, { label: string; color: "neutral" | "accent" | "success" }> = {
  not_started: { label: "Chưa bắt đầu", color: "neutral" },
  in_progress: { label: "Đang học", color: "accent" },
  completed: { label: "Hoàn thành", color: "success" },
};

interface LearningPathViewProps {
  graphId: string;
  nodes: NexusNode[];
  goals: Goal[];
  onJumpToNode: (nodeId: string) => void;
}

export function LearningPathView({ graphId, nodes, goals, onJumpToNode }: LearningPathViewProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newPathTitle, setNewPathTitle] = useState("");
  const [newPathGoal, setNewPathGoal] = useState("");

  const [stepTitle, setStepTitle] = useState("");
  const [stepObjective, setStepObjective] = useState("");
  const [stepPrereq, setStepPrereq] = useState("");
  const [stepNodeId, setStepNodeId] = useState("");

  const { data: paths = [] } = useQuery({
    queryKey: ["nexus-paths", graphId],
    queryFn: () => listLearningPaths(graphId),
    enabled: Boolean(graphId),
  });

  const activePath = paths.find((p) => p.id === selectedPathId) ?? paths[0] ?? null;

  const { data: steps = [] } = useQuery({
    queryKey: ["nexus-steps", activePath?.id],
    queryFn: () => listLearningSteps(activePath!.id),
    enabled: Boolean(activePath),
  });

  const createPathMut = useMutation({
    mutationFn: () =>
      createLearningPath({
        graph_id: graphId,
        title: newPathTitle.trim(),
        goal_id: newPathGoal || null,
      }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["nexus-paths", graphId] });
      setSelectedPathId(created.id);
      setNewPathTitle("");
      setNewPathGoal("");
      setCreateOpen(false);
      toast({ title: "Đã tạo lộ trình học", tone: "success" });
    },
  });

  const updatePathMut = useMutation({
    mutationFn: ({ id, goal_id }: { id: string; goal_id: string | null }) => updateLearningPath(id, { goal_id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nexus-paths", graphId] }),
  });

  const deletePathMut = useMutation({
    mutationFn: deleteLearningPath,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nexus-paths", graphId] });
      setSelectedPathId(null);
    },
  });

  const addStepMut = useMutation({
    mutationFn: () =>
      createLearningStep({
        path_id: activePath!.id,
        title: stepTitle.trim(),
        objective: stepObjective.trim() || null,
        prerequisite: stepPrereq.trim() || null,
        node_id: stepNodeId || null,
        position: steps.length,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nexus-steps", activePath?.id] });
      setStepTitle("");
      setStepObjective("");
      setStepPrereq("");
      setStepNodeId("");
    },
  });

  const updateStepMut = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateLearningStep>[1] }) =>
      updateLearningStep(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nexus-steps", activePath?.id] }),
  });

  const deleteStepMut = useMutation({
    mutationFn: deleteLearningStep,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nexus-steps", activePath?.id] }),
  });

  const moveStep = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= steps.length) return;
    const a = steps[idx]!;
    const b = steps[target]!;
    await Promise.all([
      updateStepMut.mutateAsync({ id: a.id, patch: { position: target } }),
      updateStepMut.mutateAsync({ id: b.id, patch: { position: idx } }),
    ]);
  };

  const completed = steps.filter((s) => s.status === "completed").length;
  const pct = steps.length > 0 ? Math.round((completed / steps.length) * 100) : 0;

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Paths list */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Lộ trình học ({paths.length})</h3>
            <Button variant="primary" size="xs" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Tạo lộ trình
            </Button>
          </div>

          {paths.length === 0 ? (
            <div className="glass-panel p-6 text-center text-xs text-muted space-y-2">
              <p>Chưa có lộ trình học nào trong bản đồ này.</p>
              <Button variant="secondary" size="xs" onClick={() => setCreateOpen(true)}>
                Tạo lộ trình đầu tiên
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {paths.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedPathId(p.id)}
                  className={cn(
                    "glass-panel p-4 cursor-pointer transition-all flex items-start justify-between gap-2",
                    activePath?.id === p.id ? "border-violet/60 ring-1 ring-violet/30" : "hover:border-line-strong",
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg truncate">{p.title}</p>
                    {p.goal_id && (
                      <p className="text-2xs text-accent mt-1 inline-flex items-center gap-1">
                        <Target className="h-3 w-3" />
                        {goals.find((g) => g.id === p.goal_id)?.title ?? "Mục tiêu liên kết"}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deletePathMut.mutate(p.id);
                    }}
                    className="text-muted hover:text-danger p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Right: Steps timeline */}
        <section className="lg:col-span-8 space-y-4">
          {!activePath ? (
            <div className="glass-panel p-10 text-center text-xs text-muted">
              Chọn hoặc tạo một lộ trình học để tổ chức các bước học tập gắn với nút tri thức.
            </div>
          ) : (
            <>
              <div className="glass-panel p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-fg">{activePath.title}</h2>
                    <p className="text-xs text-muted mt-0.5">
                      Hoàn thành {completed}/{steps.length} bước ({pct}%)
                    </p>
                  </div>
                  <div className="w-48">
                    <Select
                      value={activePath.goal_id ?? ""}
                      onChange={(e) => updatePathMut.mutate({ id: activePath.id, goal_id: e.target.value || null })}
                      className="h-8 text-xs"
                    >
                      <option value="">Liên kết Mục tiêu...</option>
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <ProgressBar value={pct} tone={pct === 100 ? "success" : "accent"} />
              </div>

              {/* Steps list */}
              <div className="space-y-2.5">
                {steps.map((s, idx) => {
                  const linkedNode = nodes.find((n) => n.id === s.node_id);
                  const nextStatus: NexusStepStatus =
                    s.status === "not_started" ? "in_progress" : s.status === "in_progress" ? "completed" : "not_started";
                  return (
                    <div key={s.id} className="glass-panel p-4 flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => updateStepMut.mutate({ id: s.id, patch: { status: nextStatus } })}
                        className={cn(
                          "mt-0.5 h-6 w-6 rounded-full border flex items-center justify-center shrink-0 transition-colors",
                          s.status === "completed"
                            ? "bg-success border-success text-white"
                            : s.status === "in_progress"
                              ? "bg-violet/15 border-violet text-violet"
                              : "border-line-strong text-muted hover:border-violet",
                        )}
                        title="Đổi trạng thái học"
                      >
                        {s.status === "completed" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : s.status === "in_progress" ? (
                          <Loader2 className="h-3 w-3" />
                        ) : (
                          <Circle className="h-2.5 w-2.5" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-2xs text-muted">#{idx + 1}</span>
                          <h4 className={cn("text-sm font-semibold", s.status === "completed" && "line-through text-muted")}>
                            {s.title}
                          </h4>
                          <Badge color={STATUS_META[s.status].color}>{STATUS_META[s.status].label}</Badge>
                        </div>
                        {s.objective && <p className="text-xs text-muted">{s.objective}</p>}
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-2xs text-muted">
                          {s.prerequisite && <span>Tiên quyết: {s.prerequisite}</span>}
                          {linkedNode && (
                            <button
                              type="button"
                              onClick={() => onJumpToNode(linkedNode.id)}
                              className="inline-flex items-center gap-1 text-violet hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Xem nút: {linkedNode.title}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button variant="ghost" size="icon" disabled={idx === 0} onClick={() => void moveStep(idx, -1)}>
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" disabled={idx === steps.length - 1} onClick={() => void moveStep(idx, 1)}>
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteStepMut.mutate(s.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add Step Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (stepTitle.trim()) addStepMut.mutate();
                }}
                className="glass-panel p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-fg">Thêm bước học mới</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Input
                    required
                    value={stepTitle}
                    onChange={(e) => setStepTitle(e.target.value)}
                    placeholder="Tên kiến thức (vd: Machine Learning)"
                  />
                  <Select value={stepNodeId} onChange={(e) => setStepNodeId(e.target.value)}>
                    <option value="">Liên kết nút trên bản đồ (tuỳ chọn)</option>
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Input
                    value={stepObjective}
                    onChange={(e) => setStepObjective(e.target.value)}
                    placeholder="Mục tiêu cần đạt..."
                  />
                  <Input
                    value={stepPrereq}
                    onChange={(e) => setStepPrereq(e.target.value)}
                    placeholder="Điều kiện tiên quyết..."
                  />
                </div>
                <Button type="submit" variant="primary" size="sm" loading={addStepMut.isPending}>
                  <Plus className="h-3.5 w-3.5" />
                  Thêm bước
                </Button>
              </form>
            </>
          )}
        </section>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo lộ trình học mới"
        size="sm"
        footer={
          <Button
            variant="primary"
            size="sm"
            disabled={!newPathTitle.trim()}
            loading={createPathMut.isPending}
            onClick={() => createPathMut.mutate()}
          >
            Tạo lộ trình
          </Button>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Tên lộ trình</Label>
            <Input
              value={newPathTitle}
              onChange={(e) => setNewPathTitle(e.target.value)}
              placeholder="Ví dụ: Trí tuệ nhân tạo từ cơ bản"
            />
          </div>
          <div>
            <Label>Liên kết với Mục tiêu LIFEOS (tuỳ chọn)</Label>
            <Select value={newPathGoal} onChange={(e) => setNewPathGoal(e.target.value)}>
              <option value="">Không liên kết</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Modal>
    </div>
  );
}
