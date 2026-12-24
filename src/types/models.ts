/**
 * Domain models — mirror the Postgres schema in supabase/migrations.
 * (Generated DB types can be produced with `npm run db:types`.)
 */

export type UUID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // RFC 3339 timestamp

export type PaletteColor = "neutral" | "accent" | "success" | "warning" | "danger" | "slate";
export const PALETTE_COLORS: PaletteColor[] = ["neutral", "accent", "success", "warning", "danger", "slate"];

export type ThemePreference = "light" | "dark" | "system";
export type Locale = "vi" | "en";

export interface Profile {
  id: UUID;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  timezone: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export type WidgetId =
  | "focus"
  | "tasks_summary"
  | "upcoming"
  | "schedule"
  | "goals"
  | "habits"
  | "activity"
  | "progress"
  | "quick_actions";

export interface WidgetConfig {
  id: WidgetId;
  visible: boolean;
  span: 1 | 2 | 3;
}

export interface DashboardLayout {
  columns?: 2 | 3;
  widgets?: WidgetConfig[];
}

export interface NotificationPrefs {
  deadline: boolean;
  goal: boolean;
  habit: boolean;
  system: boolean;
  security: boolean;
  deadline_hours: number;
}

export interface PrivacyPrefs {
  hide_amounts: boolean;
  activity_log: boolean;
}

export interface UserSettings {
  user_id: UUID;
  theme: ThemePreference;
  language: Locale;
  week_starts_on: number;
  currency: string;
  dashboard_layout: DashboardLayout;
  notification_prefs: NotificationPrefs;
  privacy: PrivacyPrefs;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export type TaskStatus = "backlog" | "todo" | "in_progress" | "completed" | "archived";
export const TASK_STATUSES: TaskStatus[] = ["backlog", "todo", "in_progress", "completed", "archived"];
export const BOARD_STATUSES: TaskStatus[] = ["backlog", "todo", "in_progress", "completed"];

export type Priority = 0 | 1 | 2 | 3;
export type RecurrenceFreq = "daily" | "weekly" | "monthly" | "yearly";

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Task {
  id: UUID;
  user_id: UUID;
  project_id: UUID | null;
  category_id: UUID | null;
  parent_id: UUID | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  labels: string[];
  checklist: ChecklistItem[];
  due_at: ISODateTime | null;
  due_all_day: boolean;
  position: number;
  recurrence_freq: RecurrenceFreq | null;
  recurrence_interval: number;
  recurrence_until: ISODate | null;
  recurrence_parent_id: UUID | null;
  completed_at: ISODateTime | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface TaskCategory {
  id: UUID;
  user_id: UUID;
  name: string;
  color: PaletteColor;
  position: number;
  created_at: ISODateTime;
}

export type ProjectStatus = "active" | "on_hold" | "completed" | "archived";
export type ProjectRole = "owner" | "editor" | "viewer";

export interface Project {
  id: UUID;
  owner_id: UUID;
  name: string;
  description: string | null;
  color: PaletteColor;
  status: ProjectStatus;
  due_date: ISODate | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface ProjectMember {
  project_id: UUID;
  user_id: UUID;
  role: ProjectRole;
  created_at: ISODateTime;
  profile?: Pick<Profile, "id" | "email" | "full_name" | "avatar_url"> | null;
}

export type GoalStatus = "active" | "paused" | "completed" | "abandoned";
export type GoalHorizon = "short" | "long";

export interface Goal {
  id: UUID;
  user_id: UUID;
  title: string;
  description: string | null;
  horizon: GoalHorizon;
  priority: Priority;
  status: GoalStatus;
  progress: number;
  progress_mode: "milestones" | "manual";
  start_date: ISODate;
  target_date: ISODate | null;
  completed_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface GoalMilestone {
  id: UUID;
  goal_id: UUID;
  title: string;
  due_date: ISODate | null;
  done: boolean;
  completed_at: ISODateTime | null;
  position: number;
  created_at: ISODateTime;
}

export interface GoalProgressLog {
  id: UUID;
  goal_id: UUID;
  progress: number;
  note: string | null;
  created_at: ISODateTime;
}

export interface Habit {
  id: UUID;
  user_id: UUID;
  name: string;
  description: string | null;
  color: PaletteColor;
  schedule_days: number[];
  target_per_day: number;
  start_date: ISODate;
  archived_at: ISODateTime | null;
  position: number;
  created_at: ISODateTime;
}

export interface HabitLog {
  id: UUID;
  habit_id: UUID;
  log_date: ISODate;
  count: number;
}

export interface NoteFolder {
  id: UUID;
  parent_id: UUID | null;
  name: string;
  position: number;
  created_at: ISODateTime;
}

export interface Note {
  id: UUID;
  folder_id: UUID | null;
  title: string;
  content: Record<string, unknown>;
  content_text: string;
  tags: string[];
  pinned: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export type NoteListItem = Omit<Note, "content">;

export interface CalendarEvent {
  id: UUID;
  task_id: UUID | null;
  title: string;
  description: string | null;
  location: string | null;
  start_at: ISODateTime;
  end_at: ISODateTime;
  all_day: boolean;
  timezone: string;
  rrule: string | null;
  exdates: ISODateTime[];
  color: PaletteColor;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export type TransactionType = "income" | "expense";

export interface Transaction {
  id: UUID;
  type: TransactionType;
  amount: number;
  currency: string;
  category: string;
  note: string | null;
  occurred_on: ISODate;
  created_at: ISODateTime;
}

export interface Budget {
  id: UUID;
  category: string | null;
  amount: number;
  month: ISODate;
  created_at: ISODateTime;
}

export type NotificationKind = "deadline" | "goal" | "habit" | "system" | "security";

export interface AppNotification {
  id: UUID;
  kind: NotificationKind;
  template: string | null;
  params: Record<string, unknown>;
  title: string;
  body: string | null;
  link: string | null;
  ref_type: string | null;
  ref_id: UUID | null;
  read_at: ISODateTime | null;
  created_at: ISODateTime;
}

export interface ActivityLog {
  id: number;
  entity_type: string;
  entity_id: UUID | null;
  action: "created" | "updated" | "deleted" | "completed" | "security";
  summary: string | null;
  metadata: Record<string, unknown>;
  created_at: ISODateTime;
}

export interface AuthSession {
  id: UUID;
  created_at: ISODateTime;
  updated_at: ISODateTime | null;
  refreshed_at: ISODateTime | null;
  user_agent: string | null;
  ip: string | null;
  aal: string | null;
  not_after: ISODateTime | null;
  is_current: boolean;
}

export interface AuthEvent {
  created_at: ISODateTime;
  action: string;
  ip: string | null;
}

export type SearchKind = "task" | "note" | "project" | "goal" | "event" | "nexus";

export interface SearchResult {
  kind: SearchKind;
  id: UUID;
  title: string;
  snippet: string;
  updated_at: ISODateTime;
}
