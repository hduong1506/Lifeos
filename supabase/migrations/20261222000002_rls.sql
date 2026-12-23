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
