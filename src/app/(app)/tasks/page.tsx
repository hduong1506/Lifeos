"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Check,
  Columns3,
  GripVertical,
  List,
  Plus,
  Repeat,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import {
  createCategory,
  createTask,
  deleteCategory,
  deleteTask,
  listCategories,
  listProjects,
  listTasks,
  updateTask,
  type TaskInput,
} from "@/services/tasks";
import { allDayDeadline, combineDateTime, dueState, humanDue, timeOf, toDateKey } from "@/lib/dates";
import { between, cn, normalizeTag, uid } from "@/lib/utils";
import { PALETTE_DOT, PALETTE_LABEL_VI } from "@/lib/palette";
import {
  BOARD_STATUSES,
  PALETTE_COLORS,
  TASK_STATUSES,
  type ChecklistItem,
  type PaletteColor,
  type Priority,
  type RecurrenceFreq,
  type Task,
  type TaskStatus,
} from "@/types/models";

const PRIORITY_COLOR: Record<Priority, PaletteColor> = {
  0: "neutral",
  1: "slate",
  2: "warning",
  3: "danger",
};

function SortableBoardCard({
  task,
  onSelect,
  onToggleDone,
}: {
  task: Task;
  onSelect: (t: Task) => void;
  onToggleDone: (t: Task) => void;
}) {
  const { locale, t } = useI18n();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const state = dueState(task.due_at, task.status === "completed");

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "bg-surface border border-line rounded-lg p-3 space-y-2 hover:border-line-strong transition-colors",
        isDragging && "opacity-50 shadow-pop",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="mt-0.5 text-subtle hover:text-muted cursor-grab active:cursor-grabbing"
          aria-label="Drag"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onToggleDone(task)}
          className={cn(
            "mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors",
            task.status === "completed" ? "bg-success border-success text-white" : "border-line-strong hover:border-accent",
          )}
        >
          {task.status === "completed" && <Check className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={() => onSelect(task)}
          className={cn("flex-1 text-left text-sm font-medium leading-snug", task.status === "completed" && "line-through text-muted")}
        >
          {task.title}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pl-6">
        {task.priority > 0 && (
          <Badge color={PRIORITY_COLOR[task.priority]}>{t(`tasks.priorities.p${task.priority}` as "tasks.priorities.p1")}</Badge>
        )}
        {task.due_at && (
          <span className={cn("font-mono text-2xs", state === "overdue" ? "text-danger" : "text-muted")}>
            {humanDue(task.due_at, task.due_all_day, locale, {
              today: t("common.today"),
              tomorrow: t("common.tomorrow"),
              yesterday: t("common.yesterday"),
            })}
          </span>
        )}
        {task.recurrence_freq && <Repeat className="h-3 w-3 text-muted" />}
        {task.checklist.length > 0 && (
          <span className="font-mono text-2xs text-muted">
            {task.checklist.filter((c) => c.done).length}/{task.checklist.length}
          </span>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({
  status,
  tasks,
  onSelect,
  onToggleDone,
  onAdd,
}: {
  status: TaskStatus;
  tasks: Task[];
  onSelect: (t: Task) => void;
  onToggleDone: (t: Task) => void;
  onAdd: (status: TaskStatus) => void;
}) {
  const { t } = useI18n();
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}` });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col rounded-xl bg-sunken/50 border border-line p-3 min-h-[380px] transition-colors",
        isOver && "border-accent bg-accent/5",
      )}
    >
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">
            {t(`tasks.statuses.${status}` as "tasks.statuses.todo")}
          </h3>
          <span className="font-mono text-2xs text-muted">{tasks.length}</span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => onAdd(status)} aria-label={t("tasks.newTask")}>
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      <SortableContext items={tasks.map((x) => x.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2 flex-1">
          {tasks.map((task) => (
            <SortableBoardCard key={task.id} task={task} onSelect={onSelect} onToggleDone={onToggleDone} />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

function TasksInner() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();

  const [view, setView] = useState<"list" | "board">("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"position" | "due" | "priority">("position");
  const [editing, setEditing] = useState<Task | null>(null);
  const [creatingStatus, setCreatingStatus] = useState<TaskStatus | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [catOpen, setCatOpen] = useState(false);

  const includeArchived = statusFilter === "archived" || statusFilter === "all";
  const { data: allTasks = [], isLoading } = useQuery({
    queryKey: ["tasks", includeArchived],
    queryFn: () => listTasks({ includeArchived }),
  });
  const { data: categories = [] } = useQuery({ queryKey: ["task-categories"], queryFn: listCategories });
  const { data: projects = [] } = useQuery({ queryKey: ["projects"], queryFn: listProjects });

  // Open task or new modal from URL params (?new=1 or ?task=id)
  useEffect(() => {
    if (params.get("new") === "1") {
      setCreatingStatus("todo");
      router.replace("/tasks");
    } else if (params.get("task") && allTasks.length > 0) {
      const found = allTasks.find((x) => x.id === params.get("task"));
      if (found) setEditing(found);
    }
  }, [params, allTasks, router]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["stats-tasks-daily"] });
  };

  const createMut = useMutation({
    mutationFn: createTask,
    onSuccess: () => {
      invalidate();
      toast({ title: t("common.saved"), tone: "success" });
    },
    onError: () => toast({ title: t("errors.unknown"), tone: "error" }),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<TaskInput> }) => updateTask(id, patch),
    onSuccess: invalidate,
    onError: () => toast({ title: t("errors.unknown"), tone: "error" }),
  });

  const deleteMut = useMutation({
    mutationFn: deleteTask,
    onSuccess: invalidate,
  });

  const topTasks = useMemo(() => allTasks.filter((x) => !x.parent_id), [allTasks]);
  const subtasksByParent = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const x of allTasks) {
      if (x.parent_id) {
        const list = map.get(x.parent_id) ?? [];
        list.push(x);
        map.set(x.parent_id, list);
      }
    }
    return map;
  }, [allTasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return topTasks
      .filter((x) => {
        if (statusFilter === "active" && (x.status === "completed" || x.status === "archived")) return false;
        if (statusFilter !== "all" && statusFilter !== "active" && x.status !== statusFilter) return false;
        if (priorityFilter !== "all" && String(x.priority) !== priorityFilter) return false;
        if (q && !x.title.toLowerCase().includes(q) && !(x.description ?? "").toLowerCase().includes(q) && !x.labels.some((l) => l.includes(q))) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "priority") return b.priority - a.priority;
        if (sortBy === "due") {
          if (!a.due_at && !b.due_at) return 0;
          if (!a.due_at) return 1;
          if (!b.due_at) return -1;
          return a.due_at.localeCompare(b.due_at);
        }
        return a.position - b.position;
      });
  }, [topTasks, statusFilter, priorityFilter, search, sortBy]);

  const handleToggleDone = (task: Task) => {
    const prevStatus = task.status;
    const nextStatus: TaskStatus = task.status === "completed" ? "todo" : "completed";
    updateMut.mutate({ id: task.id, patch: { status: nextStatus } });
    if (nextStatus === "completed") {
      toast({
        title: t("tasks.completedUndo"),
        description: task.title,
        tone: "success",
        action: {
          label: t("common.undo"),
          onClick: () => updateMut.mutate({ id: task.id, patch: { status: prevStatus } }),
        },
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    const snapshot = deleting;
    setDeleting(null);
    setEditing(null);
    await deleteMut.mutateAsync(snapshot.id);
    toast({
      title: t("tasks.deletedUndo"),
      description: snapshot.title,
      action: {
        label: t("common.undo"),
        onClick: () =>
          createMut.mutate({
            title: snapshot.title,
            description: snapshot.description,
            status: snapshot.status,
            priority: snapshot.priority,
            labels: snapshot.labels,
            checklist: snapshot.checklist,
            due_at: snapshot.due_at,
            due_all_day: snapshot.due_all_day,
            category_id: snapshot.category_id,
            project_id: snapshot.project_id,
          }),
      },
    });
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const dragged = topTasks.find((x) => x.id === active.id);
    if (!dragged) return;

    const overId = String(over.id);
    let targetStatus: TaskStatus = dragged.status;
    let targetPos = dragged.position;

    if (overId.startsWith("col:")) {
      targetStatus = overId.slice(4) as TaskStatus;
      const inCol = topTasks.filter((x) => x.status === targetStatus && x.id !== dragged.id).sort((a, b) => a.position - b.position);
      targetPos = between(inCol[inCol.length - 1]?.position, undefined);
    } else {
      const overTask = topTasks.find((x) => x.id === overId);
      if (!overTask) return;
      targetStatus = overTask.status;
      const inCol = topTasks.filter((x) => x.status === targetStatus && x.id !== dragged.id).sort((a, b) => a.position - b.position);
      const idx = inCol.findIndex((x) => x.id === overTask.id);
      targetPos = between(inCol[idx - 1]?.position, inCol[idx]?.position);
    }

    updateMut.mutate({ id: dragged.id, patch: { status: targetStatus, position: targetPos } });
  };

  return (
    <PageTransition className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="h-3.5 w-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("common.search") + "..."}
              className="pl-8 h-8"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto h-8 text-xs">
            <option value="active">Đang mở</option>
            <option value="all">{t("common.all")}</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`tasks.statuses.${s}` as "tasks.statuses.todo")}
              </option>
            ))}
          </Select>
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-auto h-8 text-xs">
            <option value="all">{t("common.priority")}: {t("common.all")}</option>
            {([3, 2, 1, 0] as Priority[]).map((p) => (
              <option key={p} value={String(p)}>
                {t(`tasks.priorities.p${p}` as "tasks.priorities.p1")}
              </option>
            ))}
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as "position")} className="w-auto h-8 text-xs">
            <option value="position">Thủ công</option>
            <option value="due">{t("tasks.dueDate")}</option>
            <option value="priority">{t("common.priority")}</option>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setView("list")}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors",
                view === "list" ? "bg-sunken text-fg" : "text-muted hover:text-fg",
              )}
            >
              <List className="h-3.5 w-3.5" />
              {t("tasks.listView")}
            </button>
            <button
              type="button"
              onClick={() => setView("board")}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors",
                view === "board" ? "bg-sunken text-fg" : "text-muted hover:text-fg",
              )}
            >
              <Columns3 className="h-3.5 w-3.5" />
              {t("tasks.boardView")}
            </button>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setCatOpen(true)}>
            <Tag className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("tasks.category")}</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCreatingStatus("todo")}>
            <Plus className="h-3.5 w-3.5" />
            {t("tasks.newTask")}
          </Button>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <SkeletonList rows={6} />
      ) : view === "list" ? (
        filtered.length === 0 ? (
          <EmptyState
            title={t("tasks.empty")}
            action={
              <Button variant="primary" size="sm" onClick={() => setCreatingStatus("todo")}>
                <Plus className="h-3.5 w-3.5" />
                {t("tasks.newTask")}
              </Button>
            }
          />
        ) : (
          <div className="glass-panel divide-y divide-line/70 overflow-hidden">
            {filtered.map((task) => {
              const cat = categories.find((c) => c.id === task.category_id);
              const subs = subtasksByParent.get(task.id) ?? [];
              const state = dueState(task.due_at, task.status === "completed");
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-sunken/35 transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleDone(task)}
                    className={cn(
                      "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                      task.status === "completed"
                        ? "bg-success border-success text-white"
                        : "border-line-strong hover:border-accent",
                    )}
                    aria-label={t("tasks.statuses.completed")}
                  >
                    {task.status === "completed" && <Check className="h-3 w-3" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditing(task)}
                    className="flex-1 min-w-0 text-left flex flex-wrap items-center gap-2"
                  >
                    <span className={cn("text-sm font-medium truncate", task.status === "completed" && "line-through text-muted")}>
                      {task.title}
                    </span>
                    {cat && (
                      <span className="inline-flex items-center gap-1 text-2xs text-muted">
                        <span className={cn("h-1.5 w-1.5 rounded-full", PALETTE_DOT[cat.color])} />
                        {cat.name}
                      </span>
                    )}
                    {task.labels.slice(0, 3).map((lbl) => (
                      <span key={lbl} className="text-2xs font-mono text-muted bg-sunken px-1.5 py-0.5 rounded">
                        #{lbl}
                      </span>
                    ))}
                    {subs.length > 0 && (
                      <span className="text-2xs font-mono text-muted">
                        {subs.filter((s) => s.status === "completed").length}/{subs.length}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {task.recurrence_freq && <Repeat className="h-3.5 w-3.5 text-muted" />}
                    {task.priority > 0 && (
                      <Badge color={PRIORITY_COLOR[task.priority]}>
                        {t(`tasks.priorities.p${task.priority}` as "tasks.priorities.p1")}
                      </Badge>
                    )}
                    <Badge color="neutral">{t(`tasks.statuses.${task.status}` as "tasks.statuses.todo")}</Badge>
                    {task.due_at && (
                      <span
                        className={cn(
                          "font-mono text-2xs w-20 text-right hidden sm:inline",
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
                    <button
                      type="button"
                      onClick={() => setDeleting(task)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-muted hover:text-danger transition-opacity"
                      aria-label={t("common.delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {BOARD_STATUSES.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                tasks={filtered.filter((x) => x.status === status)}
                onSelect={setEditing}
                onToggleDone={handleToggleDone}
                onAdd={(s) => setCreatingStatus(s)}
              />
            ))}
          </div>
        </DndContext>
      )}

      {/* Task create / edit modal */}
      <TaskEditorModal
        open={Boolean(editing || creatingStatus)}
        task={editing}
        defaultStatus={creatingStatus ?? "todo"}
        subtasks={editing ? subtasksByParent.get(editing.id) ?? [] : []}
        categories={categories}
        projects={projects}
        onClose={() => {
          setEditing(null);
          setCreatingStatus(null);
        }}
        onSave={async (payload, id) => {
          if (id) await updateMut.mutateAsync({ id, patch: payload });
          else await createMut.mutateAsync(payload);
          setEditing(null);
          setCreatingStatus(null);
        }}
        onDelete={editing ? () => setDeleting(editing) : undefined}
        onCreateSubtask={async (parentId, title) => {
          await createMut.mutateAsync({ title, parent_id: parentId, project_id: editing?.project_id ?? null });
        }}
        onToggleSubtask={(sub) =>
          updateMut.mutate({ id: sub.id, patch: { status: sub.status === "completed" ? "todo" : "completed" } })
        }
        onDeleteSubtask={(id) => deleteMut.mutate(id)}
      />

      {/* Category manager modal */}
      <CategoryModal open={catOpen} onClose={() => setCatOpen(false)} />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleConfirmDelete}
        title={t("common.confirmDeleteTitle")}
        description={t("common.confirmDeleteDesc")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
      />
    </PageTransition>
  );
}

function TaskEditorModal({
  open,
  task,
  defaultStatus,
  subtasks,
  categories,
  projects,
  onClose,
  onSave,
  onDelete,
  onCreateSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: {
  open: boolean;
  task: Task | null;
  defaultStatus: TaskStatus;
  subtasks: Task[];
  categories: { id: string; name: string }[];
  projects: { id: string; name: string }[];
  onClose: () => void;
  onSave: (payload: TaskInput, id?: string) => Promise<void>;
  onDelete?: () => void;
  onCreateSubtask: (parentId: string, title: string) => Promise<void>;
  onToggleSubtask: (sub: Task) => void;
  onDeleteSubtask: (id: string) => void;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [priority, setPriority] = useState<Priority>(0);
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("18:00");
  const [allDay, setAllDay] = useState(true);
  const [categoryId, setCategoryId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [labelsRaw, setLabelsRaw] = useState("");
  const [recurrence, setRecurrence] = useState<string>("");
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newCheck, setNewCheck] = useState("");
  const [newSub, setNewSub] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setStatus(task.status);
      setPriority(task.priority);
      if (task.due_at) {
        const d = new Date(task.due_at);
        setDueDate(toDateKey(d));
        setDueTime(timeOf(d));
        setAllDay(task.due_all_day);
      } else {
        setDueDate("");
        setDueTime("18:00");
        setAllDay(true);
      }
      setCategoryId(task.category_id ?? "");
      setProjectId(task.project_id ?? "");
      setLabelsRaw(task.labels.join(", "));
      setRecurrence(task.recurrence_freq ?? "");
      setChecklist(task.checklist ?? []);
    } else {
      setTitle("");
      setDescription("");
      setStatus(defaultStatus);
      setPriority(0);
      setDueDate("");
      setDueTime("18:00");
      setAllDay(true);
      setCategoryId("");
      setProjectId("");
      setLabelsRaw("");
      setRecurrence("");
      setChecklist([]);
    }
    setNewCheck("");
    setNewSub("");
  }, [open, task, defaultStatus]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const due_at = dueDate ? (allDay ? allDayDeadline(dueDate) : combineDateTime(dueDate, dueTime).toISOString()) : null;
      const labels = labelsRaw
        .split(",")
        .map(normalizeTag)
        .filter(Boolean);

      await onSave(
        {
          title: title.trim(),
          description: description.trim() || null,
          status,
          priority,
          due_at,
          due_all_day: allDay,
          category_id: categoryId || null,
          project_id: projectId || null,
          labels,
          checklist,
          recurrence_freq: due_at && recurrence ? (recurrence as RecurrenceFreq) : null,
        },
        task?.id,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? t("common.edit") : t("tasks.newTask")}
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full">
          <div>
            {onDelete && (
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10" onClick={onDelete}>
                <Trash2 className="h-3.5 w-3.5" />
                {t("common.delete")}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" size="sm" onClick={submit} loading={saving}>
              {t("common.save")}
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>{t("common.title")}</Label>
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Hoàn thiện báo cáo quý..." />
        </div>

        <div>
          <Label>{t("common.description")}</Label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <Label>{t("common.status")}</Label>
            <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`tasks.statuses.${s}` as "tasks.statuses.todo")}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{t("common.priority")}</Label>
            <Select value={String(priority)} onChange={(e) => setPriority(Number(e.target.value) as Priority)}>
              {([0, 1, 2, 3] as Priority[]).map((p) => (
                <option key={p} value={String(p)}>
                  {t(`tasks.priorities.p${p}` as "tasks.priorities.p0")}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{t("tasks.category")}</Label>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t("common.none")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{t("tasks.project")}</Label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">{t("common.none")}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <Label>{t("tasks.dueDate")}</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <Label>{t("common.time")}</Label>
            <div className="flex items-center gap-2">
              <Input type="time" value={dueTime} disabled={allDay || !dueDate} onChange={(e) => setDueTime(e.target.value)} />
              <label className="flex items-center gap-1.5 text-xs text-muted whitespace-nowrap cursor-pointer">
                <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="accent-accent" />
                {t("tasks.allDay")}
              </label>
            </div>
          </div>
          <div>
            <Label>{t("tasks.recurrence")}</Label>
            <Select value={recurrence} onChange={(e) => setRecurrence(e.target.value)} disabled={!dueDate}>
              <option value="">{t("tasks.recurrences.none")}</option>
              <option value="daily">{t("tasks.recurrences.daily")}</option>
              <option value="weekly">{t("tasks.recurrences.weekly")}</option>
              <option value="monthly">{t("tasks.recurrences.monthly")}</option>
              <option value="yearly">{t("tasks.recurrences.yearly")}</option>
            </Select>
          </div>
        </div>

        <div>
          <Label>{t("tasks.labels")} (phân cách bởi dấu phẩy)</Label>
          <Input value={labelsRaw} onChange={(e) => setLabelsRaw(e.target.value)} placeholder="tập-trung, quan-trọng, tuần-này" />
        </div>

        {/* Checklist */}
        <div className="pt-2 border-t border-line space-y-2">
          <Label className="mb-0">{t("tasks.checklist")}</Label>
          {checklist.map((item) => (
            <div key={item.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={item.done}
                onChange={(e) =>
                  setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, done: e.target.checked } : c)))
                }
                className="accent-accent"
              />
              <span className={cn("flex-1", item.done && "line-through text-muted")}>{item.text}</span>
              <button
                type="button"
                onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                className="text-muted hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input
              value={newCheck}
              onChange={(e) => setNewCheck(e.target.value)}
              placeholder={t("tasks.addChecklist")}
              className="h-8"
              onKeyDown={(e) => {
                if (e.key === "Enter" && newCheck.trim()) {
                  e.preventDefault();
                  setChecklist((prev) => [...prev, { id: uid(), text: newCheck.trim(), done: false }]);
                  setNewCheck("");
                }
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                if (!newCheck.trim()) return;
                setChecklist((prev) => [...prev, { id: uid(), text: newCheck.trim(), done: false }]);
                setNewCheck("");
              }}
            >
              {t("common.add")}
            </Button>
          </div>
        </div>

        {/* Subtasks (available once the parent task exists) */}
        {task && (
          <div className="pt-2 border-t border-line space-y-2">
            <Label className="mb-0">{t("tasks.subtasks")}</Label>
            {subtasks.map((sub) => (
              <div key={sub.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={sub.status === "completed"}
                  onChange={() => onToggleSubtask(sub)}
                  className="accent-accent"
                />
                <span className={cn("flex-1", sub.status === "completed" && "line-through text-muted")}>{sub.title}</span>
                <button type="button" onClick={() => onDeleteSubtask(sub.id)} className="text-muted hover:text-danger">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                placeholder={t("tasks.addSubtask")}
                className="h-8"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newSub.trim()) {
                    e.preventDefault();
                    void onCreateSubtask(task.id, newSub.trim());
                    setNewSub("");
                  }
                }}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (!newSub.trim()) return;
                  void onCreateSubtask(task.id, newSub.trim());
                  setNewSub("");
                }}
              >
                {t("common.add")}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}

function CategoryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { data: categories = [] } = useQuery({ queryKey: ["task-categories"], queryFn: listCategories });
  const [name, setName] = useState("");
  const [color, setColor] = useState<PaletteColor>("accent");

  const createMut = useMutation({
    mutationFn: createCategory,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["task-categories"] });
      setName("");
    },
  });
  const delMut = useMutation({
    mutationFn: deleteCategory,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["task-categories"] }),
  });

  return (
    <Modal open={open} onClose={onClose} title={t("tasks.manageCategories")} size="sm">
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên danh mục..." className="h-8" />
          <Select value={color} onChange={(e) => setColor(e.target.value as PaletteColor)} className="w-28 h-8 text-xs">
            {PALETTE_COLORS.map((c) => (
              <option key={c} value={c}>
                {PALETTE_LABEL_VI[c]}
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            variant="primary"
            disabled={!name.trim()}
            loading={createMut.isPending}
            onClick={() => createMut.mutate({ name: name.trim(), color })}
          >
            {t("common.add")}
          </Button>
        </div>

        <ul className="divide-y divide-line">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center justify-between py-2 text-sm">
              <span className="flex items-center gap-2">
                <span className={cn("h-2.5 w-2.5 rounded-full", PALETTE_DOT[c.color])} />
                {c.name}
              </span>
              <button type="button" onClick={() => delMut.mutate(c.id)} className="text-muted hover:text-danger">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}

export default function TasksPage() {
  return (
    <Suspense>
      <TasksInner />
    </Suspense>
  );
}
