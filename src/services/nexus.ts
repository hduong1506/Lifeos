import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type {
  NexusEdge,
  NexusGraph,
  NexusGraphSettings,
  NexusLearningPath,
  NexusLearningStep,
  NexusNode,
  NexusNodeType,
  NexusStepStatus,
} from "@/types/nexus";

const db = () => getSupabaseBrowserClient();

// ── Graphs ─────────────────────────────────────────────────────────────
export async function listNexusGraphs(): Promise<NexusGraph[]> {
  return unwrap(await db().from("nexus_graphs").select("*").order("updated_at", { ascending: false }));
}

export async function createNexusGraph(input: { title: string; description?: string | null }): Promise<NexusGraph> {
  return unwrap(await db().from("nexus_graphs").insert(input).select("*").single());
}

export async function updateNexusGraph(
  id: string,
  patch: Partial<{ title: string; description: string | null; settings: NexusGraphSettings }>,
): Promise<NexusGraph> {
  return unwrap(await db().from("nexus_graphs").update(patch).eq("id", id).select("*").single());
}

export async function deleteNexusGraph(id: string): Promise<void> {
  unwrap(await db().from("nexus_graphs").delete().eq("id", id));
}

// ── Nodes ──────────────────────────────────────────────────────────────
export async function listNexusNodes(graphId: string): Promise<NexusNode[]> {
  return unwrap(await db().from("nexus_nodes").select("*").eq("graph_id", graphId).order("created_at", { ascending: true }));
}

export async function createNexusNode(input: {
  graph_id: string;
  title: string;
  node_type?: NexusNodeType;
  summary?: string | null;
  content?: string | null;
  category?: string | null;
  tags?: string[];
  pos_x?: number;
  pos_y?: number;
  note_id?: string | null;
  project_id?: string | null;
}): Promise<NexusNode> {
  return unwrap(await db().from("nexus_nodes").insert(input).select("*").single());
}

export async function updateNexusNode(
  id: string,
  patch: Partial<{
    title: string;
    node_type: NexusNodeType;
    summary: string | null;
    content: string | null;
    category: string | null;
    tags: string[];
    pos_x: number;
    pos_y: number;
    note_id: string | null;
    project_id: string | null;
  }>,
): Promise<NexusNode> {
  return unwrap(await db().from("nexus_nodes").update(patch).eq("id", id).select("*").single());
}

export async function deleteNexusNode(id: string): Promise<void> {
  unwrap(await db().from("nexus_nodes").delete().eq("id", id));
}

// ── Edges ──────────────────────────────────────────────────────────────
export async function listNexusEdges(graphId: string): Promise<NexusEdge[]> {
  return unwrap(await db().from("nexus_edges").select("*").eq("graph_id", graphId).order("created_at", { ascending: true }));
}

export async function createNexusEdge(input: {
  graph_id: string;
  source_id: string;
  target_id: string;
  relation: string;
}): Promise<NexusEdge> {
  return unwrap(await db().from("nexus_edges").insert(input).select("*").single());
}

export async function updateNexusEdge(id: string, relation: string): Promise<NexusEdge> {
  return unwrap(await db().from("nexus_edges").update({ relation }).eq("id", id).select("*").single());
}

export async function deleteNexusEdge(id: string): Promise<void> {
  unwrap(await db().from("nexus_edges").delete().eq("id", id));
}

// ── Learning Paths & Steps ─────────────────────────────────────────────
export async function listLearningPaths(graphId: string): Promise<NexusLearningPath[]> {
  return unwrap(
    await db().from("nexus_learning_paths").select("*").eq("graph_id", graphId).order("updated_at", { ascending: false }),
  );
}

export async function createLearningPath(input: {
  graph_id: string;
  title: string;
  description?: string | null;
  goal_id?: string | null;
}): Promise<NexusLearningPath> {
  return unwrap(await db().from("nexus_learning_paths").insert(input).select("*").single());
}

export async function updateLearningPath(
  id: string,
  patch: Partial<{ title: string; description: string | null; goal_id: string | null }>,
): Promise<NexusLearningPath> {
  return unwrap(await db().from("nexus_learning_paths").update(patch).eq("id", id).select("*").single());
}

export async function deleteLearningPath(id: string): Promise<void> {
  unwrap(await db().from("nexus_learning_paths").delete().eq("id", id));
}

export async function listLearningSteps(pathId: string): Promise<NexusLearningStep[]> {
  return unwrap(await db().from("nexus_learning_steps").select("*").eq("path_id", pathId).order("position").order("created_at"));
}

export async function createLearningStep(input: {
  path_id: string;
  title: string;
  objective?: string | null;
  description?: string | null;
  prerequisite?: string | null;
  node_id?: string | null;
  status?: NexusStepStatus;
  notes?: string | null;
  position?: number;
}): Promise<NexusLearningStep> {
  return unwrap(await db().from("nexus_learning_steps").insert(input).select("*").single());
}

export async function updateLearningStep(
  id: string,
  patch: Partial<{
    title: string;
    objective: string | null;
    description: string | null;
    prerequisite: string | null;
    node_id: string | null;
    status: NexusStepStatus;
    notes: string | null;
    position: number;
  }>,
): Promise<NexusLearningStep> {
  return unwrap(await db().from("nexus_learning_steps").update(patch).eq("id", id).select("*").single());
}

export async function deleteLearningStep(id: string): Promise<void> {
  unwrap(await db().from("nexus_learning_steps").delete().eq("id", id));
}

// ── Summary for Analytics integration (graceful if migration not yet applied) ─
export interface NexusAnalyticsSummary {
  graphsCount: number;
  nodesCount: number;
  edgesCount: number;
  stepsTotal: number;
  stepsCompleted: number;
  stepsInProgress: number;
}

export async function getNexusAnalyticsSummary(): Promise<NexusAnalyticsSummary | null> {
  const [g, n, e, s] = await Promise.all([
    db().from("nexus_graphs").select("id", { count: "exact", head: true }),
    db().from("nexus_nodes").select("id", { count: "exact", head: true }),
    db().from("nexus_edges").select("id", { count: "exact", head: true }),
    db().from("nexus_learning_steps").select("status"),
  ]);
  if (g.error || n.error || e.error || s.error) return null;
  const steps = (s.data ?? []) as Array<{ status: NexusStepStatus }>;
  return {
    graphsCount: g.count ?? 0,
    nodesCount: n.count ?? 0,
    edgesCount: e.count ?? 0,
    stepsTotal: steps.length,
    stepsCompleted: steps.filter((x) => x.status === "completed").length,
    stepsInProgress: steps.filter((x) => x.status === "in_progress").length,
  };
}
