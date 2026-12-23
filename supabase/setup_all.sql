-- ═══════════════════════════════════════════════════════════════════════
-- LifeOS — 0001 · Core schema
-- Tables, constraints, indexes, timestamps, ownership enforcement.
-- RLS policies live in 0002, functions/RPC in 0003, storage in 0004.
-- ═══════════════════════════════════════════════════════════════════════

create extension if not exists pg_trgm with schema extensions;

-- ── Enumerations ───────────────────────────────────────────────────────
create type public.task_status       as enum ('backlog', 'todo', 'in_progress', 'completed', 'archived');
create type public.project_role      as enum ('owner', 'editor', 'viewer');
create type public.goal_status       as enum ('active', 'paused', 'completed', 'abandoned');
create type public.goal_horizon      as enum ('short', 'long');
create type public.transaction_type  as enum ('income', 'expense');
create type public.notification_kind as enum ('deadline', 'goal', 'habit', 'system', 'security');
create type public.recurrence_freq   as enum ('daily', 'weekly', 'monthly', 'yearly');

-- ── Generic triggers ───────────────────────────────────────────────────
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Never trust user_id coming from the client: on INSERT it is forced to the
-- authenticated user; on UPDATE it can never change.
create or replace function public.tg_force_user_id()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.user_id := auth.uid();
    end if;
  elsif tg_op = 'UPDATE' then
    new.user_id := old.user_id;
  end if;
  return new;
end $$;

create or replace function public.tg_force_owner_id()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.owner_id := auth.uid();
    end if;
  elsif tg_op = 'UPDATE' then
    new.owner_id := old.owner_id;
  end if;
  return new;
end $$;

-- ── profiles ───────────────────────────────────────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text check (char_length(full_name) <= 120),
  avatar_url  text check (char_length(avatar_url) <= 1024),
  timezone    text not null default 'Asia/Ho_Chi_Minh' check (char_length(timezone) <= 64),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'Public-ish profile data, 1:1 with auth.users.';

-- ── user_settings ──────────────────────────────────────────────────────
create table public.user_settings (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  theme               text not null default 'system' check (theme in ('light', 'dark', 'system')),
  language            text not null default 'vi' check (language in ('vi', 'en')),
  week_starts_on      smallint not null default 1 check (week_starts_on between 0 and 6),
  currency            text not null default 'VND' check (currency ~ '^[A-Z]{3}$'),
  dashboard_layout    jsonb not null default '{}'::jsonb check (jsonb_typeof(dashboard_layout) = 'object'),
  notification_prefs  jsonb not null default
    '{"deadline": true, "goal": true, "habit": true, "system": true, "security": true, "deadline_hours": 24}'::jsonb
    check (jsonb_typeof(notification_prefs) = 'object'),
  privacy             jsonb not null default '{"hide_amounts": false, "activity_log": true}'::jsonb
    check (jsonb_typeof(privacy) = 'object'),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ── task_categories ────────────────────────────────────────────────────
create table public.task_categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  color       text not null default 'neutral'
              check (color in ('neutral', 'accent', 'success', 'warning', 'danger', 'slate')),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint task_categories_user_name_key unique (user_id, name)
);
create index task_categories_user_idx on public.task_categories (user_id, position);

-- ── projects ───────────────────────────────────────────────────────────
create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  description  text check (char_length(description) <= 2000),
  color        text not null default 'accent'
               check (color in ('neutral', 'accent', 'success', 'warning', 'danger', 'slate')),
  status       text not null default 'active' check (status in ('active', 'on_hold', 'completed', 'archived')),
  due_date     date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index projects_owner_idx on public.projects (owner_id);
create index projects_name_trgm on public.projects using gin (name extensions.gin_trgm_ops);

-- ── project_members ────────────────────────────────────────────────────
create table public.project_members (
  project_id  uuid not null references public.projects (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.project_role not null default 'viewer',
  invited_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id);
-- Exactly one owner per project
create unique index project_members_one_owner on public.project_members (project_id) where role = 'owner';

-- ── tasks ──────────────────────────────────────────────────────────────
create table public.tasks (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id            uuid references public.projects (id) on delete cascade,
  category_id           uuid references public.task_categories (id) on delete set null,
  parent_id             uuid references public.tasks (id) on delete cascade,
  title                 text not null check (char_length(btrim(title)) between 1 and 300),
  description           text check (char_length(description) <= 20000),
  status                public.task_status not null default 'todo',
  priority              smallint not null default 0 check (priority between 0 and 3),
  labels                text[] not null default '{}' check (cardinality(labels) <= 20),
  checklist             jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  due_at                timestamptz,
  due_all_day           boolean not null default false,
  position              double precision not null default 0,
  recurrence_freq       public.recurrence_freq,
  recurrence_interval   smallint not null default 1 check (recurrence_interval between 1 and 365),
  recurrence_until      date,
  recurrence_parent_id  uuid references public.tasks (id) on delete set null,
  completed_at          timestamptz,
  archived_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint tasks_not_own_parent   check (parent_id is null or parent_id <> id),
  constraint tasks_recurrence_due   check (recurrence_freq is null or due_at is not null),
  constraint tasks_subtask_no_recur check (parent_id is null or recurrence_freq is null)
);
create index tasks_user_status_idx   on public.tasks (user_id, status, position);
create index tasks_project_idx       on public.tasks (project_id, status) where project_id is not null;
create index tasks_parent_idx        on public.tasks (parent_id) where parent_id is not null;
create index tasks_user_due_idx      on public.tasks (user_id, due_at) where due_at is not null and status not in ('completed', 'archived');
create index tasks_completed_idx     on public.tasks (user_id, completed_at) where completed_at is not null;
create index tasks_labels_gin        on public.tasks using gin (labels);
create index tasks_title_trgm        on public.tasks using gin (title extensions.gin_trgm_ops);

-- Keep completed_at / archived_at consistent with status.
create or replace function public.tg_tasks_status_timestamps()
returns trigger language plpgsql as $$
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT' or old.status is distinct from 'completed' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    new.completed_at := null;
  end if;

  if new.status = 'archived' then
    new.archived_at := coalesce(new.archived_at, now());
  else
    new.archived_at := null;
  end if;
  return new;
end $$;

-- Recurring tasks: completing an instance spawns the next one. The completed
-- instance hands the recurrence over, so toggling it again never duplicates.
create or replace function public.tg_tasks_spawn_recurrence()
returns trigger language plpgsql as $$
declare
  v_step interval;
  v_next timestamptz;
begin
  if new.status = 'completed'
     and old.status is distinct from 'completed'
     and new.recurrence_freq is not null
     and new.due_at is not null then

    v_step := case new.recurrence_freq
      when 'daily'   then make_interval(days   => new.recurrence_interval)
      when 'weekly'  then make_interval(weeks  => new.recurrence_interval)
      when 'monthly' then make_interval(months => new.recurrence_interval)
      when 'yearly'  then make_interval(years  => new.recurrence_interval)
    end;
    v_next := new.due_at + v_step;

    -- Skip missed periods so the next instance is not already overdue.
    while v_next < now() - interval '1 day' loop
      v_next := v_next + v_step;
    end loop;

    if new.recurrence_until is null or v_next::date <= new.recurrence_until then
      insert into public.tasks (
        user_id, project_id, category_id, title, description, status, priority, labels,
        checklist, due_at, due_all_day, position, recurrence_freq, recurrence_interval,
        recurrence_until, recurrence_parent_id
      ) values (
        new.user_id, new.project_id, new.category_id, new.title, new.description, 'todo', new.priority, new.labels,
        coalesce((select jsonb_agg(jsonb_set(item, '{done}', 'false'::jsonb)) from jsonb_array_elements(new.checklist) item), '[]'::jsonb),
        v_next, new.due_all_day, new.position, new.recurrence_freq, new.recurrence_interval,
        new.recurrence_until, coalesce(new.recurrence_parent_id, new.id)
      );
    end if;

    new.recurrence_freq := null;
  end if;
  return new;
end $$;

-- ── goals ──────────────────────────────────────────────────────────────
create table public.goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title          text not null check (char_length(btrim(title)) between 1 and 200),
  description    text check (char_length(description) <= 5000),
  horizon        public.goal_horizon not null default 'short',
  priority       smallint not null default 1 check (priority between 0 and 3),
  status         public.goal_status not null default 'active',
  progress       numeric(5, 2) not null default 0 check (progress between 0 and 100),
  progress_mode  text not null default 'milestones' check (progress_mode in ('milestones', 'manual')),
  start_date     date not null default current_date,
  target_date    date,
  completed_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint goals_dates_order check (target_date is null or target_date >= start_date)
);
create index goals_user_status_idx on public.goals (user_id, status);
create index goals_title_trgm      on public.goals using gin (title extensions.gin_trgm_ops);

create table public.goal_milestones (
  id            uuid primary key default gen_random_uuid(),
  goal_id       uuid not null references public.goals (id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 1 and 200),
  due_date      date,
  done          boolean not null default false,
  completed_at  timestamptz,
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index goal_milestones_goal_idx on public.goal_milestones (goal_id, position);

create table public.goal_progress_logs (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  progress    numeric(5, 2) not null check (progress between 0 and 100),
  note        text check (char_length(note) <= 500),
  created_at  timestamptz not null default now()
);
create index goal_progress_logs_goal_idx on public.goal_progress_logs (goal_id, created_at);

create or replace function public.tg_milestone_timestamps()
returns trigger language plpgsql as $$
begin
  if new.done and (tg_op = 'INSERT' or not old.done) then
    new.completed_at := now();
  elsif not new.done then
    new.completed_at := null;
  end if;
  return new;
end $$;

-- Recompute goal progress from milestones (when goal uses milestone mode).
create or replace function public.tg_milestones_recompute_goal()
returns trigger language plpgsql as $$
declare
  v_goal uuid := coalesce(new.goal_id, old.goal_id);
  v_total int;
  v_done int;
begin
  select count(*), count(*) filter (where done)
    into v_total, v_done
    from public.goal_milestones where goal_id = v_goal;

  update public.goals
     set progress = case when v_total = 0 then 0 else round(v_done::numeric * 100 / v_total, 2) end
   where id = v_goal and progress_mode = 'milestones';
  return null;
end $$;

create or replace function public.tg_goals_progress()
returns trigger language plpgsql as $$
begin
  if new.progress >= 100 and new.status = 'active' then
    new.status := 'completed';
  end if;
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end $$;

-- ── habits ─────────────────────────────────────────────────────────────
create table public.habits (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  description     text check (char_length(description) <= 1000),
  color           text not null default 'accent'
                  check (color in ('neutral', 'accent', 'success', 'warning', 'danger', 'slate')),
  schedule_days   smallint[] not null default '{0,1,2,3,4,5,6}'
                  check (schedule_days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(schedule_days) between 1 and 7),
  target_per_day  smallint not null default 1 check (target_per_day between 1 and 50),
  start_date      date not null default current_date,
  archived_at     timestamptz,
  position        integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index habits_user_idx on public.habits (user_id, position) where archived_at is null;

create table public.habit_logs (
  id          uuid primary key default gen_random_uuid(),
  habit_id    uuid not null references public.habits (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date    date not null,
  count       smallint not null default 1 check (count between 0 and 50),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint habit_logs_one_per_day unique (habit_id, log_date)
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, log_date);

-- ── notes ──────────────────────────────────────────────────────────────
create table public.note_folders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id   uuid references public.note_folders (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint note_folders_not_own_parent check (parent_id is null or parent_id <> id)
);
create index note_folders_user_idx on public.note_folders (user_id, position);

-- Content is stored as a ProseMirror JSON document (never raw HTML) so that
-- no user-supplied markup is ever injected into the DOM. content_text is the
-- plain-text projection used for search.
create table public.notes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  folder_id     uuid references public.note_folders (id) on delete set null,
  title         text not null default '' check (char_length(title) <= 300),
  content       jsonb not null default '{"type": "doc", "content": []}'::jsonb check (jsonb_typeof(content) = 'object'),
  content_text  text not null default '' check (char_length(content_text) <= 500000),
  tags          text[] not null default '{}' check (cardinality(tags) <= 30),
  pinned        boolean not null default false,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index notes_user_updated_idx on public.notes (user_id, updated_at desc);
create index notes_folder_idx       on public.notes (folder_id) where folder_id is not null;
create index notes_tags_gin         on public.notes using gin (tags);
create index notes_title_trgm       on public.notes using gin (title extensions.gin_trgm_ops);
create index notes_text_trgm        on public.notes using gin (content_text extensions.gin_trgm_ops);

-- ── events ─────────────────────────────────────────────────────────────
create table public.events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id      uuid references public.tasks (id) on delete set null,
  title        text not null check (char_length(btrim(title)) between 1 and 300),
  description  text check (char_length(description) <= 5000),
  location     text check (char_length(location) <= 300),
  start_at     timestamptz not null,
  end_at       timestamptz not null,
  all_day      boolean not null default false,
  timezone     text not null default 'UTC' check (char_length(timezone) <= 64),
  rrule        text check (char_length(rrule) <= 500),
  exdates      timestamptz[] not null default '{}',
  color        text not null default 'accent'
               check (color in ('neutral', 'accent', 'success', 'warning', 'danger', 'slate')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint events_time_order check (end_at >= start_at)
);
create index events_user_range_idx on public.events (user_id, start_at, end_at);
create index events_user_rrule_idx on public.events (user_id) where rrule is not null;
create index events_task_idx       on public.events (task_id) where task_id is not null;
create index events_title_trgm     on public.events using gin (title extensions.gin_trgm_ops);

-- ── finance ────────────────────────────────────────────────────────────
create table public.transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type         public.transaction_type not null,
  amount       numeric(14, 2) not null check (amount > 0 and amount < 1000000000000),
  currency     text not null default 'VND' check (currency ~ '^[A-Z]{3}$'),
  category     text not null check (char_length(btrim(category)) between 1 and 60),
  note         text check (char_length(note) <= 500),
  occurred_on  date not null default current_date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index transactions_user_date_idx     on public.transactions (user_id, occurred_on desc);
create index transactions_user_category_idx on public.transactions (user_id, type, category);

create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category    text check (category is null or char_length(btrim(category)) between 1 and 60), -- null = overall budget
  amount      numeric(14, 2) not null check (amount > 0 and amount < 1000000000000),
  month       date not null check (extract(day from month) = 1),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint budgets_unique_per_month unique nulls not distinct (user_id, category, month)
);
create index budgets_user_month_idx on public.budgets (user_id, month);

-- ── notifications ──────────────────────────────────────────────────────
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        public.notification_kind not null,
  template    text check (char_length(template) <= 60),
  params      jsonb not null default '{}'::jsonb,
  title       text not null check (char_length(title) between 1 and 200),
  body        text check (char_length(body) <= 1000),
  link        text check (link is null or (link ~ '^/[A-Za-z0-9/_\-?=&%.]*$' and char_length(link) <= 300)),
  ref_type    text,
  ref_id      uuid,
  dedupe_key  text,
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  constraint notifications_dedupe unique (user_id, dedupe_key)
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx       on public.notifications (user_id) where read_at is null;

-- ── activity_logs ──────────────────────────────────────────────────────
-- Written exclusively by triggers (SECURITY DEFINER). Clients can only read
-- and delete their own history.
create table public.activity_logs (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  entity_type  text not null,
  entity_id    uuid,
  action       text not null check (action in ('created', 'updated', 'deleted', 'completed', 'security')),
  summary      text check (char_length(summary) <= 200),
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index activity_logs_user_created_idx on public.activity_logs (user_id, created_at desc);

-- ── rate_limits (server-only, no client policies) ──────────────────────
create table public.rate_limits (
  key           text primary key check (char_length(key) <= 200),
  hits          integer not null default 0,
  window_start  timestamptz not null default now()
);

-- ═══════════════════════════════════════════════════════════════════════
-- Trigger wiring
-- ═══════════════════════════════════════════════════════════════════════

-- updated_at
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'user_settings', 'task_categories', 'projects', 'tasks', 'goals', 'goal_milestones',
    'habits', 'habit_logs', 'note_folders', 'notes', 'events', 'transactions', 'budgets'
  ] loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.tg_set_updated_at()', t);
  end loop;
end $$;

-- user_id ownership enforcement
do $$
declare t text;
begin
  foreach t in array array[
    'task_categories', 'tasks', 'goals', 'goal_milestones', 'goal_progress_logs', 'habits',
    'habit_logs', 'note_folders', 'notes', 'events', 'transactions', 'budgets'
  ] loop
    execute format('create trigger force_user_id before insert or update on public.%I
                    for each row execute function public.tg_force_user_id()', t);
  end loop;
end $$;

create trigger force_owner_id before insert or update on public.projects
  for each row execute function public.tg_force_owner_id();

create trigger tasks_status_timestamps before insert or update on public.tasks
  for each row execute function public.tg_tasks_status_timestamps();
create trigger tasks_spawn_recurrence before update of status on public.tasks
  for each row execute function public.tg_tasks_spawn_recurrence();

create trigger milestone_timestamps before insert or update on public.goal_milestones
  for each row execute function public.tg_milestone_timestamps();
create trigger milestones_recompute_goal after insert or update of done or delete on public.goal_milestones
  for each row execute function public.tg_milestones_recompute_goal();
create trigger goals_progress before insert or update on public.goals
  for each row execute function public.tg_goals_progress();

-- ═══════════════════════════════════════════════════════════════════════
-- LifeOS — 0002 · Row Level Security
-- Principle: deny by default. Every user-data table has RLS enabled and
-- policies keyed on auth.uid(). Shared projects use role checks through
-- SECURITY DEFINER helpers (avoids recursive policy evaluation).
-- ═══════════════════════════════════════════════════════════════════════

-- ── Defense in depth: anonymous role gets nothing ─────────────────────
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon, public;

-- ── Helper functions (SECURITY DEFINER, fixed search_path) ─────────────
create or replace function public.project_role_of(p_project uuid)
returns public.project_role
language sql stable security definer set search_path = '' as $$
  select pm.role
    from public.project_members pm
   where pm.project_id = p_project
     and pm.user_id = auth.uid()
$$;

create or replace function public.can_view_project(p_project uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members pm
     where pm.project_id = p_project and pm.user_id = auth.uid()
  )
$$;

create or replace function public.can_edit_project(p_project uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members pm
     where pm.project_id = p_project
       and pm.user_id = auth.uid()
       and pm.role in ('owner', 'editor')
  )
$$;

create or replace function public.shares_project_with(p_user uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.project_members a
      join public.project_members b on b.project_id = a.project_id
     where a.user_id = auth.uid() and b.user_id = p_user
  )
$$;

create or replace function public.category_belongs_to(p_category uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.task_categories c where c.id = p_category and c.user_id = p_user)
$$;

revoke execute on function public.project_role_of(uuid), public.can_view_project(uuid),
  public.can_edit_project(uuid), public.shares_project_with(uuid),
  public.category_belongs_to(uuid, uuid) from public, anon;
grant execute on function public.project_role_of(uuid), public.can_view_project(uuid),
  public.can_edit_project(uuid), public.shares_project_with(uuid),
  public.category_belongs_to(uuid, uuid) to authenticated;

-- Owner automatically becomes an 'owner' member of a new project.
create or replace function public.tg_projects_add_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.project_members (project_id, user_id, role, invited_by)
  values (new.id, new.owner_id, 'owner', new.owner_id)
  on conflict (project_id, user_id) do update set role = 'owner';
  return new;
end $$;
revoke execute on function public.tg_projects_add_owner() from public, anon, authenticated;

create trigger projects_add_owner after insert on public.projects
  for each row execute function public.tg_projects_add_owner();

-- ── Enable RLS everywhere ──────────────────────────────────────────────
alter table public.profiles           enable row level security;
alter table public.user_settings      enable row level security;
alter table public.task_categories    enable row level security;
alter table public.projects           enable row level security;
alter table public.project_members    enable row level security;
alter table public.tasks              enable row level security;
alter table public.goals              enable row level security;
alter table public.goal_milestones    enable row level security;
alter table public.goal_progress_logs enable row level security;
alter table public.habits             enable row level security;
alter table public.habit_logs         enable row level security;
alter table public.note_folders       enable row level security;
alter table public.notes              enable row level security;
alter table public.events             enable row level security;
alter table public.transactions       enable row level security;
alter table public.budgets            enable row level security;
alter table public.notifications      enable row level security;
alter table public.activity_logs      enable row level security;
alter table public.rate_limits        enable row level security;  -- intentionally no policies

-- ── profiles ───────────────────────────────────────────────────────────
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_project_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ── user_settings ──────────────────────────────────────────────────────
create policy user_settings_select on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_settings_update on public.user_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ── Simple owner-only tables ───────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['task_categories', 'goals', 'habits', 'note_folders', 'transactions', 'budgets'] loop
    execute format('create policy %1$s_select on public.%1$I for select to authenticated
                    using (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated
                    with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated
                    using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ── Child tables: must also own the parent row ─────────────────────────
create policy goal_milestones_select on public.goal_milestones for select to authenticated
  using (user_id = (select auth.uid()));
create policy goal_milestones_insert on public.goal_milestones for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())));
create policy goal_milestones_update on public.goal_milestones for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())));
create policy goal_milestones_delete on public.goal_milestones for delete to authenticated
  using (user_id = (select auth.uid()));

create policy goal_progress_logs_select on public.goal_progress_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy goal_progress_logs_insert on public.goal_progress_logs for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())));
create policy goal_progress_logs_delete on public.goal_progress_logs for delete to authenticated
  using (user_id = (select auth.uid()));

create policy habit_logs_select on public.habit_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy habit_logs_insert on public.habit_logs for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));
create policy habit_logs_update on public.habit_logs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));
create policy habit_logs_delete on public.habit_logs for delete to authenticated
  using (user_id = (select auth.uid()));

create policy notes_select on public.notes for select to authenticated
  using (user_id = (select auth.uid()));
create policy notes_insert on public.notes for insert to authenticated
  with check (user_id = (select auth.uid())
    and (folder_id is null or exists (select 1 from public.note_folders f where f.id = folder_id and f.user_id = (select auth.uid()))));
create policy notes_update on public.notes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and (folder_id is null or exists (select 1 from public.note_folders f where f.id = folder_id and f.user_id = (select auth.uid()))));
create policy notes_delete on public.notes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy events_select on public.events for select to authenticated
  using (user_id = (select auth.uid()));
create policy events_insert on public.events for insert to authenticated
  with check (user_id = (select auth.uid())
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id)));
create policy events_update on public.events for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id)));
create policy events_delete on public.events for delete to authenticated
  using (user_id = (select auth.uid()));

-- ── projects & members (role-based) ────────────────────────────────────
create policy projects_select on public.projects for select to authenticated
  using (owner_id = (select auth.uid()) or public.can_view_project(id));
create policy projects_insert on public.projects for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy projects_update on public.projects for update to authenticated
  using (public.project_role_of(id) = 'owner') with check (owner_id = (select auth.uid()));
create policy projects_delete on public.projects for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy project_members_select on public.project_members for select to authenticated
  using (public.can_view_project(project_id));
-- Inserts only through add_project_member() (SECURITY DEFINER) or owner trigger.
create policy project_members_update on public.project_members for update to authenticated
  using (public.project_role_of(project_id) = 'owner' and role <> 'owner')
  with check (role <> 'owner');
create policy project_members_delete on public.project_members for delete to authenticated
  using (
    role <> 'owner' and (
      public.project_role_of(project_id) = 'owner'   -- owner removes a member
      or user_id = (select auth.uid())               -- member leaves
    )
  );

-- ── tasks (personal + shared-project) ──────────────────────────────────
create policy tasks_select on public.tasks for select to authenticated
  using (
    user_id = (select auth.uid())
    or (project_id is not null and public.can_view_project(project_id))
  );

create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (project_id is null or public.can_edit_project(project_id))
    and (category_id is null or public.category_belongs_to(category_id, (select auth.uid())))
    and (parent_id is null or exists (
      select 1 from public.tasks p
       where p.id = parent_id and p.project_id is not distinct from tasks.project_id
    ))
  );

create policy tasks_update on public.tasks for update to authenticated
  using (
    (user_id = (select auth.uid()) and project_id is null)
    or (project_id is not null and public.can_edit_project(project_id))
  )
  with check (
    ((user_id = (select auth.uid()) and project_id is null)
      or (project_id is not null and public.can_edit_project(project_id)))
    and (category_id is null or public.category_belongs_to(category_id, user_id))
  );

create policy tasks_delete on public.tasks for delete to authenticated
  using (
    (user_id = (select auth.uid()) and (project_id is null or public.can_edit_project(project_id)))
    or (project_id is not null and public.project_role_of(project_id) = 'owner')
  );

-- ── notifications: read / mark read / delete only ──────────────────────
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
-- Column-level: clients may only change read_at.
revoke insert, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ── activity_logs: read + delete own history only ──────────────────────
create policy activity_logs_select on public.activity_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy activity_logs_delete on public.activity_logs for delete to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update on public.activity_logs from authenticated;

-- rate_limits: no access for clients at all.
revoke all on public.rate_limits from authenticated;

-- profiles: email is mirrored from auth.users by trigger, not client-editable.
revoke insert, update on public.profiles from authenticated;
grant update (full_name, avatar_url, timezone) on public.profiles to authenticated;

-- user_settings: rows are created by trigger only.
revoke insert, delete on public.user_settings from authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- LifeOS — 0003 · Functions, auth hooks, activity log, notifications,
-- session management, analytics, search, rate limiting.
-- All SECURITY DEFINER functions pin search_path = '' and filter by
-- auth.uid() explicitly. Internal helpers are not executable by clients.
-- ═══════════════════════════════════════════════════════════════════════

-- ── New user bootstrap ─────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120),
    left(new.raw_user_meta_data ->> 'avatar_url', 1024)
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;

  insert into public.notifications (user_id, kind, template, title, body, link, dedupe_key)
  values (new.id, 'system', 'welcome', 'Chào mừng đến với LifeOS',
          'Bắt đầu bằng cách tạo công việc, mục tiêu hoặc thói quen đầu tiên.', '/overview', 'welcome')
  on conflict do nothing;
  return new;
end $$;

create or replace function public.handle_user_updated()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
    insert into public.notifications (user_id, kind, template, title, body, link)
    values (new.id, 'security', 'email_changed', 'Email đăng nhập đã thay đổi',
            'Nếu bạn không thực hiện thay đổi này, hãy đổi mật khẩu ngay.', '/security');
    insert into public.activity_logs (user_id, entity_type, action, summary)
    values (new.id, 'account', 'security', 'email_changed');
  end if;

  if new.encrypted_password is distinct from old.encrypted_password and old.encrypted_password is not null then
    insert into public.notifications (user_id, kind, template, title, body, link)
    values (new.id, 'security', 'password_changed', 'Mật khẩu đã được thay đổi',
            'Nếu bạn không thực hiện thay đổi này, hãy khôi phục mật khẩu ngay.', '/security');
    insert into public.activity_logs (user_id, entity_type, action, summary)
    values (new.id, 'account', 'security', 'password_changed');
  end if;
  return new;
end $$;

revoke execute on function public.handle_new_user(), public.handle_user_updated() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
create trigger on_auth_user_updated after update of email, encrypted_password on auth.users
  for each row execute function public.handle_user_updated();

-- ── Activity log (generic trigger) ─────────────────────────────────────
create or replace function public.tg_log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_user    uuid := auth.uid();
  v_entity  text := tg_argv[0];
  v_new     jsonb;
  v_old     jsonb;
  v_row     jsonb;
  v_action  text;
  v_enabled boolean;
  v_ignored text[] := array['updated_at', 'position'];
begin
  if v_user is null then
    return coalesce(new, old);   -- system / service operations are not user activity
  end if;

  select coalesce((s.privacy ->> 'activity_log')::boolean, true)
    into v_enabled from public.user_settings s where s.user_id = v_user;
  if v_enabled is false then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    v_row := to_jsonb(old); v_action := 'deleted';
  else
    v_new := to_jsonb(new); v_row := v_new;
    if tg_op = 'INSERT' then
      v_action := 'created';
    else
      v_old := to_jsonb(old);
      if (v_new - v_ignored) = (v_old - v_ignored) then
        return new;  -- only reordering / timestamp noise
      end if;
      v_action := 'updated';
      if v_entity = 'task' and v_new ->> 'status' = 'completed' and v_old ->> 'status' <> 'completed' then
        v_action := 'completed';
      elsif v_entity = 'goal' and v_new ->> 'status' = 'completed' and v_old ->> 'status' <> 'completed' then
        v_action := 'completed';
      end if;
    end if;
  end if;

  insert into public.activity_logs (user_id, entity_type, entity_id, action, summary, metadata)
  values (
    v_user, v_entity, (v_row ->> 'id')::uuid, v_action,
    left(coalesce(v_row ->> 'title', v_row ->> 'name', v_row ->> 'category'), 200),
    case when v_entity = 'habit_log'
         then jsonb_build_object('habit_id', v_row ->> 'habit_id', 'log_date', v_row ->> 'log_date', 'count', v_row ->> 'count')
         when v_entity = 'transaction'
         then jsonb_build_object('type', v_row ->> 'type')
         else '{}'::jsonb end
  );
  return coalesce(new, old);
end $$;
revoke execute on function public.tg_log_activity() from public, anon, authenticated;

create trigger log_activity after insert or update or delete on public.tasks
  for each row execute function public.tg_log_activity('task');
create trigger log_activity after insert or update or delete on public.projects
  for each row execute function public.tg_log_activity('project');
create trigger log_activity after insert or update or delete on public.goals
  for each row execute function public.tg_log_activity('goal');
create trigger log_activity after insert or update or delete on public.habits
  for each row execute function public.tg_log_activity('habit');
create trigger log_activity after insert or update or delete on public.habit_logs
  for each row execute function public.tg_log_activity('habit_log');
create trigger log_activity after insert or delete on public.notes
  for each row execute function public.tg_log_activity('note');
create trigger log_activity after insert or update or delete on public.events
  for each row execute function public.tg_log_activity('event');
create trigger log_activity after insert or update or delete on public.transactions
  for each row execute function public.tg_log_activity('transaction');

-- Notes autosave very frequently: log at most one 'updated' per note per 10 min.
create or replace function public.tg_log_note_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if new.title is not distinct from old.title and new.content_text is not distinct from old.content_text
     and new.archived_at is not distinct from old.archived_at then
    return new;
  end if;
  if not exists (
    select 1 from public.activity_logs a
     where a.user_id = auth.uid() and a.entity_id = new.id and a.action = 'updated'
       and a.created_at > now() - interval '10 minutes'
  ) and coalesce((select (s.privacy ->> 'activity_log')::boolean from public.user_settings s where s.user_id = auth.uid()), true) then
    insert into public.activity_logs (user_id, entity_type, entity_id, action, summary)
    values (auth.uid(), 'note', new.id, 'updated', left(nullif(new.title, ''), 200));
  end if;
  return new;
end $$;
revoke execute on function public.tg_log_note_update() from public, anon, authenticated;
create trigger log_note_update after update on public.notes
  for each row execute function public.tg_log_note_update();

-- ── Goal progress history + completion notification ────────────────────
create or replace function public.tg_goals_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.progress is distinct from old.progress then
    insert into public.goal_progress_logs (goal_id, user_id, progress)
    values (new.id, new.user_id, new.progress);
  end if;

  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    insert into public.notifications (user_id, kind, template, params, title, body, link, ref_type, ref_id, dedupe_key)
    select new.user_id, 'goal', 'goal_completed', jsonb_build_object('title', new.title),
           'Hoàn thành mục tiêu', new.title, '/goals?goal=' || new.id, 'goal', new.id,
           'goal_completed:' || new.id || ':' || to_char(now(), 'YYYYMMDD')
     where coalesce((select (s.notification_prefs ->> 'goal')::boolean from public.user_settings s where s.user_id = new.user_id), true)
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.tg_goals_history() from public, anon, authenticated;
create trigger goals_history after insert or update of progress, status on public.goals
  for each row execute function public.tg_goals_history();

-- ── Notification generation (deadlines, goal targets) ──────────────────
create or replace function public._generate_notifications_for(p_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_prefs    jsonb;
  v_hours    int;
  v_inserted int := 0;
  v_n        int;
begin
  select s.notification_prefs into v_prefs from public.user_settings s where s.user_id = p_user;
  v_prefs := coalesce(v_prefs, '{}'::jsonb);
  v_hours := least(greatest(coalesce((v_prefs ->> 'deadline_hours')::int, 24), 1), 168);

  if coalesce((v_prefs ->> 'deadline')::boolean, true) then
    -- Upcoming deadlines
    insert into public.notifications (user_id, kind, template, params, title, body, link, ref_type, ref_id, dedupe_key)
    select p_user, 'deadline', 'task_due_soon',
           jsonb_build_object('title', t.title, 'due_at', t.due_at),
           'Sắp đến hạn', t.title, '/tasks?task=' || t.id, 'task', t.id,
           'task_due:' || t.id || ':' || to_char(t.due_at at time zone 'UTC', 'YYYYMMDDHH24MI')
      from public.tasks t
     where t.user_id = p_user and t.parent_id is null
       and t.status not in ('completed', 'archived')
       and t.due_at between now() and now() + make_interval(hours => v_hours)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics v_n = row_count; v_inserted := v_inserted + v_n;

    -- Overdue
    insert into public.notifications (user_id, kind, template, params, title, body, link, ref_type, ref_id, dedupe_key)
    select p_user, 'deadline', 'task_overdue',
           jsonb_build_object('title', t.title, 'due_at', t.due_at),
           'Đã quá hạn', t.title, '/tasks?task=' || t.id, 'task', t.id,
           'task_overdue:' || t.id || ':' || to_char(t.due_at at time zone 'UTC', 'YYYYMMDDHH24MI')
      from public.tasks t
     where t.user_id = p_user and t.parent_id is null
       and t.status not in ('completed', 'archived')
       and t.due_at < now() and t.due_at > now() - interval '30 days'
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics v_n = row_count; v_inserted := v_inserted + v_n;
  end if;

  if coalesce((v_prefs ->> 'goal')::boolean, true) then
    insert into public.notifications (user_id, kind, template, params, title, body, link, ref_type, ref_id, dedupe_key)
    select p_user, 'goal', 'goal_target_soon',
           jsonb_build_object('title', g.title, 'target_date', g.target_date, 'progress', g.progress),
           'Mục tiêu sắp đến hạn', g.title, '/goals?goal=' || g.id, 'goal', g.id,
           'goal_due:' || g.id || ':' || g.target_date
      from public.goals g
     where g.user_id = p_user and g.status = 'active'
       and g.target_date between current_date and current_date + 7
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics v_n = row_count; v_inserted := v_inserted + v_n;
  end if;

  -- Housekeeping: read notifications older than 90 days are removed.
  delete from public.notifications n
   where n.user_id = p_user and n.read_at is not null and n.created_at < now() - interval '90 days';

  return v_inserted;
end $$;
revoke execute on function public._generate_notifications_for(uuid) from public, anon, authenticated;

create or replace function public.generate_my_notifications()
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  return public._generate_notifications_for(auth.uid());
end $$;
revoke execute on function public.generate_my_notifications() from public, anon;
grant execute on function public.generate_my_notifications() to authenticated;

-- Optional: schedule for all users with pg_cron (see docs/SUPABASE.md).
create or replace function public.generate_all_notifications()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_total int := 0;
begin
  for r in select id from auth.users where deleted_at is null loop
    v_total := v_total + public._generate_notifications_for(r.id);
  end loop;
  return v_total;
end $$;
revoke execute on function public.generate_all_notifications() from public, anon, authenticated;

-- ── Session management (reads Supabase Auth's real session table) ──────
create or replace function public.list_my_sessions()
returns table (
  id uuid, created_at timestamptz, updated_at timestamptz, refreshed_at timestamptz,
  user_agent text, ip text, aal text, not_after timestamptz, is_current boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, s.updated_at,
         s.refreshed_at::timestamptz,
         s.user_agent, host(s.ip), s.aal::text, s.not_after,
         s.id::text = (auth.jwt() ->> 'session_id')
    from auth.sessions s
   where s.user_id = auth.uid()
   order by coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at) desc
$$;
revoke execute on function public.list_my_sessions() from public, anon;
grant execute on function public.list_my_sessions() to authenticated;

-- Revoke one specific session (refresh tokens cascade). The current session
-- must be ended through normal sign-out.
create or replace function public.revoke_my_session(p_session uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_session::text = (auth.jwt() ->> 'session_id') then
    raise exception 'cannot_revoke_current_session' using errcode = '22023';
  end if;

  delete from auth.sessions s where s.id = p_session and s.user_id = auth.uid();
  get diagnostics v_count = row_count;

  if v_count > 0 then
    insert into public.activity_logs (user_id, entity_type, entity_id, action, summary)
    values (auth.uid(), 'session', p_session, 'security', 'session_revoked');
  end if;
  return v_count > 0;
end $$;
revoke execute on function public.revoke_my_session(uuid) from public, anon;
grant execute on function public.revoke_my_session(uuid) to authenticated;

-- Auth audit trail (only rows Supabase Auth actually recorded for this user).
create or replace function public.my_auth_events(p_limit int default 50)
returns table (created_at timestamptz, action text, ip text)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query
    select a.created_at, (a.payload ->> 'action')::text, nullif(a.ip_address, '')::text
      from auth.audit_log_entries a
     where a.payload ->> 'actor_id' = auth.uid()::text
     order by a.created_at desc
     limit least(greatest(p_limit, 1), 200);
exception when undefined_table or insufficient_privilege then
  return;  -- audit log not available on this instance
end $$;
revoke execute on function public.my_auth_events(int) from public, anon;
grant execute on function public.my_auth_events(int) to authenticated;

-- ── Project sharing ────────────────────────────────────────────────────
create or replace function public.add_project_member(p_project uuid, p_email text, p_role public.project_role)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_target uuid;
  v_project_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if public.project_role_of(p_project) is distinct from 'owner' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'invalid_role' using errcode = '22023';
  end if;

  select u.id into v_target from auth.users u
   where lower(u.email) = lower(btrim(p_email)) and u.deleted_at is null and u.email_confirmed_at is not null;
  if v_target is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if v_target = auth.uid() then
    raise exception 'already_owner' using errcode = '22023';
  end if;

  insert into public.project_members (project_id, user_id, role, invited_by)
  values (p_project, v_target, p_role, auth.uid())
  on conflict (project_id, user_id) do update set role = excluded.role;

  select name into v_project_name from public.projects where id = p_project;
  insert into public.notifications (user_id, kind, template, params, title, body, link, ref_type, ref_id, dedupe_key)
  values (v_target, 'system', 'project_shared', jsonb_build_object('project', v_project_name),
          'Bạn được thêm vào một dự án', v_project_name, '/projects?project=' || p_project, 'project', p_project,
          'project_shared:' || p_project)
  on conflict (user_id, dedupe_key) do nothing;

  return v_target;
end $$;
revoke execute on function public.add_project_member(uuid, text, public.project_role) from public, anon;
grant execute on function public.add_project_member(uuid, text, public.project_role) to authenticated;

-- ── Rate limiting (server-side only, via service role) ─────────────────
create or replace function public.rate_limit_hit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_hits int;
begin
  insert into public.rate_limits as r (key, hits, window_start)
  values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;

  -- opportunistic cleanup
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_limit;
end $$;
revoke execute on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;

-- ── Global search (SECURITY INVOKER → RLS applies) ─────────────────────
create or replace function public.search_everything(p_query text, p_limit int default 8)
returns table (kind text, id uuid, title text, snippet text, updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with q as (
    select '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat,
           least(greatest(p_limit, 1), 25) as lim
  )
  (select 'task', t.id, t.title, left(coalesce(t.description, ''), 140), t.updated_at
     from public.tasks t, q
    where t.status <> 'archived' and (t.title ilike q.pat or t.description ilike q.pat)
    order by t.updated_at desc limit (select lim from q))
  union all
  (select 'note', n.id, coalesce(nullif(n.title, ''), 'Không tiêu đề'), left(n.content_text, 140), n.updated_at
     from public.notes n, q
    where n.archived_at is null and (n.title ilike q.pat or n.content_text ilike q.pat or exists (select 1 from unnest(n.tags) tg where tg ilike q.pat))
    order by n.updated_at desc limit (select lim from q))
  union all
  (select 'project', p.id, p.name, left(coalesce(p.description, ''), 140), p.updated_at
     from public.projects p, q
    where p.name ilike q.pat or p.description ilike q.pat
    order by p.updated_at desc limit (select lim from q))
  union all
  (select 'goal', g.id, g.title, left(coalesce(g.description, ''), 140), g.updated_at
     from public.goals g, q
    where g.title ilike q.pat or g.description ilike q.pat
    order by g.updated_at desc limit (select lim from q))
  union all
  (select 'event', e.id, e.title, to_char(e.start_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), e.updated_at
     from public.events e, q
    where e.title ilike q.pat or e.description ilike q.pat or e.location ilike q.pat
    order by e.start_at desc limit (select lim from q))
$$;
grant execute on function public.search_everything(text, int) to authenticated;

-- ── Analytics (SECURITY INVOKER + explicit user filter) ────────────────
create or replace function public.stats_tasks_daily(p_from date, p_to date, p_tz text default 'UTC')
returns table (day date, created integer, completed integer)
language sql stable security invoker set search_path = '' as $$
  with days as (
    select d::date as day from generate_series(p_from, least(p_to, p_from + 400), interval '1 day') d
  )
  select days.day,
         (select count(*)::int from public.tasks t
           where t.user_id = auth.uid() and t.parent_id is null
             and (t.created_at at time zone p_tz)::date = days.day),
         (select count(*)::int from public.tasks t
           where t.user_id = auth.uid() and t.parent_id is null and t.completed_at is not null
             and (t.completed_at at time zone p_tz)::date = days.day)
    from days order by days.day
$$;

create or replace function public.stats_task_summary(p_from timestamptz, p_to timestamptz)
returns table (created integer, completed integer, completed_on_time integer, open_now integer, overdue_now integer)
language sql stable security invoker set search_path = '' as $$
  select
    count(*) filter (where t.created_at between p_from and p_to)::int,
    count(*) filter (where t.completed_at between p_from and p_to)::int,
    count(*) filter (where t.completed_at between p_from and p_to and (t.due_at is null or t.completed_at <= t.due_at))::int,
    count(*) filter (where t.status in ('backlog', 'todo', 'in_progress'))::int,
    count(*) filter (where t.status in ('backlog', 'todo', 'in_progress') and t.due_at < now())::int
  from public.tasks t
  where t.user_id = auth.uid() and t.parent_id is null
$$;

create or replace function public.stats_activity(p_from timestamptz, p_to timestamptz, p_tz text default 'UTC')
returns table (dow integer, hour integer, events integer)
language sql stable security invoker set search_path = '' as $$
  select extract(dow from a.created_at at time zone p_tz)::int,
         extract(hour from a.created_at at time zone p_tz)::int,
         count(*)::int
    from public.activity_logs a
   where a.user_id = auth.uid() and a.created_at between p_from and p_to
   group by 1, 2
$$;

create or replace function public.stats_active_days(p_from timestamptz, p_to timestamptz, p_tz text default 'UTC')
returns table (day date, events integer, first_at timestamptz, last_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select (a.created_at at time zone p_tz)::date, count(*)::int, min(a.created_at), max(a.created_at)
    from public.activity_logs a
   where a.user_id = auth.uid() and a.created_at between p_from and p_to
   group by 1 order by 1
$$;

create or replace function public.stats_finance_monthly(p_from date, p_to date)
returns table (month date, income numeric, expense numeric)
language sql stable security invoker set search_path = '' as $$
  with months as (
    select date_trunc('month', m)::date as month
      from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') m
  )
  select months.month,
         coalesce(sum(t.amount) filter (where t.type = 'income'), 0),
         coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)
    from months
    left join public.transactions t
      on t.user_id = auth.uid() and date_trunc('month', t.occurred_on)::date = months.month
   group by months.month order by months.month
$$;

create or replace function public.stats_finance_categories(p_from date, p_to date, p_type public.transaction_type default 'expense')
returns table (category text, total numeric, tx_count integer)
language sql stable security invoker set search_path = '' as $$
  select t.category, sum(t.amount), count(*)::int
    from public.transactions t
   where t.user_id = auth.uid() and t.type = p_type and t.occurred_on between p_from and p_to
   group by t.category order by 2 desc
$$;

grant execute on function
  public.stats_tasks_daily(date, date, text),
  public.stats_task_summary(timestamptz, timestamptz),
  public.stats_activity(timestamptz, timestamptz, text),
  public.stats_active_days(timestamptz, timestamptz, text),
  public.stats_finance_monthly(date, date),
  public.stats_finance_categories(date, date, public.transaction_type)
to authenticated;

-- ── Realtime: live notification center ─────────────────────────────────
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end $$;

-- ═══════════════════════════════════════════════════════════════════════
-- LifeOS — 0004 · Storage (avatars)
-- Files live under avatars/<user_id>/<file>. Users can only write inside
-- their own folder. Bucket is public-read so avatar URLs can be rendered
-- by project collaborators; paths contain no sensitive data.
-- ═══════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_public_read on storage.objects for select
  using (bucket_id = 'avatars');

create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

