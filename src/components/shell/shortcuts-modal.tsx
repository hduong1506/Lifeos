"use client";

import { Modal } from "@/components/ui/modal";
import { useT } from "@/i18n/provider";

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const rows = [
    { keys: ["Ctrl", "K"], label: t("shortcuts.commandPalette") },
    { keys: ["Ctrl", "N"], label: t("shortcuts.quickNew") },
    { keys: ["Ctrl", "/"], label: t("shortcuts.showShortcuts") },
    { keys: ["Esc"], label: t("shortcuts.closeModal") },
  ];

  return (
    <Modal open={open} onClose={onClose} title={t("shortcuts.title")} size="sm">
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between py-2.5 text-sm">
            <span className="text-fg">{r.label}</span>
            <span className="flex items-center gap-1">
              {r.keys.map((k) => (
                <kbd
                  key={k}
                  className="font-mono text-2xs px-1.5 py-0.5 rounded bg-sunken border border-line text-muted"
                >
                  {k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
