"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn, uid } from "@/lib/utils";

export type ToastTone = "neutral" | "success" | "error" | "warning";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
  action?: { label: string; onClick: () => void };
  duration?: number;
}

interface ToastContextValue {
  toast: (item: Omit<ToastItem, "id">) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (item: Omit<ToastItem, "id">) => {
      const id = uid();
      const duration = item.duration ?? (item.action ? 6000 : 3800);
      setItems((prev) => [...prev.slice(-3), { ...item, id }]);
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 bg-elevated border border-line rounded-lg px-3.5 py-3 shadow-pop text-sm",
                item.tone === "error" && "border-danger/40",
                item.tone === "success" && "border-success/40",
                item.tone === "warning" && "border-warning/40",
              )}
            >
              <span className="mt-0.5 shrink-0">
                {item.tone === "success" && <CheckCircle2 className="h-4 w-4 text-success" />}
                {item.tone === "error" && <AlertCircle className="h-4 w-4 text-danger" />}
                {item.tone === "warning" && <AlertCircle className="h-4 w-4 text-warning" />}
                {(!item.tone || item.tone === "neutral") && <Info className="h-4 w-4 text-muted" />}
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-fg leading-snug">{item.title}</p>
                {item.description && <p className="text-xs text-muted mt-0.5">{item.description}</p>}
              </div>
              {item.action && (
                <button
                  type="button"
                  onClick={() => {
                    item.action?.onClick();
                    dismiss(item.id);
                  }}
                  className="text-xs font-medium text-accent hover:underline underline-offset-2 shrink-0 mt-0.5"
                >
                  {item.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="text-muted hover:text-fg shrink-0 mt-0.5"
                aria-label="Close"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
