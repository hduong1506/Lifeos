import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/security/rate-limit";
import type { NexusAiSuggestion, NexusNodeType } from "@/types/nexus";

const schema = z.object({
  mode: z.enum(["explain", "connect", "discover", "expand", "summarize", "learning_path"]),
  prompt: z.string().trim().min(2).max(1200),
  contextNodes: z
    .array(z.object({ title: z.string().max(200), summary: z.string().max(400).optional() }))
    .max(25)
    .optional()
    .default([]),
});

const MODE_INSTRUCTIONS: Record<string, string> = {
  explain: "Giải thích khái niệm rõ ràng, súc tích bằng tiếng Việt và đề xuất 2-4 nút kiến thức nền tảng liên quan.",
  connect: "Phân tích mối liên hệ sâu giữa các khái niệm và đề xuất các cạnh quan hệ (edges) cụ thể.",
  discover: "Khám phá 4-6 chủ đề mở rộng liên quan mật thiết chưa có trong bản đồ hiện tại.",
  expand: "Mở rộng nhánh kiến thức thành cây khái niệm con (nodes + edges) mạch lạc.",
  summarize: "Tóm tắt cô đọng các ý cốt lõi và đề xuất 1-2 nút tổng hợp.",
  learning_path: "Đề xuất lộ trình học từ cơ bản đến nâng cao (5-7 bước có mục tiêu và điều kiện tiên quyết) cùng các nút tri thức tương ứng.",
};

const VALID_TYPES: NexusNodeType[] = ["topic", "concept", "note", "document", "idea", "question"];

function sanitizeSuggestion(raw: unknown): NexusAiSuggestion {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const answer = typeof obj.answer === "string" ? obj.answer : "Không có nội dung phản hồi.";
  const suggestedNodes = Array.isArray(obj.suggestedNodes)
    ? obj.suggestedNodes
        .slice(0, 8)
        .map((n) => {
          const item = (n && typeof n === "object" ? n : {}) as Record<string, unknown>;
          const rawType = String(item.node_type ?? "concept") as NexusNodeType;
          return {
            title: String(item.title ?? "").trim().slice(0, 180),
            node_type: VALID_TYPES.includes(rawType) ? rawType : "concept",
            summary: String(item.summary ?? "").trim().slice(0, 400),
            category: item.category ? String(item.category).trim().slice(0, 60) : undefined,
          };
        })
        .filter((n) => n.title.length > 0)
    : [];

  const suggestedEdges = Array.isArray(obj.suggestedEdges)
    ? obj.suggestedEdges
        .slice(0, 10)
        .map((e) => {
          const item = (e && typeof e === "object" ? e : {}) as Record<string, unknown>;
          return {
            sourceTitle: String(item.sourceTitle ?? "").trim().slice(0, 180),
            targetTitle: String(item.targetTitle ?? "").trim().slice(0, 180),
            relation: String(item.relation ?? "Liên quan đến").trim().slice(0, 60),
          };
        })
        .filter((e) => e.sourceTitle && e.targetTitle && e.sourceTitle !== e.targetTitle)
    : [];

  const suggestedSteps = Array.isArray(obj.suggestedSteps)
    ? obj.suggestedSteps
        .slice(0, 10)
        .map((s) => {
          const item = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
          return {
            title: String(item.title ?? "").trim().slice(0, 180),
            objective: String(item.objective ?? "").trim().slice(0, 400),
            prerequisite: item.prerequisite ? String(item.prerequisite).trim().slice(0, 200) : undefined,
          };
        })
        .filter((s) => s.title.length > 0)
    : undefined;

  return { answer, suggestedNodes, suggestedEdges, suggestedSteps };
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const allowed = await rateLimit(`nexus-ai:${user.id}`, 20, 600);
  if (!allowed) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "validation" }, { status: 400 });

  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!geminiKey && !openaiKey) {
    return NextResponse.json({ error: "ai_not_configured" }, { status: 503 });
  }

  const contextText =
    parsed.data.contextNodes.length > 0
      ? `\nCác nút hiện có trong bản đồ: ${parsed.data.contextNodes.map((n) => n.title).join(", ")}`
      : "";

  const systemPrompt = `Bạn là NEXUS AI Explorer trong hệ thống LIFEOS.
Nhiệm vụ: ${MODE_INSTRUCTIONS[parsed.data.mode]}
QUAN TRỌNG: Chỉ trả về duy nhất 1 JSON object hợp lệ (không markdown code fence) theo cấu trúc:
{
  "answer": "Giải thích chi tiết bằng tiếng Việt",
  "suggestedNodes": [{ "title": "...", "node_type": "topic|concept|note|document|idea|question", "summary": "...", "category": "..." }],
  "suggestedEdges": [{ "sourceTitle": "...", "targetTitle": "...", "relation": "Liên quan đến|Là tiền đề của|Là một phần của|Mở rộng từ|Đối lập với|Dẫn đến" }],
  "suggestedSteps": [{ "title": "...", "objective": "...", "prerequisite": "..." }]
}`;

  const userPrompt = `${parsed.data.prompt}${contextText}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    let rawJsonText = "";

    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\nYêu cầu: ${userPrompt}` }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
          }),
        },
      );
      if (!res.ok) return NextResponse.json({ error: "provider_error" }, { status: 502 });
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          temperature: 0.4,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) return NextResponse.json({ error: "provider_error" }, { status: 502 });
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawJsonText = data.choices?.[0]?.message?.content ?? "";
    }

    const cleaned = rawJsonText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const json = JSON.parse(cleaned);
    return NextResponse.json(sanitizeSuggestion(json));
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return NextResponse.json({ error: isAbort ? "timeout" : "ai_failed" }, { status: isAbort ? 504 : 500 });
  } finally {
    clearTimeout(timeout);
  }
}
