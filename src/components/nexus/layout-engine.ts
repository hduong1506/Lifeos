import type { NexusEdge, NexusNode } from "@/types/nexus";

export interface NodePosition {
  id: string;
  x: number;
  y: number;
}

/**
 * Computes a clean force-directed + degree-centered layout for a Knowledge Graph.
 * Pure, deterministic, fast (<15ms for 200 nodes).
 */
export function computeAutoLayout(nodes: NexusNode[], edges: NexusEdge[]): NodePosition[] {
  if (nodes.length === 0) return [];
  if (nodes.length === 1) return [{ id: nodes[0]!.id, x: 0, y: 0 }];

  // Degree map so highest-connectivity nodes anchor near the center
  const degree = new Map<string, number>();
  for (const n of nodes) degree.set(n.id, 0);
  for (const e of edges) {
    degree.set(e.source_id, (degree.get(e.source_id) ?? 0) + 1);
    degree.set(e.target_id, (degree.get(e.target_id) ?? 0) + 1);
  }

  const sorted = [...nodes].sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0));
  const pos = new Map<string, { x: number; y: number }>();

  // Seed concentric rings
  const ringStep = 230;
  sorted.forEach((n, i) => {
    if (i === 0) {
      pos.set(n.id, { x: 0, y: 0 });
      return;
    }
    const ring = Math.floor((i - 1) / 8) + 1;
    const idxInRing = (i - 1) % 8;
    const countInRing = Math.min(8, sorted.length - 1 - (ring - 1) * 8);
    const angle = (idxInRing / Math.max(1, countInRing)) * Math.PI * 2 + ring * 0.35;
    pos.set(n.id, {
      x: Math.cos(angle) * ring * ringStep,
      y: Math.sin(angle) * ring * ringStep,
    });
  });

  // Gentle Fruchterman-Reingold relaxation (40 iterations)
  const repulsion = 36000;
  const springLen = 220;
  const springK = 0.04;
  const damping = 0.82;
  const vel = new Map<string, { vx: number; vy: number }>();
  for (const n of nodes) vel.set(n.id, { vx: 0, vy: 0 });

  for (let iter = 0; iter < 40; iter++) {
    // Repulsion between all pairs
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i]!;
      const pa = pos.get(a.id)!;
      const va = vel.get(a.id)!;
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j]!;
        const pb = pos.get(b.id)!;
        const vb = vel.get(b.id)!;
        const dx = pa.x - pb.x;
        const dy = pa.y - pb.y;
        const distSq = dx * dx + dy * dy + 1;
        const dist = Math.sqrt(distSq);
        const force = Math.min(repulsion / distSq, 60);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        va.vx += fx;
        va.vy += fy;
        vb.vx -= fx;
        vb.vy -= fy;
      }
    }

    // Spring attraction along edges
    for (const e of edges) {
      const ps = pos.get(e.source_id);
      const pt = pos.get(e.target_id);
      const vs = vel.get(e.source_id);
      const vt = vel.get(e.target_id);
      if (!ps || !pt || !vs || !vt) continue;
      const dx = pt.x - ps.x;
      const dy = pt.y - ps.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = (dist - springLen) * springK;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      vs.vx += fx;
      vs.vy += fy;
      vt.vx -= fx;
      vt.vy -= fy;
    }

    // Integrate + gentle center gravity
    for (const n of sorted) {
      const p = pos.get(n.id)!;
      const v = vel.get(n.id)!;
      v.vx = (v.vx - p.x * 0.008) * damping;
      v.vy = (v.vy - p.y * 0.008) * damping;
      p.x += Math.max(-40, Math.min(40, v.vx));
      p.y += Math.max(-40, Math.min(40, v.vy));
    }
  }

  return sorted.map((n) => {
    const p = pos.get(n.id)!;
    return { id: n.id, x: Math.round(p.x), y: Math.round(p.y) };
  });
}
