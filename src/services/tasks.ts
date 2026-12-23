import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type {
  ChecklistItem,
  PaletteColor,
  Priority,
  Project,
  ProjectMember,
  ProjectRole,
  ProjectStatus,
  RecurrenceFreq,
  Task,
  TaskCategory,
  TaskStatus,
} from "@/types/models";

const db = () => getSupabaseBrowserClient();

// ── Tasks ──────────────────────────────────────────────────────────────
export async function listTasks(opts?: { includeArchived?: boolean; projectId?: string | null }): Promise<Task[]> {
  let q = db().from("tasks").select("*").order("position", { ascending: true }).order("created_at", { ascending: false });
  if (!opts?.includeArchived) q = q.neq("status", "archived");
  if (opts?.projectId) q = q.eq("project_id", opts.projectId);
  return unwrap(await q);
}

export interface TaskInput {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: Priority;
  labels?: string[];
  checklist?: ChecklistItem[];
  due_at?: string | null;
  due_all_day?: boolean;
  category_id?: string | null;
  project_id?: string | null;
  parent_id?: string | null;
  position?: number;
  recurrence_freq?: RecurrenceFreq | null;
  recurrence_interval?: number;
  recurrence_until?: string | null;
}

export async function createTask(input: TaskInput): Promise<Task> {
  return unwrap(await db().from("tasks").insert(input).select("*").single());
}

export async function updateTask(id: string, patch: Partial<TaskInput>): Promise<Task> {
  return unwrap(await db().from("tasks").update(patch).eq("id", id).select("*").single());
}

export async function deleteTask(id: string): Promise<void> {
  unwrap(await db().from("tasks").delete().eq("id", id));
}

// ── Categories ─────────────────────────────────────────────────────────
export async function listCategories(): Promise<TaskCategory[]> {
  return unwrap(await db().from("task_categories").select("*").order("position").order("name"));
}

export async function createCategory(input: { name: string; color: PaletteColor }): Promise<TaskCategory> {
  return unwrap(await db().from("task_categories").insert(input).select("*").single());
}

export async function deleteCategory(id: string): Promise<void> {
  unwrap(await db().from("task_categories").delete().eq("id", id));
}

// ── Projects ───────────────────────────────────────────────────────────
export async function listProjects(): Promise<Project[]> {
  return unwrap(await db().from("projects").select("*").order("updated_at", { ascending: false }));
}

export async function createProject(input: {
  name: string;
  description?: string | null;
  color?: PaletteColor;
  status?: ProjectStatus;
  due_date?: string | null;
}): Promise<Project> {
  return unwrap(await db().from("projects").insert(input).select("*").single());
}

export async function updateProject(
  id: string,
  patch: Partial<{ name: string; description: string | null; color: PaletteColor; status: ProjectStatus; due_date: string | null }>,
): Promise<Project> {
  return unwrap(await db().from("projects").update(patch).eq("id", id).select("*").single());
}

export async function deleteProject(id: string): Promise<void> {
  unwrap(await db().from("projects").delete().eq("id", id));
}

export async function listProjectMembers(projectId: string): Promise<ProjectMember[]> {
  const members = unwrap<ProjectMember[]>(
    await db().from("project_members").select("project_id, user_id, role, created_at").eq("project_id", projectId),
  );
  if (members.length === 0) return [];
  const ids = members.map((m) => m.user_id);
  const profiles = unwrap<{ id: string; email: string | null; full_name: string | null; avatar_url: string | null }[]>(
    await db().from("profiles").select("id, email, full_name, avatar_url").in("id", ids),
  );
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return members.map((m) => ({ ...m, profile: byId.get(m.user_id) ?? null }));
}

export async function addProjectMember(projectId: string, email: string, role: Exclude<ProjectRole, "owner">): Promise<string> {
  return unwrap(await db().rpc("add_project_member", { p_project: projectId, p_email: email, p_role: role }));
}

export async function updateProjectMemberRole(projectId: string, userId: string, role: Exclude<ProjectRole, "owner">): Promise<void> {
  unwrap(await db().from("project_members").update({ role }).eq("project_id", projectId).eq("user_id", userId));
}

export async function removeProjectMember(projectId: string, userId: string): Promise<void> {
  unwrap(await db().from("project_members").delete().eq("project_id", projectId).eq("user_id", userId));
}
