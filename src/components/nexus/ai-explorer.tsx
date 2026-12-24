"use client";

import { useState } from "react";
import { AlertCircle, Check, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { NEXUS_NODE_META, type NexusAiMode, type NexusAiSuggestion, type NexusNode } from "@/types/nexus";
import { cn } from "@/lib/utils";

const MODES: Array<{ id: NexusAiMode; label: string; placeholder: string }> = [
  { id: "explain", label: "Giải thích", placeholder: "Nhập khái niệm cần giải thích (vd: Transformer trong AI)..." },
  { id: "connect", label: "Kết nối", placeholder: "Nhập 2 khái niệm muốn phân tích mối liên hệ..." },
  { id: "discover", label: "Khám phá", placeholder: "Chủ đề muốn mở rộng các góc nhìn liên quan..." },
  { id: "expand", label: "Mở rộng nhánh", placeholder: "Tên nhánh tri thức cần phân rã thành các nút con..." },
  { id: "summarize", label: "Tóm tắt", placeholder: "Chủ đề hoặc nội dung cần cô đọng..." },
  { id: "learning_path", label: "Lộ trình học", placeholder: "Mục tiêu học tập (vd: Trí tuệ nhân tạo từ cơ bản)..." },
];

interface AiExplorerProps {
  nodes: NexusNode[];
  selectedNode: NexusNode | null;
  onApply: (payload: {
    nodes: NexusAiSuggestion["suggestedNodes"];
    edges: NexusAiSuggestion["suggestedEdges"];
    steps?: NexusAiSuggestion["suggestedSteps"];
  }) => Promise<void>;
  onClose: () => void;
}

export function AiExplorer({ nodes, selectedNode, onApply, onClose }: AiExplorerProps) {
  const [mode, setMode] = useState<NexusAiMode>("expand");
  const [prompt, setPrompt] = useState(selectedNode ? selectedNode.title : "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NexusAiSuggestion | null>(null);
  const [pickedNodes, setPickedNodes] = useState<Set<number>>(new Set());
  const [pickedEdges, setPickedEdges] = useState<Set<number>>(new Set());
  const [applying, setApplying] = useState(false);

  const activeMode = MODES.find((m) => m.id === mode)!;

  async function runExplorer(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/nexus/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          prompt: prompt.trim(),
          contextNodes: nodes.slice(0, 20).map((n) => ({ title: n.title, summary: n.summary ?? undefined })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "ai_not_configured") {
          setError("Chưa cấu hình GEMINI_API_KEY hoặc OPENAI_API_KEY trên server. Các chức năng bản đồ tri thức vẫn hoạt động đầy đủ bình thường.");
        } else if (data.error === "rate_limited") {
          setError("Bạn gửi yêu cầu hơi nhanh. Vui lòng thử lại sau ít phút.");
        } else if (data.error === "timeout") {
          setError("Yêu cầu AI quá thời gian chờ. Vui lòng thử lại.");
        } else {
          setError("Không thể nhận phản hồi từ AI lúc này.");
        }
        return;
      }
      const suggestion = data as NexusAiSuggestion;
      setResult(suggestion);
      setPickedNodes(new Set(suggestion.suggestedNodes.map((_, i) => i)));
      setPickedEdges(new Set(suggestion.suggestedEdges.map((_, i) => i)));
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmAdd() {
    if (!result) return;
    setApplying(true);
    try {
      await onApply({
        nodes: result.suggestedNodes.filter((_, i) => pickedNodes.has(i)),
        edges: result.suggestedEdges.filter((_, i) => pickedEdges.has(i)),
        steps: result.suggestedSteps,
      });
      setResult(null);
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-line/80">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet" />
          <span className="text-xs font-semibold text-fg">AI Explorer</span>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} title="Đóng">
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={cn(
                "px-2.5 py-1 rounded-lg text-2xs font-medium border transition-colors",
                mode === m.id
                  ? "bg-violet/15 border-violet/45 text-violet"
                  : "bg-sunken/60 border-line text-muted hover:text-fg",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <form onSubmit={runExplorer} className="space-y-2.5">
          <Label>Yêu cầu khám phá</Label>
          <Textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={activeMode.placeholder}
          />
          <Button type="submit" variant="primary" size="sm" className="w-full" loading={loading}>
            <Sparkles className="h-3.5 w-3.5" />
            Phân tích & Đề xuất
          </Button>
        </form>

        {error && (
          <div className="p-3 rounded-xl border border-warning/40 bg-warning/10 text-xs text-fg flex items-start gap-2 leading-relaxed">
            <AlertCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="space-y-4 pt-2 border-t border-line/80">
            <div className="p-3.5 rounded-xl bg-sunken/60 border border-line text-xs text-fg leading-relaxed whitespace-pre-wrap">
              {result.answer}
            </div>

            {result.suggestedNodes.length > 0 && (
              <div className="space-y-2">
                <p className="text-2xs font-semibold uppercase tracking-wider text-muted">
                  Nút đề xuất ({pickedNodes.size}/{result.suggestedNodes.length})
                </p>
                {result.suggestedNodes.map((n, idx) => {
                  const checked = pickedNodes.has(idx);
                  const meta = NEXUS_NODE_META[n.node_type];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setPickedNodes((prev) => {
                          const next = new Set(prev);
                          if (next.has(idx)) next.delete(idx);
                          else next.add(idx);
                          return next;
                        });
                      }}
                      className={cn(
                        "w-full text-left p-2.5 rounded-xl border text-xs flex items-start gap-2.5 transition-colors",
                        checked ? "border-violet/45 bg-violet/10" : "border-line bg-surface/50 opacity-65",
                      )}
                    >
                      <span
                        className={cn(
                          "h-4 w-4 rounded border flex items-center justify-center mt-0.5 shrink-0",
                          checked ? "bg-violet border-violet text-white" : "border-line-strong",
                        )}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-fg truncate">{n.title}</span>
                          <span className="text-[10px] shrink-0" style={{ color: meta.color }}>
                            {meta.label}
                          </span>
                        </div>
                        {n.summary && <p className="text-2xs text-muted mt-0.5 line-clamp-2">{n.summary}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {result.suggestedEdges.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-2xs font-semibold uppercase tracking-wider text-muted">
                  Kết nối đề xuất ({pickedEdges.size}/{result.suggestedEdges.length})
                </p>
                {result.suggestedEdges.map((e, idx) => {
                  const checked = pickedEdges.has(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setPickedEdges((prev) => {
                          const next = new Set(prev);
                          if (next.has(idx)) next.delete(idx);
                          else next.add(idx);
                          return next;
                        });
                      }}
                      className={cn(
                        "w-full text-left px-2.5 py-1.5 rounded-lg border text-2xs flex items-center gap-2",
                        checked ? "border-violet/40 bg-violet/10 text-fg" : "border-line text-muted opacity-60",
                      )}
                    >
                      <span className="truncate flex-1">
                        {e.sourceTitle} <span className="text-violet">→ {e.relation} →</span> {e.targetTitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <Button
              variant="primary"
              size="sm"
              className="w-full"
              loading={applying}
              disabled={pickedNodes.size === 0 && pickedEdges.size === 0}
              onClick={handleConfirmAdd}
            >
              <Plus className="h-3.5 w-3.5" />
              Xác nhận thêm vào bản đồ
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
