-- ═══════════════════════════════════════════════════════════════════════
-- LifeOS RLS & authorization tests (pgTAP)
-- Run: supabase test db
-- Every test runs inside a transaction that is rolled back.
-- ═══════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(34);

-- ── Fixtures (as superuser) ────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'alice@lifeos.test', '', now(), '{}', '{"full_name":"Alice"}', now(), now()),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'bob@lifeos.test', '', now(), '{}', '{"full_name":"Bob"}', now(), now());

-- 1-2: signup trigger bootstraps profile + settings
select is((select count(*)::int from public.profiles where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')), 2, 'profiles created by signup trigger');
select is((select count(*)::int from public.user_settings where user_id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')), 2, 'settings created by signup trigger');

-- ── Act as Alice ───────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- 3: client-supplied user_id is ignored
insert into public.tasks (id, user_id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Alice private task');
select is((select user_id from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          '11111111-1111-1111-1111-111111111111'::uuid, 'spoofed user_id is overwritten with auth.uid()');

insert into public.transactions (id, type, amount, category) values ('aaaaaaaa-0000-0000-0000-000000000002', 'expense', 120000, 'Ăn uống');
insert into public.notes (id, title, content_text) values ('aaaaaaaa-0000-0000-0000-000000000003', 'Secret', 'diary');
insert into public.habits (id, name) values ('aaaaaaaa-0000-0000-0000-000000000004', 'Read');
insert into public.goals (id, title) values ('aaaaaaaa-0000-0000-0000-000000000005', 'Run 10k');
insert into public.events (id, title, start_at, end_at) values ('aaaaaaaa-0000-0000-0000-000000000006', 'Doctor', now(), now() + interval '1 hour');
insert into public.budgets (category, amount, month) values ('Ăn uống', 3000000, date_trunc('month', now())::date);

-- 4: Alice sees her own data
select is((select count(*)::int from public.tasks), 1, 'owner sees own task');

-- 5: activity logged by trigger
select ok((select count(*) from public.activity_logs) > 0, 'activity log written by trigger');

-- 6-7: goal milestones drive progress
insert into public.goal_milestones (goal_id, title, done) values
  ('aaaaaaaa-0000-0000-0000-000000000005', 'Run 5k', true),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'Run 8k', false);
select is((select progress from public.goals where id = 'aaaaaaaa-0000-0000-0000-000000000005'), 50.00::numeric, 'milestones recompute goal progress');
select ok((select count(*) from public.goal_progress_logs where goal_id = 'aaaaaaaa-0000-0000-0000-000000000005') >= 2, 'progress history recorded');

-- 8: recurring task spawns next instance on completion
insert into public.tasks (id, title, due_at, recurrence_freq) values
  ('aaaaaaaa-0000-0000-0000-000000000007', 'Weekly review', now() + interval '1 day', 'weekly');
update public.tasks set status = 'completed' where id = 'aaaaaaaa-0000-0000-0000-000000000007';
select is((select count(*)::int from public.tasks where recurrence_parent_id = 'aaaaaaaa-0000-0000-0000-000000000007' and status = 'todo'), 1, 'recurring task spawns next instance');

-- 9: completing again does not duplicate
update public.tasks set status = 'todo' where id = 'aaaaaaaa-0000-0000-0000-000000000007';
update public.tasks set status = 'completed' where id = 'aaaaaaaa-0000-0000-0000-000000000007';
select is((select count(*)::int from public.tasks where recurrence_parent_id = 'aaaaaaaa-0000-0000-0000-000000000007'), 1, 're-completing does not duplicate recurrence');

-- Alice creates a project with a task
insert into public.projects (id, name) values ('bbbbbbbb-0000-0000-0000-000000000001', 'Shared house');
insert into public.tasks (id, title, project_id) values ('bbbbbbbb-0000-0000-0000-000000000002', 'Fix sink', 'bbbbbbbb-0000-0000-0000-000000000001');

-- 10: owner membership auto-created
select is((select role::text from public.project_members where project_id = 'bbbbbbbb-0000-0000-0000-000000000001'
           and user_id = '11111111-1111-1111-1111-111111111111'), 'owner', 'project owner auto-added as member');

-- ── Act as Bob ─────────────────────────────────────────────────────────
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

-- 11-18: cannot read Alice's data
select is((select count(*)::int from public.tasks),         0, 'other user cannot read tasks');
select is((select count(*)::int from public.transactions),  0, 'other user cannot read transactions');
select is((select count(*)::int from public.budgets),       0, 'other user cannot read budgets');
select is((select count(*)::int from public.notes),         0, 'other user cannot read notes');
select is((select count(*)::int from public.goals),         0, 'other user cannot read goals');
select is((select count(*)::int from public.events),        0, 'other user cannot read events');
select is((select count(*)::int from public.projects),      0, 'other user cannot read unshared projects');
select is((select count(*)::int from public.profiles),      1, 'other user sees only own profile');

-- 19: cannot read Alice's activity log
select is((select count(*)::int from public.activity_logs where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'activity logs isolated');

-- 20-21: write attempts on Alice's rows silently affect nothing
update public.tasks set title = 'hacked' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
delete from public.notes where id = 'aaaaaaaa-0000-0000-0000-000000000003';
update public.profiles set full_name = 'hacked' where id = '11111111-1111-1111-1111-111111111111';

-- 20: cannot log a habit on someone else's habit
select throws_ok(
  $$ insert into public.habit_logs (habit_id, log_date) values ('aaaaaaaa-0000-0000-0000-000000000004', current_date) $$,
  '42501', null, 'cannot log on another user''s habit');

-- 21: cannot attach milestone to another user's goal
select throws_ok(
  $$ insert into public.goal_milestones (goal_id, title) values ('aaaaaaaa-0000-0000-0000-000000000005', 'x') $$,
  '42501', null, 'cannot add milestone to another user''s goal');

-- 22: cannot forge notifications
select throws_ok(
  $$ insert into public.notifications (user_id, kind, title) values ('11111111-1111-1111-1111-111111111111', 'system', 'phish') $$,
  '42501', null, 'clients cannot insert notifications');

-- 23: cannot touch rate limit internals
select throws_ok($$ select public.rate_limit_hit('x', 1, 60) $$, '42501', null, 'rate limiter not callable by clients');

-- 24: cannot add members to a project they don't own
select throws_ok(
  $$ select public.add_project_member('bbbbbbbb-0000-0000-0000-000000000001', 'bob@lifeos.test', 'editor') $$,
  '42501', null, 'non-owner cannot add project members');

-- 25: cannot insert task into a project they're not a member of
select throws_ok(
  $$ insert into public.tasks (title, project_id) values ('intrude', 'bbbbbbbb-0000-0000-0000-000000000001') $$,
  '42501', null, 'cannot create tasks in foreign project');

-- ── Back to Alice: verify nothing changed, then share project ──────────
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- 26-27
select is((select title from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'Alice private task', 'foreign update had no effect');
select is((select count(*)::int from public.notes where id = 'aaaaaaaa-0000-0000-0000-000000000003'), 1, 'foreign delete had no effect');

select public.add_project_member('bbbbbbbb-0000-0000-0000-000000000001', 'bob@lifeos.test', 'viewer');

-- ── Bob as viewer ──────────────────────────────────────────────────────
set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

-- 28: viewer sees shared project task but not Alice's private tasks
select is((select count(*)::int from public.tasks), 1, 'viewer sees only shared project tasks');

-- 29: viewer cannot edit
update public.tasks set title = 'viewer edit' where id = 'bbbbbbbb-0000-0000-0000-000000000002';
select is((select title from public.tasks where id = 'bbbbbbbb-0000-0000-0000-000000000002'), 'Fix sink', 'viewer cannot edit shared tasks');

-- 30: viewer cannot escalate own role
update public.project_members set role = 'editor' where user_id = '22222222-2222-2222-2222-222222222222';
select is((select role::text from public.project_members where user_id = '22222222-2222-2222-2222-222222222222'), 'viewer', 'viewer cannot escalate role');

-- 31: collaborators can see each other's profile
select is((select count(*)::int from public.profiles), 2, 'collaborators see each other''s profile');

-- ── Alice promotes Bob to editor ───────────────────────────────────────
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
update public.project_members set role = 'editor' where user_id = '22222222-2222-2222-2222-222222222222';

set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
-- 32: editor can create tasks in project
select lives_ok(
  $$ insert into public.tasks (title, project_id) values ('Buy pipe', 'bbbbbbbb-0000-0000-0000-000000000001') $$,
  'editor can create project tasks');

-- 33: notifications — only read_at is writable
select throws_ok(
  $$ update public.notifications set title = 'x' $$,
  '42501', null, 'notification content is immutable for clients');

-- ── Anonymous ──────────────────────────────────────────────────────────
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
-- 34
select throws_ok($$ select count(*) from public.tasks $$, '42501', null, 'anon has no table access');

select * from finish();
rollback;
