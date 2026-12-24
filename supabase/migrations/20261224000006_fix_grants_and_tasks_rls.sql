-- ═══════════════════════════════════════════════════════════════════════
-- LifeOS — 0006 · Explicit Grants for `authenticated` + Fix `tasks` RLS recursion
-- Safe & idempotent: can be run multiple times without side effects.
-- ═══════════════════════════════════════════════════════════════════════

-- 1. Grant schema usage + table privileges to `authenticated`
--    (Required when Supabase project was created without auto-grant default privileges.)
grant usage on schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant select, insert, update, delete on
  public.task_categories,
  public.projects,
  public.tasks,
  public.goals,
  public.goal_milestones,
  public.goal_progress_logs,
  public.habits,
  public.habit_logs,
  public.note_folders,
  public.notes,
  public.events,
  public.transactions,
  public.budgets,
  public.nexus_graphs,
  public.nexus_nodes,
  public.nexus_edges,
  public.nexus_learning_paths,
  public.nexus_learning_steps
to authenticated;

-- Restricted tables (preserve least-privilege rules from 0002_rls.sql)
grant select, update, delete on public.project_members to authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, avatar_url, timezone) on public.profiles to authenticated;

grant select, update on public.user_settings to authenticated;

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant select, delete on public.activity_logs to authenticated;

-- Ensure anon still has zero access and rate_limits remains server-only
revoke all on all tables in schema public from anon;
revoke all on public.rate_limits from authenticated;

-- 2. Fix infinite recursion in `tasks_insert` RLS policy (code 42P17)
--    Use a SECURITY DEFINER helper so checking `parent_id` does not re-enter `tasks` RLS.
create or replace function public.task_parent_valid(p_parent uuid, p_project uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks p
     where p.id = p_parent
       and p.project_id is not distinct from p_project
       and (p.user_id = auth.uid() or (p.project_id is not null and public.can_edit_project(p.project_id)))
  )
$$;
revoke execute on function public.task_parent_valid(uuid, uuid) from public, anon;
grant execute on function public.task_parent_valid(uuid, uuid) to authenticated;

drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (project_id is null or public.can_edit_project(project_id))
    and (category_id is null or public.category_belongs_to(category_id, (select auth.uid())))
    and (parent_id is null or public.task_parent_valid(parent_id, project_id))
  );

-- 3. Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';
