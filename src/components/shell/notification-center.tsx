"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  deleteNotification,
  generateNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/account";
import { ACCOUNT_KEYS, useNotifications } from "@/hooks/use-account";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/provider";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function NotificationCenter() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { data: items = [] } = useNotifications();

  const unread = items.filter((n) => !n.read_at).length;

  // Generate deadline / goal notifications once per session and subscribe to realtime updates.
  useEffect(() => {
    void generateNotifications().then((added) => {
      if (added > 0) qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.notifications });
    }).catch(() => {});

    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel("lifeos-notifications")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => {
        qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.notifications });
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markOne = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.notifications }),
  });

  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.notifications }),
  });

  const removeOne = useMutation({
    mutationFn: deleteNotification,
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.notifications }),
  });

  return (
    <div ref={rootRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        aria-label={t("notifications.title")}
        className="relative"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface" />
        )}
      </Button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 mt-2 w-80 sm:w-96 bg-elevated border border-line rounded-xl shadow-modal z-40 overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-line">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-fg">{t("notifications.title")}</h3>
                {unread > 0 && (
                  <span className="text-2xs font-mono text-accent bg-accent/12 px-1.5 py-0.5 rounded">
                    {unread}
                  </span>
                )}
              </div>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => markAll.mutate()}
                  className="text-xs text-muted hover:text-fg inline-flex items-center gap-1"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {t("notifications.markAllRead")}
                </button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-line/60">
              {items.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted">{t("notifications.empty")}</p>
              ) : (
                items.map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      "px-4 py-3 flex items-start gap-3 transition-colors hover:bg-sunken/50",
                      !n.read_at && "bg-accent/[0.04]",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-1.5 h-1.5 w-1.5 rounded-full shrink-0",
                        !n.read_at ? "bg-accent" : "bg-transparent",
                      )}
                    />
                    <div className="flex-1 min-w-0">
                      {n.link ? (
                        <Link
                          href={n.link}
                          onClick={() => {
                            if (!n.read_at) markOne.mutate(n.id);
                            setOpen(false);
                          }}
                          className="block"
                        >
                          <p className="text-xs font-medium text-fg">{n.title}</p>
                          {n.body && <p className="text-xs text-muted mt-0.5 line-clamp-2">{n.body}</p>}
                        </Link>
                      ) : (
                        <div onClick={() => !n.read_at && markOne.mutate(n.id)} className="cursor-pointer">
                          <p className="text-xs font-medium text-fg">{n.title}</p>
                          {n.body && <p className="text-xs text-muted mt-0.5 line-clamp-2">{n.body}</p>}
                        </div>
                      )}
                      <p className="text-2xs font-mono text-subtle mt-1">{relativeTime(n.created_at, locale)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeOne.mutate(n.id)}
                      className="text-muted hover:text-danger p-1 rounded"
                      aria-label={t("common.delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
