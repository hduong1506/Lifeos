-- ═══════════════════════════════════════════════════════════════════════
-- LifeOS — 0005 · NEXUS Knowledge Graph
-- Non-destructive, append-only migration. Preserves all existing tables.
-- Rollback: drop tables nexus_learning_steps, nexus_learning_paths,
--   nexus_edges, nexus_nodes, nexus_graphs; drop types nexus_node_type,
--   nexus_step_status.
-- ═══════════════════════════════════════════════════════════════════════

create type public.nexus_node_type as enum ('topic', 'concept', 'note', 'document', 'idea', 'question');
create type public.nexus_step_status as enum ('not_started', 'in_progress', 'completed');

-- ── nexus_graphs ───────────────────────────────────────────────────────
create table public.nexus_graphs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 160),
  description text check (char_length(description) <= 2000),
  settings    jsonb not null default '{"zoom": 1, "panX": 0, "panY": 0, "showLabels": true}'::jsonb
              check (jsonb_typeof(settings) = 'object'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index nexus_graphs_user_idx on public.nexus_graphs (user_id, updated_at desc);

-- ── nexus_nodes ────────────────────────────────────────────────────────
create table public.nexus_nodes (
  id          uuid primary key default gen_random_uuid(),
  graph_id    uuid not null references public.nexus_graphs (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  node_type   public.nexus_node_type not null default 'concept',
  summary     text check (char_length(summary) <= 1000),
  content     text check (char_length(content) <= 50000),
  category    text check (char_length(category) <= 80),
  tags        text[] not null default '{}' check (cardinality(tags) <= 30),
  pos_x       double precision not null default 0,
  pos_y       double precision not null default 0,
  note_id     uuid references public.notes (id) on delete set null,
  project_id  uuid references public.projects (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index nexus_nodes_graph_idx   on public.nexus_nodes (graph_id);
create index nexus_nodes_user_idx    on public.nexus_nodes (user_id, updated_at desc);
create index nexus_nodes_tags_gin    on public.nexus_nodes using gin (tags);
create index nexus_nodes_title_trgm  on public.nexus_nodes using gin (title extensions.gin_trgm_ops);
create index nexus_nodes_note_idx    on public.nexus_nodes (note_id) where note_id is not null;
create index nexus_nodes_project_idx on public.nexus_nodes (project_id) where project_id is not null;

-- ── nexus_edges ────────────────────────────────────────────────────────
create table public.nexus_edges (
  id          uuid primary key default gen_random_uuid(),
  graph_id    uuid not null references public.nexus_graphs (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_id   uuid not null references public.nexus_nodes (id) on delete cascade,
  target_id   uuid not null references public.nexus_nodes (id) on delete cascade,
  relation    text not null default 'Liên quan đến' check (char_length(btrim(relation)) between 1 and 80),
  created_at  timestamptz not null default now(),
  constraint nexus_edges_no_self_loop check (source_id <> target_id),
  constraint nexus_edges_unique_pair unique (graph_id, source_id, target_id, relation)
);
create index nexus_edges_graph_idx  on public.nexus_edges (graph_id);
create index nexus_edges_source_idx on public.nexus_edges (source_id);
create index nexus_edges_target_idx on public.nexus_edges (target_id);

-- ── nexus_learning_paths ───────────────────────────────────────────────
create table public.nexus_learning_paths (
  id          uuid primary key default gen_random_uuid(),
  graph_id    uuid not null references public.nexus_graphs (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (char_length(description) <= 2000),
  goal_id     uuid references public.goals (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index nexus_learning_paths_graph_idx on public.nexus_learning_paths (graph_id, updated_at desc);

-- ── nexus_learning_steps ───────────────────────────────────────────────
create table public.nexus_learning_steps (
  id           uuid primary key default gen_random_uuid(),
  path_id      uuid not null references public.nexus_learning_paths (id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  node_id      uuid references public.nexus_nodes (id) on delete set null,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  objective    text check (char_length(objective) <= 500),
  description  text check (char_length(description) <= 4000),
  prerequisite text check (char_length(prerequisite) <= 300),
  status       public.nexus_step_status not null default 'not_started',
  notes        text check (char_length(notes) <= 4000),
  position     integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index nexus_learning_steps_path_idx on public.nexus_learning_steps (path_id, position);

-- ── Triggers (updated_at, force_user_id, activity log) ─────────────────
do $$
declare t text;
begin
  foreach t in array array['nexus_graphs', 'nexus_nodes', 'nexus_learning_paths', 'nexus_learning_steps'] loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.tg_set_updated_at()', t);
  end loop;
  foreach t in array array['nexus_graphs', 'nexus_nodes', 'nexus_edges', 'nexus_learning_paths', 'nexus_learning_steps'] loop
    execute format('create trigger force_user_id before insert or update on public.%I
                    for each row execute function public.tg_force_user_id()', t);
  end loop;
end $$;

create trigger log_activity after insert or delete on public.nexus_nodes
  for each row execute function public.tg_log_activity('nexus_node');
create trigger log_activity after insert or update of status or delete on public.nexus_learning_steps
  for each row execute function public.tg_log_activity('nexus_step');

-- ── Row Level Security ─────────────────────────────────────────────────
revoke all on public.nexus_graphs, public.nexus_nodes, public.nexus_edges,
  public.nexus_learning_paths, public.nexus_learning_steps from anon;
grant select, insert, update, delete on public.nexus_graphs, public.nexus_nodes, public.nexus_edges,
  public.nexus_learning_paths, public.nexus_learning_steps to authenticated;

alter table public.nexus_graphs         enable row level security;
alter table public.nexus_nodes          enable row level security;
alter table public.nexus_edges          enable row level security;
alter table public.nexus_learning_paths enable row level security;
alter table public.nexus_learning_steps enable row level security;

-- nexus_graphs
create policy nexus_graphs_select on public.nexus_graphs for select to authenticated using (user_id = (select auth.uid()));
create policy nexus_graphs_insert on public.nexus_graphs for insert to authenticated with check (user_id = (select auth.uid()));
create policy nexus_graphs_update on public.nexus_graphs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexus_graphs_delete on public.nexus_graphs for delete to authenticated using (user_id = (select auth.uid()));

-- nexus_nodes (must own graph + optional linked note/project)
create policy nexus_nodes_select on public.nexus_nodes for select to authenticated using (user_id = (select auth.uid()));
create policy nexus_nodes_insert on public.nexus_nodes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.nexus_graphs g where g.id = graph_id and g.user_id = (select auth.uid()))
    and (note_id is null or exists (select 1 from public.notes n where n.id = note_id and n.user_id = (select auth.uid())))
    and (project_id is null or public.can_view_project(project_id))
  );
create policy nexus_nodes_update on public.nexus_nodes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.nexus_graphs g where g.id = graph_id and g.user_id = (select auth.uid()))
    and (note_id is null or exists (select 1 from public.notes n where n.id = note_id and n.user_id = (select auth.uid())))
    and (project_id is null or public.can_view_project(project_id))
  );
create policy nexus_nodes_delete on public.nexus_nodes for delete to authenticated using (user_id = (select auth.uid()));

-- nexus_edges (must own graph and both endpoint nodes in the same graph)
create policy nexus_edges_select on public.nexus_edges for select to authenticated using (user_id = (select auth.uid()));
create policy nexus_edges_insert on public.nexus_edges for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.nexus_nodes s where s.id = source_id and s.graph_id = graph_id and s.user_id = (select auth.uid()))
    and exists (select 1 from public.nexus_nodes t where t.id = target_id and t.graph_id = graph_id and t.user_id = (select auth.uid()))
  );
create policy nexus_edges_update on public.nexus_edges for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexus_edges_delete on public.nexus_edges for delete to authenticated using (user_id = (select auth.uid()));

-- nexus_learning_paths
create policy nexus_learning_paths_select on public.nexus_learning_paths for select to authenticated using (user_id = (select auth.uid()));
create policy nexus_learning_paths_insert on public.nexus_learning_paths for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.nexus_graphs g where g.id = graph_id and g.user_id = (select auth.uid()))
    and (goal_id is null or exists (select 1 from public.goals gl where gl.id = goal_id and gl.user_id = (select auth.uid())))
  );
create policy nexus_learning_paths_update on public.nexus_learning_paths for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexus_learning_paths_delete on public.nexus_learning_paths for delete to authenticated using (user_id = (select auth.uid()));

-- nexus_learning_steps
create policy nexus_learning_steps_select on public.nexus_learning_steps for select to authenticated using (user_id = (select auth.uid()));
create policy nexus_learning_steps_insert on public.nexus_learning_steps for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.nexus_learning_paths lp where lp.id = path_id and lp.user_id = (select auth.uid()))
  );
create policy nexus_learning_steps_update on public.nexus_learning_steps for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexus_learning_steps_delete on public.nexus_learning_steps for delete to authenticated using (user_id = (select auth.uid()));

-- ── Extend global search to include NEXUS nodes ────────────────────────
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
  union all
  (select 'nexus', nn.id, nn.title, left(coalesce(nn.summary, nn.content, ''), 140), nn.updated_at
     from public.nexus_nodes nn, q
    where nn.title ilike q.pat or nn.summary ilike q.pat or nn.content ilike q.pat
       or exists (select 1 from unnest(nn.tags) tg where tg ilike q.pat)
    order by nn.updated_at desc limit (select lim from q))
$$;
grant execute on function public.search_everything(text, int) to authenticated;
