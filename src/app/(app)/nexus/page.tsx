"use client";

import { useCallback, useEffect, useMemo, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Cpu,
  FileText,
  GraduationCap,
  Maximize2,
  Minimize2,
  Network,
  PanelLeft,
  PanelRight,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { GraphCanvas, NODE_ICONS } from "@/components/nexus/graph-canvas";
import { NodeInspector } from "@/components/nexus/node-inspector";
import { AiExplorer } from "@/components/nexus/ai-explorer";
import { LearningPathView } from "@/components/nexus/learning-path";
import { SimulationLab } from "@/components/nexus/simulation-lab";
import { computeAutoLayout } from "@/components/nexus/layout-engine";
import {
  createLearningPath,
  createLearningStep,
  createNexusEdge,
  createNexusGraph,
  createNexusNode,
  deleteNexusEdge,
  deleteNexusGraph,
  deleteNexusNode,
  listNexusEdges,
  listNexusGraphs,
  listNexusNodes,
  updateNexusEdge,
  updateNexusNode,
} from "@/services/nexus";
import { listNotes } from "@/services/notes";
import { listProjects } from "@/services/tasks";
import { listGoals } from "@/services/goals";
import {
  NEXUS_NODE_META,
  NEXUS_NODE_TYPES,
  NEXUS_RELATION_PRESETS,
  type NexusAiSuggestion,
  type NexusEdge,
  type NexusNode,
  type NexusNodeType,
} from "@/types/nexus";
import { cn } from "@/lib/utils";

type WorkspaceTab = "graph" | "paths" | "lab";

function NexusInner() {
  const qc = useQueryClient();
  const params = useSearchParams();
  const { toast } = useToast();

  const [tab, setTab] = useState<WorkspaceTab>("graph");
  const [selectedGraphId, setSelectedGraphId] = useState<string | null>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightPanel, setRightPanel] = useState<"inspector" | "ai" | null>("inspector");

  // Auto-collapse side panels on mobile/tablet so the Graph Canvas uses full screen width
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setLeftOpen(false);
      setRightPanel(null);
    }
  }, []);
  const [fullscreen, setFullscreen] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | NexusNodeType>("all");

  // Modals
  const [graphModal, setGraphModal] = useState(false);
  const [newGraphTitle, setNewGraphTitle] = useState("");
  const [noteImportOpen, setNoteImportOpen] = useState(false);
  const [pendingEdge, setPendingEdge] = useState<{ sourceId: string; targetId: string; existing?: NexusEdge } | null>(null);
  const [edgeRelation, setEdgeRelation] = useState(NEXUS_RELATION_PRESETS[0]!);

  // Local optimistic node positions + Undo/Redo stack
  const [localPositions, setLocalPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [undoStack, setUndoStack] = useState<Array<Record<string, { x: number; y: number }>>>([]);
  const [redoStack, setRedoStack] = useState<Array<Record<string, { x: number; y: number }>>>([]);

  const { data: graphs = [], isLoading: loadingGraphs, isError: graphsError } = useQuery({
    queryKey: ["nexus-graphs"],
    queryFn: listNexusGraphs,
    retry: false,
  });

  const activeGraph = graphs.find((g) => g.id === selectedGraphId) ?? graphs[0] ?? null;

  const { data: rawNodes = [] } = useQuery({
    queryKey: ["nexus-nodes", activeGraph?.id],
    queryFn: () => listNexusNodes(activeGraph!.id),
    enabled: Boolean(activeGraph),
  });
  const { data: edges = [] } = useQuery({
    queryKey: ["nexus-edges", activeGraph?.id],
    queryFn: () => listNexusEdges(activeGraph!.id),
    enabled: Boolean(activeGraph),
  });
  const { data: notes = [] } = useQuery({ queryKey: ["notes", false], queryFn: () => listNotes() });
  const { data: projects = [] } = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const { data: goals = [] } = useQuery({ queryKey: ["goals"], queryFn: listGoals });

  // Merge server nodes with smooth local drag positions
  const nodes = useMemo<NexusNode[]>(
    () =>
      rawNodes.map((n) => {
        const lp = localPositions[n.id];
        return lp ? { ...n, pos_x: lp.x, pos_y: lp.y } : n;
      }),
    [rawNodes, localPositions],
  );

  // Jump to node from URL (?node=...)
  useEffect(() => {
    const targetNode = params.get("node");
    if (targetNode && nodes.some((n) => n.id === targetNode)) {
      setSelectedIds([targetNode]);
      setFocusedNodeId(targetNode);
      setRightPanel("inspector");
    }
  }, [params, nodes]);

  const createGraphMut = useMutation({
    mutationFn: (title: string) => createNexusGraph({ title }),
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ["nexus-graphs"] });
      setSelectedGraphId(g.id);
      setNewGraphTitle("");
      setGraphModal(false);
      toast({ title: "Đã tạo bản đồ tri thức mới", tone: "success" });
    },
  });

  const deleteGraphMut = useMutation({
    mutationFn: deleteNexusGraph,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nexus-graphs"] });
      setSelectedGraphId(null);
    },
  });

  const createNodeMut = useMutation({
    mutationFn: createNexusNode,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["nexus-nodes", activeGraph?.id] });
      setSelectedIds([created.id]);
      setFocusedNodeId(created.id);
      setRightPanel("inspector");
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Không thể tạo nút mới.";
      toast({ title: "Tạo nút thất bại", description: msg, tone: "error" });
    },
  });

  const updateNodeMut = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateNexusNode>[1] }) => updateNexusNode(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nexus-nodes", activeGraph?.id] }),
  });

  const deleteNodeMut = useMutation({
    mutationFn: deleteNexusNode,
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ["nexus-nodes", activeGraph?.id] });
      qc.invalidateQueries({ queryKey: ["nexus-edges", activeGraph?.id] });
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    },
  });

  const createEdgeMut = useMutation({
    mutationFn: createNexusEdge,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nexus-edges", activeGraph?.id] });
      setPendingEdge(null);
      toast({ title: "Đã tạo kết nối", tone: "success" });
    },
    onError: () => toast({ title: "Kết nối này đã tồn tại", tone: "warning" }),
  });

  const updateEdgeMut = useMutation({
    mutationFn: ({ id, relation }: { id: string; relation: string }) => updateNexusEdge(id, relation),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nexus-edges", activeGraph?.id] });
      setPendingEdge(null);
    },
  });

  const deleteEdgeMut = useMutation({
    mutationFn: deleteNexusEdge,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nexus-edges", activeGraph?.id] });
      setPendingEdge(null);
    },
  });

  const snapshotPositions = useCallback((): Record<string, { x: number; y: number }> => {
    const snap: Record<string, { x: number; y: number }> = {};
    for (const n of nodes) snap[n.id] = { x: n.pos_x, y: n.pos_y };
    return snap;
  }, [nodes]);

  const handleMoveNode = useCallback(
    (id: string, x: number, y: number, commit: boolean) => {
      if (commit) {
        setUndoStack((prev) => [...prev.slice(-19), snapshotPositions()]);
        setRedoStack([]);
        updateNodeMut.mutate({ id, patch: { pos_x: x, pos_y: y } });
      }
      setLocalPositions((prev) => ({ ...prev, [id]: { x, y } }));
    },
    [snapshotPositions, updateNodeMut],
  );

  const handleAutoLayout = useCallback(() => {
    if (nodes.length === 0) return;
    setUndoStack((prev) => [...prev.slice(-19), snapshotPositions()]);
    setRedoStack([]);
    const laidOut = computeAutoLayout(nodes, edges);
    const nextMap: Record<string, { x: number; y: number }> = {};
    for (const p of laidOut) {
      nextMap[p.id] = { x: p.x, y: p.y };
      updateNodeMut.mutate({ id: p.id, patch: { pos_x: p.x, pos_y: p.y } });
    }
    setLocalPositions(nextMap);
    toast({ title: "Đã tự động bố trí bản đồ", tone: "success" });
  }, [nodes, edges, snapshotPositions, updateNodeMut, toast]);

  const handleUndo = () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setRedoStack((r) => [...r, snapshotPositions()]);
    setUndoStack((u) => u.slice(0, -1));
    setLocalPositions(prev);
    for (const [id, p] of Object.entries(prev)) {
      updateNodeMut.mutate({ id, patch: { pos_x: p.x, pos_y: p.y } });
    }
  };

  const handleRedo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setUndoStack((u) => [...u, snapshotPositions()]);
    setRedoStack((r) => r.slice(0, -1));
    setLocalPositions(next);
    for (const [id, p] of Object.entries(next)) {
      updateNodeMut.mutate({ id, patch: { pos_x: p.x, pos_y: p.y } });
    }
  };

  const handleCreateNodeAt = async (x: number, y: number) => {
    let graphId = activeGraph?.id;
    if (!graphId) {
      const g = await createGraphMut.mutateAsync("Bản đồ tri thức chính");
      graphId = g.id;
    }
    createNodeMut.mutate({
      graph_id: graphId,
      title: `Khái niệm mới ${nodes.length + 1}`,
      node_type: "concept",
      pos_x: x,
      pos_y: y,
    });
  };

  const handleApplyAi = async (payload: {
    nodes: NexusAiSuggestion["suggestedNodes"];
    edges: NexusAiSuggestion["suggestedEdges"];
    steps?: NexusAiSuggestion["suggestedSteps"];
  }) => {
    let graphId = activeGraph?.id;
    if (!graphId) {
      const g = await createGraphMut.mutateAsync("Bản đồ tri thức AI");
      graphId = g.id;
    }

    const titleToId = new Map<string, string>(nodes.map((n) => [n.title.toLowerCase(), n.id]));
    const baseRadius = 220;

    for (let i = 0; i < payload.nodes.length; i++) {
      const item = payload.nodes[i]!;
      const existingId = titleToId.get(item.title.toLowerCase());
      if (existingId) continue;
      const angle = (i / Math.max(1, payload.nodes.length)) * Math.PI * 2;
      const created = await createNexusNode({
        graph_id: graphId,
        title: item.title,
        node_type: item.node_type,
        summary: item.summary,
        category: item.category ?? null,
        pos_x: Math.round(Math.cos(angle) * baseRadius),
        pos_y: Math.round(Math.sin(angle) * baseRadius),
      });
      titleToId.set(created.title.toLowerCase(), created.id);
    }

    for (const edge of payload.edges) {
      const sId = titleToId.get(edge.sourceTitle.toLowerCase());
      const tId = titleToId.get(edge.targetTitle.toLowerCase());
      if (sId && tId && sId !== tId) {
        await createNexusEdge({ graph_id: graphId, source_id: sId, target_id: tId, relation: edge.relation }).catch(() => {});
      }
    }

    if (payload.steps && payload.steps.length > 0) {
      const path = await createLearningPath({ graph_id: graphId, title: `Lộ trình AI (${new Date().toLocaleDateString("vi-VN")})` });
      for (let i = 0; i < payload.steps.length; i++) {
        const st = payload.steps[i]!;
        await createLearningStep({
          path_id: path.id,
          title: st.title,
          objective: st.objective,
          prerequisite: st.prerequisite ?? null,
          node_id: titleToId.get(st.title.toLowerCase()) ?? null,
          position: i,
        });
      }
      qc.invalidateQueries({ queryKey: ["nexus-paths", graphId] });
    }

    qc.invalidateQueries({ queryKey: ["nexus-nodes", graphId] });
    qc.invalidateQueries({ queryKey: ["nexus-edges", graphId] });
    toast({ title: "Đã thêm tri thức vào bản đồ NEXUS", tone: "success" });
  };

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes.filter((n) => {
      if (typeFilter !== "all" && n.node_type !== typeFilter) return false;
      if (
        q &&
        !n.title.toLowerCase().includes(q) &&
        !(n.summary ?? "").toLowerCase().includes(q) &&
        !(n.category ?? "").toLowerCase().includes(q) &&
        !n.tags.some((tg) => tg.includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [nodes, search, typeFilter]);

  const primarySelectedNode = selectedIds.length === 1 ? nodes.find((n) => n.id === selectedIds[0]) ?? null : null;

  if (graphsError) {
    return (
      <PageTransition className="max-w-xl mx-auto py-12">
        <div className="glass-panel p-6 space-y-4 border-l-4 border-l-warning">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-fg">Cần chạy SQL Migration cho NEXUS</h2>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                Các bảng dữ liệu của NEXUS chưa được tạo trên Supabase. Hãy mở{" "}
                <strong>Supabase → SQL Editor</strong> và chạy file{" "}
                <code className="font-mono bg-sunken px-1.5 py-0.5 rounded">
                  supabase/migrations/20261224000005_nexus.sql
                </code>{" "}
                (an toàn 100%, không ảnh hưởng dữ liệu cũ).
              </p>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => qc.invalidateQueries({ queryKey: ["nexus-graphs"] })}>
            Kiểm tra lại
          </Button>
        </div>
      </PageTransition>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden glass-panel rounded-3xl",
        fullscreen ? "fixed inset-3 z-50" : "h-[calc(100vh-6.8rem)]",
      )}
    >
      {/* Top Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-line/80 bg-surface/60">
        <div className="flex items-center gap-2 min-w-0">
          {tab === "graph" && (
            <Button variant="ghost" size="icon" onClick={() => setLeftOpen((v) => !v)} title="Bật/tắt bảng điều hướng">
              <PanelLeft className="h-4 w-4" />
            </Button>
          )}
          <div className="flex items-center gap-1.5">
            <Network className="h-4 w-4 text-violet shrink-0" />
            <span className="text-xs font-bold tracking-wider uppercase text-fg">NEXUS</span>
          </div>

          <Select
            value={activeGraph?.id ?? ""}
            onChange={(e) => {
              setSelectedGraphId(e.target.value);
              setSelectedIds([]);
              setLocalPositions({});
            }}
            className="h-8 text-xs w-44 sm:w-52"
          >
            {graphs.length === 0 && <option value="">Chưa có bản đồ...</option>}
            {graphs.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>

          <Button variant="secondary" size="xs" onClick={() => setGraphModal(true)} title="Tạo bản đồ mới">
            <Plus className="h-3.5 w-3.5" />
          </Button>
          {activeGraph && graphs.length > 1 && (
            <Button variant="ghost" size="icon" onClick={() => deleteGraphMut.mutate(activeGraph.id)} title="Xóa bản đồ hiện tại">
              <Trash2 className="h-3.5 w-3.5 text-danger" />
            </Button>
          )}
        </div>

        {/* Center Workspace Mode Tabs */}
        <div className="inline-flex rounded-xl bg-sunken/80 border border-line p-0.5 text-xs">
          {(
            [
              ["graph", "Bản đồ tri thức", Network],
              ["paths", "Lộ trình học", GraduationCap],
              ["lab", "Phòng mô phỏng", Cpu],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 transition-colors",
                tab === id ? "bg-surface text-violet shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          {tab === "graph" && (
            <>
              <Button
                variant={rightPanel === "ai" ? "subtle" : "secondary"}
                size="xs"
                onClick={() => setRightPanel((p) => (p === "ai" ? null : "ai"))}
                className={rightPanel === "ai" ? "text-violet border-violet/40 bg-violet/15" : undefined}
              >
                <Sparkles className="h-3.5 w-3.5 text-violet" />
                <span className="hidden md:inline">AI Explorer</span>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setRightPanel((p) => (p === "inspector" ? null : "inspector"))}
                title="Bật/tắt thanh chi tiết"
              >
                <PanelRight className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button variant="ghost" size="icon" onClick={() => setFullscreen((v) => !v)} title="Toàn màn hình">
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      {/* Main Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {tab === "graph" && (
          <>
            {/* Left Navigation Panel */}
            {leftOpen && (
              <aside className="w-64 shrink-0 border-r border-line/80 bg-surface/50 flex flex-col overflow-hidden">
                <div className="p-3 space-y-2 border-b border-line/70">
                  <div className="flex gap-1.5">
                    <Button
                      variant="primary"
                      size="xs"
                      className="flex-1"
                      onClick={() =>
                        void handleCreateNodeAt(
                          Math.round((Math.random() - 0.5) * 260),
                          Math.round((Math.random() - 0.5) * 180),
                        )
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tạo nút
                    </Button>
                    <Button variant="secondary" size="xs" onClick={() => setNoteImportOpen(true)} title="Nhập từ Ghi chú LIFEOS">
                      <FileText className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tìm nút, thẻ, danh mục..."
                      className="pl-8 h-8 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setTypeFilter("all")}
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[10px] font-medium",
                        typeFilter === "all" ? "bg-fg text-bg" : "bg-sunken text-muted hover:text-fg",
                      )}
                    >
                      Tất cả ({nodes.length})
                    </button>
                    {NEXUS_NODE_TYPES.map((tp) => (
                      <button
                        key={tp}
                        type="button"
                        onClick={() => setTypeFilter(tp)}
                        className={cn(
                          "px-2 py-0.5 rounded-md text-[10px] font-medium",
                          typeFilter === tp ? "bg-violet text-white" : "bg-sunken text-muted hover:text-fg",
                        )}
                      >
                        {NEXUS_NODE_META[tp].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-line/50">
                  {loadingGraphs ? (
                    <p className="p-4 text-xs text-muted">Đang tải...</p>
                  ) : filteredNodes.length === 0 ? (
                    <p className="p-4 text-xs text-muted text-center">Không có nút nào.</p>
                  ) : (
                    filteredNodes.map((n) => {
                      const Icon = NODE_ICONS[n.node_type];
                      const meta = NEXUS_NODE_META[n.node_type];
                      const selected = selectedIds.includes(n.id);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setSelectedIds([n.id]);
                            setFocusedNodeId(n.id);
                            setRightPanel("inspector");
                          }}
                          className={cn(
                            "w-full text-left px-3 py-2.5 flex items-center gap-2.5 text-xs transition-colors hover:bg-sunken/50",
                            selected && "bg-violet/10 border-l-2 border-violet",
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate flex-1 font-medium text-fg">{n.title}</span>
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ background: meta.color }} />
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>
            )}

            {/* Central Interactive Graph Canvas */}
            <GraphCanvas
              nodes={filteredNodes}
              edges={edges}
              selectedIds={selectedIds}
              focusedNodeId={focusedNodeId}
              connectMode={connectMode}
              showLabels={showLabels}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onSelectNodes={(ids) => {
                setSelectedIds(ids);
                if (ids.length === 1 && rightPanel !== "ai") setRightPanel("inspector");
              }}
              onMoveNode={handleMoveNode}
              onCreateNodeAt={(x, y) => void handleCreateNodeAt(x, y)}
              onCreateEdge={(sourceId, targetId) => {
                setEdgeRelation(NEXUS_RELATION_PRESETS[0]!);
                setPendingEdge({ sourceId, targetId });
              }}
              onSelectEdge={(edge) => {
                setEdgeRelation(edge.relation);
                setPendingEdge({ sourceId: edge.source_id, targetId: edge.target_id, existing: edge });
              }}
              onDeleteNode={(id) => deleteNodeMut.mutate(id)}
              onToggleConnectMode={() => setConnectMode((v) => !v)}
              onToggleLabels={() => setShowLabels((v) => !v)}
              onAutoLayout={handleAutoLayout}
              onUndo={handleUndo}
              onRedo={handleRedo}
            />

            {/* Right Panel: Node Inspector OR AI Explorer */}
            {rightPanel && (
              <aside className="w-80 shrink-0 border-l border-line/80 bg-surface/65 overflow-hidden">
                {rightPanel === "inspector" ? (
                  <NodeInspector
                    node={primarySelectedNode}
                    allNodes={nodes}
                    edges={edges}
                    projects={projects}
                    notes={notes}
                    onUpdate={async (id, patch) => {
                      await updateNodeMut.mutateAsync({ id, patch });
                    }}
                    onDelete={(id) => deleteNodeMut.mutate(id)}
                    onFocusNode={(id) => {
                      setSelectedIds([id]);
                      setFocusedNodeId(id);
                    }}
                    onDeleteEdge={(id) => deleteEdgeMut.mutate(id)}
                    onClose={() => setRightPanel(null)}
                  />
                ) : (
                  <AiExplorer
                    nodes={nodes}
                    selectedNode={primarySelectedNode}
                    onApply={handleApplyAi}
                    onClose={() => setRightPanel(null)}
                  />
                )}
              </aside>
            )}
          </>
        )}

        {tab === "paths" && (
          <div className="flex-1 overflow-hidden">
            {activeGraph ? (
              <LearningPathView
                graphId={activeGraph.id}
                nodes={nodes}
                goals={goals}
                onJumpToNode={(id) => {
                  setTab("graph");
                  setSelectedIds([id]);
                  setFocusedNodeId(id);
                  setRightPanel("inspector");
                }}
              />
            ) : (
              <div className="h-full flex items-center justify-center p-6 text-xs text-muted">
                <Button variant="primary" size="sm" onClick={() => setGraphModal(true)}>
                  Tạo bản đồ đầu tiên để bắt đầu lộ trình học
                </Button>
              </div>
            )}
          </div>
        )}

        {tab === "lab" && (
          <div className="flex-1 overflow-hidden">
            <SimulationLab />
          </div>
        )}
      </div>

      {/* Modal: Create Graph */}
      <Modal
        open={graphModal}
        onClose={() => setGraphModal(false)}
        title="Tạo bản đồ tri thức mới"
        size="sm"
        footer={
          <Button
            variant="primary"
            size="sm"
            disabled={!newGraphTitle.trim()}
            loading={createGraphMut.isPending}
            onClick={() => createGraphMut.mutate(newGraphTitle.trim())}
          >
            Tạo bản đồ
          </Button>
        }
      >
        <div>
          <Label>Tên bản đồ</Label>
          <Input
            value={newGraphTitle}
            onChange={(e) => setNewGraphTitle(e.target.value)}
            placeholder="Ví dụ: Khoa học máy tính, Kinh tế học..."
          />
        </div>
      </Modal>

      {/* Modal: Create / Edit Edge Relation */}
      <Modal
        open={Boolean(pendingEdge)}
        onClose={() => setPendingEdge(null)}
        title={pendingEdge?.existing ? "Chỉnh sửa kết nối" : "Thiết lập quan hệ kết nối"}
        size="sm"
        footer={
          <div className="flex items-center justify-between w-full">
            <div>
              {pendingEdge?.existing && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  onClick={() => deleteEdgeMut.mutate(pendingEdge.existing!.id)}
                >
                  Xóa kết nối
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setPendingEdge(null)}>
                Hủy
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  if (!pendingEdge || !activeGraph) return;
                  const rel = edgeRelation.trim() || "Liên quan đến";
                  if (pendingEdge.existing) {
                    updateEdgeMut.mutate({ id: pendingEdge.existing.id, relation: rel });
                  } else {
                    createEdgeMut.mutate({
                      graph_id: activeGraph.id,
                      source_id: pendingEdge.sourceId,
                      target_id: pendingEdge.targetId,
                      relation: rel,
                    });
                  }
                }}
              >
                Lưu
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {NEXUS_RELATION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setEdgeRelation(preset)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs border transition-colors",
                  edgeRelation === preset ? "bg-violet/15 border-violet text-violet" : "border-line text-muted hover:text-fg",
                )}
              >
                {preset}
              </button>
            ))}
          </div>
          <div>
            <Label>Hoặc nhập quan hệ tuỳ chỉnh</Label>
            <Input value={edgeRelation} onChange={(e) => setEdgeRelation(e.target.value)} />
          </div>
        </div>
      </Modal>

      {/* Modal: Import LIFEOS Note as NEXUS Node */}
      <Modal
        open={noteImportOpen}
        onClose={() => setNoteImportOpen(false)}
        title="Chuyển Ghi chú LIFEOS thành nút NEXUS"
        description="Liên kết trực tiếp bằng ID ghi chú gốc (không sao chép trùng lặp)."
        size="md"
      >
        {notes.length === 0 ? (
          <p className="text-xs text-muted py-6 text-center">Chưa có ghi chú nào trong LIFEOS.</p>
        ) : (
          <ul className="divide-y divide-line max-h-80 overflow-y-auto">
            {notes.map((note) => (
              <li key={note.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg truncate">{note.title || "Ghi chú chưa đặt tên"}</p>
                  <p className="text-2xs text-muted truncate">{note.content_text.slice(0, 90)}</p>
                </div>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={async () => {
                    let graphId = activeGraph?.id;
                    if (!graphId) {
                      const g = await createGraphMut.mutateAsync("Bản đồ tri thức chính");
                      graphId = g.id;
                    }
                    await createNodeMut.mutateAsync({
                      graph_id: graphId,
                      title: note.title || "Ghi chú",
                      node_type: "note",
                      summary: note.content_text.slice(0, 240) || null,
                      note_id: note.id,
                      tags: note.tags,
                      pos_x: Math.round((Math.random() - 0.5) * 280),
                      pos_y: Math.round((Math.random() - 0.5) * 180),
                    });
                    setNoteImportOpen(false);
                    toast({ title: "Đã liên kết ghi chú vào bản đồ NEXUS", tone: "success" });
                  }}
                >
                  Thêm nút
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}

export default function NexusPage() {
  return (
    <Suspense>
      <NexusInner />
    </Suspense>
  );
}
