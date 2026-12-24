import type { ISODateTime, UUID } from "./models";

export type NexusNodeType = "topic" | "concept" | "note" | "document" | "idea" | "question";
export const NEXUS_NODE_TYPES: NexusNodeType[] = ["topic", "concept", "note", "document", "idea", "question"];

export type NexusStepStatus = "not_started" | "in_progress" | "completed";

export const NEXUS_NODE_META: Record<
  NexusNodeType,
  { label: string; color: string; bg: string; border: string }
> = {
  topic: {
    label: "Chủ đề",
    color: "#C49B6C",
    bg: "rgba(196, 155, 108, 0.14)",
    border: "rgba(196, 155, 108, 0.45)",
  },
  concept: {
    label: "Khái niệm",
    color: "#9D7AFF",
    bg: "rgba(157, 122, 255, 0.14)",
    border: "rgba(157, 122, 255, 0.45)",
  },
  note: {
    label: "Ghi chú",
    color: "#56B07E",
    bg: "rgba(86, 176, 126, 0.14)",
    border: "rgba(86, 176, 126, 0.45)",
  },
  document: {
    label: "Tài liệu",
    color: "#6FA8DC",
    bg: "rgba(111, 168, 220, 0.14)",
    border: "rgba(111, 168, 220, 0.45)",
  },
  idea: {
    label: "Ý tưởng",
    color: "#DEA54E",
    bg: "rgba(222, 165, 78, 0.14)",
    border: "rgba(222, 165, 78, 0.45)",
  },
  question: {
    label: "Câu hỏi",
    color: "#E47066",
    bg: "rgba(228, 112, 102, 0.14)",
    border: "rgba(228, 112, 102, 0.45)",
  },
};

export const NEXUS_RELATION_PRESETS = [
  "Liên quan đến",
  "Là tiền đề của",
  "Là một phần của",
  "Mở rộng từ",
  "Đối lập với",
  "Dẫn đến",
];

export interface NexusGraphSettings {
  zoom?: number;
  panX?: number;
  panY?: number;
  showLabels?: boolean;
}

export interface NexusGraph {
  id: UUID;
  user_id: UUID;
  title: string;
  description: string | null;
  settings: NexusGraphSettings;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface NexusNode {
  id: UUID;
  graph_id: UUID;
  user_id: UUID;
  title: string;
  node_type: NexusNodeType;
  summary: string | null;
  content: string | null;
  category: string | null;
  tags: string[];
  pos_x: number;
  pos_y: number;
  note_id: UUID | null;
  project_id: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface NexusEdge {
  id: UUID;
  graph_id: UUID;
  user_id: UUID;
  source_id: UUID;
  target_id: UUID;
  relation: string;
  created_at: ISODateTime;
}

export interface NexusLearningPath {
  id: UUID;
  graph_id: UUID;
  user_id: UUID;
  title: string;
  description: string | null;
  goal_id: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface NexusLearningStep {
  id: UUID;
  path_id: UUID;
  user_id: UUID;
  node_id: UUID | null;
  title: string;
  objective: string | null;
  description: string | null;
  prerequisite: string | null;
  status: NexusStepStatus;
  notes: string | null;
  position: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export type NexusAiMode = "explain" | "connect" | "discover" | "expand" | "summarize" | "learning_path";

export interface NexusAiSuggestion {
  answer: string;
  suggestedNodes: Array<{ title: string; node_type: NexusNodeType; summary: string; category?: string }>;
  suggestedEdges: Array<{ sourceTitle: string; targetTitle: string; relation: string }>;
  suggestedSteps?: Array<{ title: string; objective: string; prerequisite?: string }>;
}
