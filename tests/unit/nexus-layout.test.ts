import { describe, expect, it } from "vitest";
import { computeAutoLayout } from "@/components/nexus/layout-engine";
import type { NexusEdge, NexusNode } from "@/types/nexus";

const mkNode = (id: string): NexusNode => ({
  id,
  graph_id: "g1",
  user_id: "u1",
  title: `Node ${id}`,
  node_type: "concept",
  summary: null,
  content: null,
  category: null,
  tags: [],
  pos_x: 0,
  pos_y: 0,
  note_id: null,
  project_id: null,
  created_at: "2026-12-24T00:00:00Z",
  updated_at: "2026-12-24T00:00:00Z",
});

const mkEdge = (s: string, t: string): NexusEdge => ({
  id: `${s}-${t}`,
  graph_id: "g1",
  user_id: "u1",
  source_id: s,
  target_id: t,
  relation: "Liên quan đến",
  created_at: "2026-12-24T00:00:00Z",
});

describe("NEXUS computeAutoLayout", () => {
  it("handles empty and single-node graphs", () => {
    expect(computeAutoLayout([], [])).toEqual([]);
    expect(computeAutoLayout([mkNode("a")], [])).toEqual([{ id: "a", x: 0, y: 0 }]);
  });

  it("spreads connected nodes with finite, non-overlapping coordinates", () => {
    const nodes = ["a", "b", "c", "d", "e"].map(mkNode);
    const edges = [mkEdge("a", "b"), mkEdge("a", "c"), mkEdge("b", "d"), mkEdge("c", "e")];
    const positions = computeAutoLayout(nodes, edges);
    expect(positions).toHaveLength(5);
    for (const p of positions) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
    }
    // Distinct coordinates
    const coords = new Set(positions.map((p) => `${p.x},${p.y}`));
    expect(coords.size).toBe(5);
  });
});
