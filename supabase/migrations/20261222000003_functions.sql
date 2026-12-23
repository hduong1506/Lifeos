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
