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
