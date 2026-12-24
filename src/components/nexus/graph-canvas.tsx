"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Compass,
  FileText,
  HelpCircle,
  Lightbulb,
  Link2,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Sparkles,
  Tag,
  Trash2,
  Undo2,
  Waypoints,
} from "lucide-react";
import { NEXUS_NODE_META, type NexusEdge, type NexusNode, type NexusNodeType } from "@/types/nexus";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export const NODE_ICONS: Record<NexusNodeType, React.ComponentType<{ className?: string }>> = {
  topic: Compass,
  concept: Waypoints,
  note: FileText,
  document: BookOpen,
  idea: Lightbulb,
  question: HelpCircle,
};

interface GraphCanvasProps {
  nodes: NexusNode[];
  edges: NexusEdge[];
  selectedIds: string[];
  focusedNodeId: string | null;
  connectMode: boolean;
  showLabels: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectNodes: (ids: string[]) => void;
  onMoveNode: (id: string, x: number, y: number, commit: boolean) => void;
  onCreateNodeAt: (x: number, y: number) => void;
  onCreateEdge: (sourceId: string, targetId: string) => void;
  onSelectEdge: (edge: NexusEdge) => void;
  onDeleteNode: (id: string) => void;
  onToggleConnectMode: () => void;
  onToggleLabels: () => void;
  onAutoLayout: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

const NODE_W = 196;
const NODE_H = 66;

export function GraphCanvas({
  nodes,
  edges,
  selectedIds,
  focusedNodeId,
  connectMode,
  showLabels,
  canUndo,
  canRedo,
  onSelectNodes,
  onMoveNode,
  onCreateNodeAt,
  onCreateEdge,
  onSelectEdge,
  onDeleteNode,
  onToggleConnectMode,
  onToggleLabels,
  onAutoLayout,
  onUndo,
  onRedo,
}: GraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 420, y: 280 });
  const [zoom, setZoom] = useState(1);
  const [connectSource, setConnectSource] = useState<string | null>(null);
  const [mouseWorld, setMouseWorld] = useState<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<
    | { kind: "canvas"; clientX: number; clientY: number; worldX: number; worldY: number }
    | { kind: "node"; clientX: number; clientY: number; nodeId: string }
    | null
  >(null);

  const dragRef = useRef<
    | { kind: "pan"; startX: number; startY: number; origPanX: number; origPanY: number }
    | { kind: "node"; nodeId: string; startX: number; startY: number; origX: number; origY: number; moved: boolean }
    | null
  >(null);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom],
  );

  // Center on a specific node when requested (e.g. from search or Learning Path)
  useEffect(() => {
    if (!focusedNodeId || !containerRef.current) return;
    const node = nodes.find((n) => n.id === focusedNodeId);
    if (!node) return;
    const rect = containerRef.current.getBoundingClientRect();
    setPan({
      x: rect.width / 2 - node.pos_x * zoom,
      y: rect.height / 2 - node.pos_y * zoom,
    });
  }, [focusedNodeId, nodes, zoom]);

  const fitToScreen = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (nodes.length === 0) {
      setPan({ x: rect.width / 2, y: rect.height / 2 });
      setZoom(1);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.pos_x - NODE_W / 2);
      maxX = Math.max(maxX, n.pos_x + NODE_W / 2);
      minY = Math.min(minY, n.pos_y - NODE_H / 2);
      maxY = Math.max(maxY, n.pos_y + NODE_H / 2);
    }
    const w = Math.max(240, maxX - minX + 120);
    const h = Math.max(200, maxY - minY + 120);
    const nextZoom = Math.max(0.35, Math.min(1.25, Math.min(rect.width / w, rect.height / h)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setZoom(nextZoom);
    setPan({ x: rect.width / 2 - cx * nextZoom, y: rect.height / 2 - cy * nextZoom });
  }, [nodes]);

  // Fit automatically when graph loads for the first time
  const didInitialFit = useRef(false);
  useEffect(() => {
    if (nodes.length > 0 && !didInitialFit.current) {
      didInitialFit.current = true;
      fitToScreen();
    }
  }, [nodes.length, fitToScreen]);

  // Reset connectSource when leaving connectMode
  useEffect(() => {
    if (!connectMode) setConnectSource(null);
  }, [connectMode]);

  // Global mouse move/up cleanup
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (connectSource) {
        setMouseWorld(screenToWorld(e.clientX, e.clientY));
      }
      const d = dragRef.current;
      if (!d) return;
      if (d.kind === "pan") {
        setPan({ x: d.origPanX + (e.clientX - d.startX), y: d.origPanY + (e.clientY - d.startY) });
      } else {
        const dx = (e.clientX - d.startX) / zoom;
        const dy = (e.clientY - d.startY) / zoom;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) d.moved = true;
        onMoveNode(d.nodeId, Math.round(d.origX + dx), Math.round(d.origY + dy), false);
      }
    };
    const onUp = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      if (d.kind === "node" && d.moved) {
        const dx = (e.clientX - d.startX) / zoom;
        const dy = (e.clientY - d.startY) / zoom;
        onMoveNode(d.nodeId, Math.round(d.origX + dx), Math.round(d.origY + dy), true);
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [zoom, onMoveNode, connectSource, screenToWorld]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextZoom = Math.max(0.3, Math.min(2.2, zoom * factor));
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - pan.x) / zoom;
    const wy = (my - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({ x: mx - wx * nextZoom, y: my - wy * nextZoom });
  };

  // Neighbor highlighting for selected nodes
  const neighborSet = useMemo(() => {
    if (selectedIds.length === 0) return null;
    const set = new Set<string>(selectedIds);
    for (const e of edges) {
      if (selectedIds.includes(e.source_id)) set.add(e.target_id);
      if (selectedIds.includes(e.target_id)) set.add(e.source_id);
    }
    return set;
  }, [selectedIds, edges]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const handleNodeClick = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setContextMenu(null);

    if (connectMode || connectSource) {
      if (!connectSource) {
        setConnectSource(nodeId);
        return;
      }
      if (connectSource !== nodeId) {
        onCreateEdge(connectSource, nodeId);
      }
      setConnectSource(null);
      return;
    }

    if (e.shiftKey) {
      const next = selectedIds.includes(nodeId)
        ? selectedIds.filter((id) => id !== nodeId)
        : [...selectedIds, nodeId];
      onSelectNodes(next);
    } else {
      onSelectNodes([nodeId]);
    }
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        setContextMenu(null);
        dragRef.current = { kind: "pan", startX: e.clientX, startY: e.clientY, origPanX: pan.x, origPanY: pan.y };
      }}
      onClick={() => {
        setContextMenu(null);
        if (connectSource) setConnectSource(null);
        else onSelectNodes([]);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        const w = screenToWorld(e.clientX, e.clientY);
        setContextMenu({ kind: "canvas", clientX: e.clientX, clientY: e.clientY, worldX: Math.round(w.x), worldY: Math.round(w.y) });
      }}
      className={cn(
        "relative flex-1 w-full h-full overflow-hidden select-none bg-sunken/70",
        connectMode || connectSource ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing",
      )}
      style={{
        backgroundImage: "radial-gradient(rgb(var(--border-strong) / 0.45) 1px, transparent 1px)",
        backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
    >
      {/* Connect Mode Hint */}
      {(connectMode || connectSource) && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-violet/15 border border-violet/40 text-xs font-medium text-violet backdrop-blur-md">
          {connectSource
            ? "Chọn nút đích để hoàn tất kết nối (hoặc bấm nền để hủy)"
            : "Chế độ nối: chọn nút nguồn trước"}
        </div>
      )}

      {/* World Layer */}
      <div
        className="absolute inset-0 origin-top-left"
        style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }}
      >
        {/* SVG Edges Layer */}
        <svg className="overflow-visible absolute inset-0 pointer-events-none" width="1" height="1">
          <defs>
            <marker id="nexus-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="rgb(var(--muted) / 0.7)" />
            </marker>
            <marker id="nexus-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="rgb(var(--violet))" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const s = nodeMap.get(edge.source_id);
            const t = nodeMap.get(edge.target_id);
            if (!s || !t) return null;
            const isActive =
              selectedIds.includes(edge.source_id) || selectedIds.includes(edge.target_id);
            const dimmed = neighborSet !== null && !isActive;

            const dx = t.pos_x - s.pos_x;
            const dy = t.pos_y - s.pos_y;
            const dist = Math.hypot(dx, dy) || 1;
            const offset = Math.min(46, dist * 0.12);
            const mx = (s.pos_x + t.pos_x) / 2 - (dy / dist) * offset;
            const my = (s.pos_y + t.pos_y) / 2 + (dx / dist) * offset;

            const pathD = `M ${s.pos_x} ${s.pos_y} Q ${mx} ${my} ${t.pos_x} ${t.pos_y}`;
            return (
              <g
                key={edge.id}
                className="pointer-events-auto cursor-pointer"
                style={{ opacity: dimmed ? 0.2 : 1 }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectEdge(edge);
                }}
              >
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={14} />
                <path
                  d={pathD}
                  fill="none"
                  stroke={isActive ? "rgb(var(--violet))" : "rgb(var(--border-strong))"}
                  strokeWidth={isActive ? 2.2 : 1.5}
                  markerEnd={isActive ? "url(#nexus-arrow-active)" : "url(#nexus-arrow)"}
                />
                {showLabels && edge.relation && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect
                      x={-Math.min(82, edge.relation.length * 3.4 + 10)}
                      y={-10}
                      width={Math.min(164, edge.relation.length * 6.8 + 20)}
                      height={20}
                      rx={6}
                      fill="rgb(var(--surface))"
                      stroke={isActive ? "rgb(var(--violet) / 0.6)" : "rgb(var(--border))"}
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={10}
                      fill={isActive ? "rgb(var(--violet))" : "rgb(var(--muted))"}
                      className="font-sans select-none"
                    >
                      {edge.relation.slice(0, 22)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Live preview line while connecting */}
          {connectSource && mouseWorld && (() => {
            const s = nodeMap.get(connectSource);
            if (!s) return null;
            return (
              <line
                x1={s.pos_x}
                y1={s.pos_y}
                x2={mouseWorld.x}
                y2={mouseWorld.y}
                stroke="rgb(var(--violet))"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
            );
          })()}
        </svg>

        {/* HTML Nodes Layer */}
        {nodes.map((node) => {
          const meta = NEXUS_NODE_META[node.node_type];
          const Icon = NODE_ICONS[node.node_type];
          const isSelected = selectedIds.includes(node.id);
          const isConnectStart = connectSource === node.id;
          const dimmed = neighborSet !== null && !neighborSet.has(node.id);

          return (
            <div
              key={node.id}
              onMouseDown={(e) => {
                if (e.button !== 0 || connectMode || connectSource) return;
                e.stopPropagation();
                dragRef.current = {
                  kind: "node",
                  nodeId: node.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: node.pos_x,
                  origY: node.pos_y,
                  moved: false,
                };
              }}
              onClick={(e) => handleNodeClick(e, node.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setContextMenu({ kind: "node", clientX: e.clientX, clientY: e.clientY, nodeId: node.id });
              }}
              style={{
                left: node.pos_x - NODE_W / 2,
                top: node.pos_y - NODE_H / 2,
                width: NODE_W,
                minHeight: NODE_H,
                borderColor: isSelected || isConnectStart ? meta.color : undefined,
                opacity: dimmed ? 0.32 : 1,
              }}
              className={cn(
                "absolute rounded-2xl bg-surface/95 border border-line px-3.5 py-2.5 shadow-pop transition-opacity duration-150 cursor-pointer",
                (isSelected || isConnectStart) && "ring-2 ring-violet/35 shadow-modal",
              )}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className="h-7 w-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-fg leading-snug line-clamp-2">{node.title}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="text-[10px] font-medium" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                    {node.category && (
                      <span className="text-[10px] text-muted truncate">· {node.category}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Empty Canvas Prompt */}
      {nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="glass-panel p-6 text-center max-w-sm pointer-events-auto space-y-3">
            <Waypoints className="h-7 w-7 text-violet mx-auto" />
            <h3 className="text-sm font-semibold text-fg">Bản đồ tri thức đang trống</h3>
            <p className="text-xs text-muted leading-relaxed">
              Tạo nút kiến thức đầu tiên, nhập từ Ghi chú LIFEOS hoặc dùng AI Explorer để gợi ý cấu trúc tri thức.
            </p>
            <Button variant="primary" size="sm" onClick={() => onCreateNodeAt(0, 0)}>
              <Plus className="h-3.5 w-3.5" />
              Tạo nút đầu tiên
            </Button>
          </div>
        </div>
      )}

      {/* Floating Bottom Canvas Controls */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 glass-bar rounded-2xl px-2 py-1.5 flex items-center gap-1"
      >
        <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.max(0.3, z - 0.15))} title="Thu nhỏ">
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <span className="font-mono text-2xs text-muted w-10 text-center">{Math.round(zoom * 100)}%</span>
        <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.min(2.2, z + 0.15))} title="Phóng to">
          <Plus className="h-3.5 w-3.5" />
        </Button>
        <div className="w-px h-5 bg-line mx-0.5" />
        <Button variant="ghost" size="icon" onClick={fitToScreen} title="Căn giữa toàn bộ">
          <Maximize2 className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onAutoLayout} title="Tự động bố trí">
          <Sparkles className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant={connectMode ? "subtle" : "ghost"}
          size="icon"
          onClick={onToggleConnectMode}
          title="Chế độ tạo kết nối"
          className={connectMode ? "text-violet border-violet/40 bg-violet/15" : undefined}
        >
          <Link2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant={showLabels ? "subtle" : "ghost"}
          size="icon"
          onClick={onToggleLabels}
          title="Hiện/ẩn nhãn quan hệ"
        >
          <Tag className="h-3.5 w-3.5" />
        </Button>
        <div className="w-px h-5 bg-line mx-0.5" />
        <Button variant="ghost" size="icon" onClick={onUndo} disabled={!canUndo} title="Hoàn tác">
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onRedo} disabled={!canRedo} title="Làm lại">
          <Redo2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{ left: contextMenu.clientX, top: contextMenu.clientY }}
          className="fixed z-50 w-48 bg-elevated border border-line rounded-xl shadow-modal py-1 text-xs"
        >
          {contextMenu.kind === "canvas" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onCreateNodeAt(contextMenu.worldX, contextMenu.worldY);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-sunken/70 flex items-center gap-2"
              >
                <Plus className="h-3.5 w-3.5 text-violet" />
                Tạo nút tại vị trí này
              </button>
              <button
                type="button"
                onClick={() => {
                  onAutoLayout();
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-sunken/70 flex items-center gap-2"
              >
                <Sparkles className="h-3.5 w-3.5 text-muted" />
                Tự động bố trí
              </button>
              <button
                type="button"
                onClick={() => {
                  fitToScreen();
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-sunken/70 flex items-center gap-2"
              >
                <Maximize2 className="h-3.5 w-3.5 text-muted" />
                Căn giữa bản đồ
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setConnectSource(contextMenu.nodeId);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-sunken/70 flex items-center gap-2"
              >
                <Link2 className="h-3.5 w-3.5 text-violet" />
                Tạo kết nối từ nút này
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteNode(contextMenu.nodeId);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-danger hover:bg-danger/10 flex items-center gap-2"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa nút
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
