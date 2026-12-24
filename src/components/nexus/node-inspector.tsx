"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Link2, Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  NEXUS_NODE_META,
  NEXUS_NODE_TYPES,
  type NexusEdge,
  type NexusNode,
  type NexusNodeType,
} from "@/types/nexus";
import type { NoteListItem, Project } from "@/types/models";
import { normalizeTag } from "@/lib/utils";
import { relativeTime } from "@/lib/dates";

interface NodeInspectorProps {
  node: NexusNode | null;
  allNodes: NexusNode[];
  edges: NexusEdge[];
  projects: Project[];
  notes: NoteListItem[];
  onUpdate: (id: string, patch: Partial<NexusNode>) => Promise<void>;
  onDelete: (id: string) => void;
  onFocusNode: (id: string) => void;
  onDeleteEdge: (id: string) => void;
  onClose: () => void;
}

export function NodeInspector({
  node,
  allNodes,
  edges,
  projects,
  notes,
  onUpdate,
  onDelete,
  onFocusNode,
  onDeleteEdge,
  onClose,
}: NodeInspectorProps) {
  const [title, setTitle] = useState("");
  const [nodeType, setNodeType] = useState<NexusNodeType>("concept");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [projectId, setProjectId] = useState("");
  const [noteId, setNoteId] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedId = useRef<string | null>(null);

  useEffect(() => {
    if (!node) {
      hydratedId.current = null;
      return;
    }
    if (hydratedId.current === node.id) return;
    hydratedId.current = node.id;
    setTitle(node.title);
    setNodeType(node.node_type);
    setSummary(node.summary ?? "");
    setContent(node.content ?? "");
    setCategory(node.category ?? "");
    setTagsRaw((node.tags ?? []).join(", "));
    setProjectId(node.project_id ?? "");
    setNoteId(node.note_id ?? "");
    setSaveState("saved");
  }, [node]);

  const scheduleSave = (patch: Partial<NexusNode>) => {
    if (!node) return;
    setSaveState("saving");
    if (timerRef.current) clearTimeout(timerRef.current);
    const id = node.id;
    timerRef.current = setTimeout(async () => {
      try {
        await onUpdate(id, patch);
        setSaveState("saved");
      } catch {
        setSaveState("idle");
      }
    }, 600);
  };

  if (!node) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center text-xs text-muted">
        <p>Chọn một nút trên bản đồ để xem và chỉnh sửa chi tiết tri thức.</p>
      </div>
    );
  }

  const relatedEdges = edges.filter((e) => e.source_id === node.id || e.target_id === node.id);
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-line/80">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: NEXUS_NODE_META[nodeType].color }}
          />
          <span className="text-xs font-semibold text-fg">Chi tiết nút</span>
          <span className="text-2xs font-mono text-muted inline-flex items-center gap-1">
            {saveState === "saving" && (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                Đang lưu
              </>
            )}
            {saveState === "saved" && (
              <>
                <Check className="h-3 w-3 text-success" />
                Đã lưu
              </>
            )}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => onDelete(node.id)} title="Xóa nút">
            <Trash2 className="h-3.5 w-3.5 text-danger" />
          </Button>
          <Button variant="ghost" size="icon" onClick={onClose} title="Thu gọn">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div>
          <Label>Tên kiến thức</Label>
          <Input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (e.target.value.trim()) scheduleSave({ title: e.target.value.trim() });
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label>Phân loại nút</Label>
            <Select
              value={nodeType}
              onChange={(e) => {
                const next = e.target.value as NexusNodeType;
                setNodeType(next);
                scheduleSave({ node_type: next });
              }}
            >
              {NEXUS_NODE_TYPES.map((tp) => (
                <option key={tp} value={tp}>
                  {NEXUS_NODE_META[tp].label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Danh mục</Label>
            <Input
              value={category}
              placeholder="Ví dụ: AI, Hệ thống..."
              onChange={(e) => {
                setCategory(e.target.value);
                scheduleSave({ category: e.target.value.trim() || null });
              }}
            />
          </div>
        </div>

        <div>
          <Label>Mô tả ngắn</Label>
          <Textarea
            rows={2}
            value={summary}
            placeholder="Tóm tắt ý chính của nút tri thức..."
            onChange={(e) => {
              setSummary(e.target.value);
              scheduleSave({ summary: e.target.value.trim() || null });
            }}
          />
        </div>

        <div>
          <Label>Nội dung chi tiết</Label>
          <Textarea
            rows={5}
            value={content}
            placeholder="Ghi chép chuyên sâu, ví dụ, trích dẫn..."
            onChange={(e) => {
              setContent(e.target.value);
              scheduleSave({ content: e.target.value || null });
            }}
          />
        </div>

        <div>
          <Label>Thẻ (phân cách bởi dấu phẩy)</Label>
          <Input
            value={tagsRaw}
            placeholder="algorithm, core, review"
            onChange={(e) => {
              setTagsRaw(e.target.value);
              const tags = e.target.value.split(",").map(normalizeTag).filter(Boolean);
              scheduleSave({ tags });
            }}
          />
        </div>

        {/* Ecosystem Links: Project & Note */}
        <div className="pt-3 border-t border-line/80 space-y-3">
          <p className="text-2xs font-semibold uppercase tracking-wider text-muted">Liên kết hệ sinh thái LIFEOS</p>
          <div>
            <Label>Dự án liên kết</Label>
            <div className="flex items-center gap-1.5">
              <Select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  scheduleSave({ project_id: e.target.value || null });
                }}
              >
                <option value="">Không liên kết</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              {projectId && (
                <Link href={`/projects?project=${projectId}`} className="p-2 rounded-xl border border-line hover:border-accent text-muted hover:text-fg">
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>

          <div>
            <Label>Ghi chú gốc</Label>
            <div className="flex items-center gap-1.5">
              <Select
                value={noteId}
                onChange={(e) => {
                  setNoteId(e.target.value);
                  scheduleSave({ note_id: e.target.value || null });
                }}
              >
                <option value="">Không liên kết</option>
                {notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title || "Ghi chú chưa đặt tên"}
                  </option>
                ))}
              </Select>
              {noteId && (
                <Link href={`/notes?note=${noteId}`} className="p-2 rounded-xl border border-line hover:border-accent text-muted hover:text-fg">
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Connected neighbors */}
        <div className="pt-3 border-t border-line/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-2xs font-semibold uppercase tracking-wider text-muted">
              Kết nối ({relatedEdges.length})
            </span>
          </div>
          {relatedEdges.length === 0 ? (
            <p className="text-xs text-muted">Chưa có kết nối nào. Bật chế độ nối ở thanh dưới để liên kết nút.</p>
          ) : (
            <ul className="space-y-1.5">
              {relatedEdges.map((edge) => {
                const isOut = edge.source_id === node.id;
                const other = nodeMap.get(isOut ? edge.target_id : edge.source_id);
                if (!other) return null;
                return (
                  <li key={edge.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-sunken/60 text-xs">
                    <button
                      type="button"
                      onClick={() => onFocusNode(other.id)}
                      className="flex-1 text-left min-w-0 hover:text-violet truncate"
                    >
                      <span className="text-2xs text-muted mr-1.5">
                        {isOut ? `→ ${edge.relation}:` : `← ${edge.relation}:`}
                      </span>
                      <span className="font-medium text-fg">{other.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEdge(edge.id)}
                      className="text-muted hover:text-danger p-0.5 shrink-0"
                      title="Xóa kết nối"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="pt-3 border-t border-line/80 text-2xs font-mono text-subtle space-y-0.5">
          <p>Tạo: {relativeTime(node.created_at, "vi")}</p>
          <p>Cập nhật: {relativeTime(node.updated_at, "vi")}</p>
          <p className="flex items-center gap-1">
            <Link2 className="h-3 w-3" />
            {relatedEdges.length} liên kết
          </p>
        </div>
      </div>
    </div>
  );
}
