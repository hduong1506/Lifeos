"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Calendar,
  CheckSquare,
  FileCheck2,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Moon,
  Network,
  Plus,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  Wallet,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { searchEverything } from "@/services/account";
import { createTask } from "@/services/tasks";
import { createNote } from "@/services/notes";
import { useDebounce } from "@/hooks/use-debounce";
import { useT } from "@/i18n/provider";
import { useTheme } from "@/components/providers";
import { useToast } from "@/components/ui/toast";
import type { SearchKind } from "@/types/models";
import { cn } from "@/lib/utils";

const KIND_ROUTE: Record<SearchKind, (id: string) => string> = {
  task: (id) => `/tasks?task=${id}`,
  note: (id) => `/notes?note=${id}`,
  project: (id) => `/projects?project=${id}`,
  goal: (id) => `/goals?goal=${id}`,
  event: (id) => `/calendar?event=${id}`,
  nexus: (id) => `/nexus?node=${id}`,
};

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { resolved, setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const debounced = useDebounce(query, 200);

  const { data: results = [], isFetching } = useQuery({
    queryKey: ["global-search", debounced],
    queryFn: () => searchEverything(debounced, 6),
    enabled: open && debounced.trim().length >= 2,
  });

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
    }
  }, [open]);

  const navItems = [
    { id: "nav-overview", label: t("nav.overview"), icon: LayoutDashboard, run: () => router.push("/overview") },
    { id: "nav-tasks", label: t("nav.tasks"), icon: CheckSquare, run: () => router.push("/tasks") },
    { id: "nav-projects", label: t("nav.projects"), icon: FolderKanban, run: () => router.push("/projects") },
    { id: "nav-calendar", label: t("nav.calendar"), icon: Calendar, run: () => router.push("/calendar") },
    { id: "nav-goals", label: t("nav.goals"), icon: Target, run: () => router.push("/goals") },
    { id: "nav-habits", label: t("nav.habits"), icon: Repeat, run: () => router.push("/habits") },
    { id: "nav-notes", label: t("nav.notes"), icon: FileText, run: () => router.push("/notes") },
    { id: "nav-quiz", label: t("nav.quiz"), icon: FileCheck2, run: () => router.push("/quiz") },
    { id: "nav-nexus", label: "NEXUS — Bản đồ tri thức", icon: Network, run: () => router.push("/nexus") },
    { id: "nav-finance", label: t("nav.finance"), icon: Wallet, run: () => router.push("/finance") },
    { id: "nav-analytics", label: t("nav.analytics"), icon: BarChart3, run: () => router.push("/analytics") },
    { id: "nav-security", label: t("nav.security"), icon: ShieldCheck, run: () => router.push("/security") },
    { id: "nav-settings", label: t("nav.settings"), icon: Settings, run: () => router.push("/settings") },
  ];

  const actionItems = [
    ...(query.trim().length >= 2
      ? [
          {
            id: "quick-task-typed",
            label: `${t("tasks.newTask")}: "${query.trim()}"`,
            icon: Plus,
            run: async () => {
              const task = await createTask({ title: query.trim() });
              qc.invalidateQueries({ queryKey: ["tasks"] });
              toast({ title: t("common.saved"), description: task.title, tone: "success" });
              router.push(`/tasks?task=${task.id}`);
            },
          },
        ]
      : []),
    {
      id: "act-new-task",
      label: t("tasks.newTask"),
      icon: Plus,
      run: () => router.push("/tasks?new=1"),
    },
    {
      id: "act-new-note",
      label: t("notes.newNote"),
      icon: FileText,
      run: async () => {
        const note = await createNote();
        qc.invalidateQueries({ queryKey: ["notes"] });
        router.push(`/notes?note=${note.id}`);
      },
    },
    {
      id: "act-new-event",
      label: t("calendar.newEvent"),
      icon: Calendar,
      run: () => router.push("/calendar?new=1"),
    },
    {
      id: "act-toggle-theme",
      label: resolved === "dark" ? t("settings.themeLight") : t("settings.themeDark"),
      icon: resolved === "dark" ? Sun : Moon,
      run: () => setTheme(resolved === "dark" ? "light" : "dark"),
    },
  ];

  const q = query.trim().toLowerCase();
  const filteredNav = q ? navItems.filter((i) => i.label.toLowerCase().includes(q)) : navItems;
  const filteredActions = q ? actionItems.filter((i) => i.label.toLowerCase().includes(q) || i.id === "quick-task-typed") : actionItems;

  const flat = [
    ...filteredActions.map((a) => ({ key: a.id, label: a.label, sub: t("commandPalette.actions"), icon: a.icon, run: a.run })),
    ...results.map((r) => ({
      key: `${r.kind}-${r.id}`,
      label: r.title,
      sub: { task: "CÔNG VIỆC", note: "GHI CHÚ", project: "DỰ ÁN", goal: "MỤC TIÊU", event: "SỰ KIỆN", nexus: "NEXUS" }[r.kind],
      icon: Search,
      run: () => router.push(KIND_ROUTE[r.kind](r.id)),
    })),
    ...filteredNav.map((n) => ({ key: n.id, label: n.label, sub: t("commandPalette.navigation"), icon: n.icon, run: n.run })),
  ];

  const flatRef = useRef(flat);
  flatRef.current = flat;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const list = flatRef.current;
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelected((s) => (list.length ? (s + 1) % list.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelected((s) => (list.length ? (s - 1 + list.length) % list.length : 0));
      } else if (e.key === "Enter" && list[selected]) {
        e.preventDefault();
        const item = list[selected]!;
        onClose();
        void item.run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selected, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4" role="dialog" aria-modal="true">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-xl bg-elevated border border-line rounded-xl shadow-modal overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-line">
              <Search className="h-4 w-4 text-muted shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelected(0);
                }}
                placeholder={t("commandPalette.placeholder")}
                className="flex-1 bg-transparent text-sm text-fg placeholder:text-subtle focus:outline-none"
              />
              <kbd className="font-mono text-2xs text-muted bg-sunken border border-line rounded px-1.5 py-0.5">ESC</kbd>
            </div>

            <div className="max-h-[54vh] overflow-y-auto py-2">
              {isFetching && debounced.trim().length >= 2 && (
                <div className="px-4 py-2 text-xs text-muted">{t("common.loading")}</div>
              )}

              {flat.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted">{t("commandPalette.noResults")}</div>
              ) : (
                <ul>
                  {flat.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          onMouseEnter={() => setSelected(idx)}
                          onClick={() => {
                            onClose();
                            void item.run();
                          }}
                          className={cn(
                            "w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors",
                            idx === selected ? "bg-sunken text-fg" : "text-fg/85 hover:bg-sunken/60",
                          )}
                        >
                          <Icon className="h-4 w-4 text-muted shrink-0" />
                          <span className="flex-1 truncate">{item.label}</span>
                          <span className="text-2xs font-mono text-muted shrink-0">{item.sub}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
