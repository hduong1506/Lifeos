"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderKanban, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import { useProfile } from "@/hooks/use-account";
import {
  addProjectMember,
  createProject,
  deleteProject,
  listProjectMembers,
  listProjects,
  listTasks,
  removeProjectMember,
  updateProject,
  updateProjectMemberRole,
} from "@/services/tasks";
import { PALETTE_DOT, PALETTE_LABEL_VI } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { PALETTE_COLORS, type PaletteColor, type Project, type ProjectRole, type ProjectStatus } from "@/types/models";

function ProjectsInner() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const { data: profile } = useProfile();

  const [selected, setSelected] = useState<Project | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<ProjectRole, "owner">>("editor");

  const { data: projects = [], isLoading } = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const { data: allTasks = [] } = useQuery({ queryKey: ["tasks", false], queryFn: () => listTasks() });
  const { data: members = [] } = useQuery({
    queryKey: ["project-members", selected?.id],
    queryFn: () => listProjectMembers(selected!.id),
    enabled: Boolean(selected),
  });

  useEffect(() => {
    if (params.get("new") === "1") {
      setEditing(null);
      setModalOpen(true);
      router.replace("/projects");
    } else if (params.get("project") && projects.length > 0) {
      const found = projects.find((p) => p.id === params.get("project"));
      if (found) setSelected(found);
    }
  }, [params, projects, router]);

  const saveMut = useMutation({
    mutationFn: (data: { id?: string; name: string; description: string | null; color: PaletteColor; status: ProjectStatus; due_date: string | null }) =>
      data.id ? updateProject(data.id, data) : createProject(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      setModalOpen(false);
      toast({ title: t("common.saved"), tone: "success" });
    },
  });

  const delMut = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      setDeleting(null);
      setSelected(null);
      toast({ title: t("common.delete"), tone: "success" });
    },
  });

  const inviteMut = useMutation({
    mutationFn: () => addProjectMember(selected!.id, inviteEmail, inviteRole),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-members", selected?.id] });
      setInviteEmail("");
      toast({ title: t("common.saved"), tone: "success" });
    },
    onError: () => toast({ title: t("errors.not_found"), description: "Email chưa tồn tại hoặc chưa xác minh.", tone: "error" }),
  });

  const roleMut = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Exclude<ProjectRole, "owner"> }) =>
      updateProjectMemberRole(selected!.id, userId, role),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["project-members", selected?.id] }),
  });

  const removeMemberMut = useMutation({
    mutationFn: (userId: string) => removeProjectMember(selected!.id, userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["project-members", selected?.id] }),
  });

  const isOwner = selected && profile && selected.owner_id === profile.id;

  return (
    <PageTransition className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{t("projects.title")}</h2>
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
          {t("projects.newProject")}
        </Button>
      </div>

      {isLoading ? (
        <SkeletonList rows={4} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-7 w-7" />}
          title={t("projects.empty")}
          action={
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {t("projects.newProject")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            {projects.map((p) => {
              const pTasks = allTasks.filter((x) => x.project_id === p.id && !x.parent_id);
              const done = pTasks.filter((x) => x.status === "completed").length;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelected(p)}
                  className={cn(
                    "bg-surface border rounded-xl p-4 cursor-pointer transition-colors space-y-2.5",
                    selected?.id === p.id ? "border-accent" : "border-line hover:border-line-strong",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", PALETTE_DOT[p.color])} />
                      <h3 className="text-sm font-semibold truncate">{p.name}</h3>
                    </div>
                    <Badge color="neutral">{t(`projects.statuses.${p.status}` as "projects.statuses.active")}</Badge>
                  </div>
                  {p.description && <p className="text-xs text-muted line-clamp-2">{p.description}</p>}
                  <div className="flex items-center justify-between pt-2 border-t border-line/60 text-2xs font-mono text-muted">
                    <span>
                      {done}/{pTasks.length} {t("tasks.title").toLowerCase()}
                    </span>
                    {p.due_date && <span>{p.due_date}</span>}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Project detail & sharing */}
          <aside className="glass-panel p-5 space-y-5 h-fit">
            {selected ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">{selected.name}</h3>
                    {selected.description && <p className="text-xs text-muted mt-1">{selected.description}</p>}
                  </div>
                  {isOwner && (
                    <div className="flex gap-1">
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
                  )}
                </div>

                <div className="pt-4 border-t border-line space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                    <Users className="h-3.5 w-3.5" />
                    {t("projects.members")} ({members.length})
                  </div>

                  <ul className="divide-y divide-line/60">
                    {members.map((m) => (
                      <li key={m.user_id} className="flex items-center justify-between gap-2 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{m.profile?.full_name || m.profile?.email || m.user_id.slice(0, 8)}</p>
                          {m.profile?.email && <p className="text-2xs text-muted truncate font-mono">{m.profile.email}</p>}
                        </div>
                        {isOwner && m.role !== "owner" ? (
                          <div className="flex items-center gap-1.5">
                            <Select
                              value={m.role}
                              onChange={(e) => roleMut.mutate({ userId: m.user_id, role: e.target.value as "editor" | "viewer" })}
                              className="h-7 text-2xs w-24"
                            >
                              <option value="editor">{t("projects.roles.editor")}</option>
                              <option value="viewer">{t("projects.roles.viewer")}</option>
                            </Select>
                            <button
                              type="button"
                              onClick={() => removeMemberMut.mutate(m.user_id)}
                              className="text-muted hover:text-danger p-1"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <Badge color={m.role === "owner" ? "accent" : "neutral"}>
                            {t(`projects.roles.${m.role}` as "projects.roles.owner")}
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>

                  {isOwner && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (inviteEmail.trim()) inviteMut.mutate();
                      }}
                      className="space-y-2 pt-2"
                    >
                      <Input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder={t("projects.invitePlaceholder")}
                        className="h-8 text-xs"
                      />
                      <div className="flex gap-2">
                        <Select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as "editor" | "viewer")} className="h-8 text-xs">
                          <option value="editor">{t("projects.roles.editor")}</option>
                          <option value="viewer">{t("projects.roles.viewer")}</option>
                        </Select>
                        <Button type="submit" size="sm" variant="primary" loading={inviteMut.isPending}>
                          <UserPlus className="h-3.5 w-3.5" />
                          {t("projects.invite")}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted text-center py-8">Chọn một dự án để xem chi tiết và quản lý thành viên.</p>
            )}
          </aside>
        </div>
      )}

      <ProjectFormModal
        open={modalOpen}
        project={editing}
        onClose={() => setModalOpen(false)}
        onSave={(data) => saveMut.mutate(data)}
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

function ProjectFormModal({
  open,
  project,
  onClose,
  onSave,
  loading,
}: {
  open: boolean;
  project: Project | null;
  onClose: () => void;
  onSave: (d: { id?: string; name: string; description: string | null; color: PaletteColor; status: ProjectStatus; due_date: string | null }) => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<PaletteColor>("accent");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [dueDate, setDueDate] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setDescription(project?.description ?? "");
    setColor(project?.color ?? "accent");
    setStatus(project?.status ?? "active");
    setDueDate(project?.due_date ?? "");
  }, [open, project]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ id: project?.id, name: name.trim(), description: description.trim() || null, color, status, due_date: dueDate || null });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? t("common.edit") : t("projects.newProject")}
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
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label>{t("common.description")}</Label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>{t("common.status")}</Label>
            <Select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
              {(["active", "on_hold", "completed", "archived"] as ProjectStatus[]).map((s) => (
                <option key={s} value={s}>
                  {t(`projects.statuses.${s}` as "projects.statuses.active")}
                </option>
              ))}
            </Select>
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
          <div>
            <Label>{t("tasks.dueDate")}</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense>
      <ProjectsInner />
    </Suspense>
  );
}
