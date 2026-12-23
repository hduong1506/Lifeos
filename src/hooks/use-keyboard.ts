"use client";

import { useEffect } from "react";

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

export function useGlobalShortcuts(handlers: {
  onCommandPalette: () => void;
  onQuickNew: () => void;
  onShowShortcuts: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        handlers.onCommandPalette();
        return;
      }
      if (key === "/") {
        e.preventDefault();
        handlers.onShowShortcuts();
        return;
      }
      if (key === "n" && !e.shiftKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        handlers.onQuickNew();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlers]);
}
