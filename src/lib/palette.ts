import type { PaletteColor } from "@/types/models";

/**
 * Semantic palette tokens — strictly bound to LifeOS's Swiss Editorial palette.
 * No random colors, no neon, no gradients.
 */
export const PALETTE_DOT: Record<PaletteColor, string> = {
  neutral: "bg-muted",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  slate: "bg-fg/60",
};

export const PALETTE_BADGE: Record<PaletteColor, string> = {
  neutral: "bg-sunken text-muted border-line",
  accent: "bg-accent/12 text-accent border-accent/25",
  success: "bg-success/12 text-success border-success/25",
  warning: "bg-warning/12 text-warning border-warning/25",
  danger: "bg-danger/12 text-danger border-danger/25",
  slate: "bg-fg/8 text-fg/80 border-line-strong",
};

export const PALETTE_HEX_LIGHT: Record<PaletteColor, string> = {
  neutral: "#85857F",
  accent: "#A47C54",
  success: "#348A5C",
  warning: "#C4872C",
  danger: "#CC4E44",
  slate: "#4E504B",
};

export const PALETTE_LABEL_VI: Record<PaletteColor, string> = {
  neutral: "Trung tính",
  accent: "Đồng ấm",
  success: "Xanh lá",
  warning: "Hổ phách",
  danger: "Đỏ san hô",
  slate: "Than chì",
};

export const ACTION_LABEL_VI: Record<string, string> = {
  created: "Tạo mới",
  updated: "Cập nhật",
  deleted: "Đã xóa",
  completed: "Hoàn thành",
  security: "Bảo mật",
};

export const ENTITY_LABEL_VI: Record<string, string> = {
  task: "Công việc",
  project: "Dự án",
  goal: "Mục tiêu",
  habit: "Thói quen",
  habit_log: "Điểm danh thói quen",
  note: "Ghi chú",
  event: "Sự kiện",
  transaction: "Giao dịch",
  account: "Tài khoản",
  session: "Phiên đăng nhập",
  nexus_node: "Tri thức NEXUS",
  nexus_step: "Lộ trình NEXUS",
};
