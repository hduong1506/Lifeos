"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Calendar,
  CheckSquare,
  FileCheck2,
  FileText,
  FolderKanban,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { useI18n } from "@/i18n/provider";
import { useTheme } from "@/components/providers";
import { useProfile, useSettings, useUpdateSettings } from "@/hooks/use-account";
import { useGlobalShortcuts } from "@/hooks/use-keyboard";
import { resetSupabaseBrowserClient } from "@/lib/supabase/client";
import { LifeOSLogo } from "@/components/brand/logo";
import { CommandPalette } from "./command-palette";
import { NotificationCenter } from "./notification-center";
import { ShortcutsModal } from "./shortcuts-modal";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { Button } from "@/components/ui/button";
import type { Profile, UserSettings } from "@/types/models";

interface AppShellProps {
  initialProfile: Profile | null;
  initialSettings: UserSettings | null;
  children: ReactNode;
}

export function AppShell({ initialProfile, initialSettings, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, setLocale } = useI18n();
  const { resolved, setTheme } = useTheme();
  const { data: profile } = useProfile(initialProfile);
  const { data: settings } = useSettings(initialSettings);
  const updateSettings = useUpdateSettings();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    if (!settings) return;
    if (settings.theme) setTheme(settings.theme);
    if (settings.language) setLocale(settings.language);
  }, [settings, setTheme, setLocale]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleQuickNew = useCallback(() => {
    if (pathname.startsWith("/tasks")) router.push("/tasks?new=1");
    else if (pathname.startsWith("/projects")) router.push("/projects?new=1");
    else if (pathname.startsWith("/calendar")) router.push("/calendar?new=1");
    else if (pathname.startsWith("/goals")) router.push("/goals?new=1");
    else if (pathname.startsWith("/habits")) router.push("/habits?new=1");
    else if (pathname.startsWith("/notes")) router.push("/notes?new=1");
    else if (pathname.startsWith("/finance")) router.push("/finance?new=1");
    else router.push("/tasks?new=1");
  }, [pathname, router]);

  useGlobalShortcuts({
    onCommandPalette: () => setPaletteOpen((v) => !v),
    onQuickNew: handleQuickNew,
    onShowShortcuts: () => setShortcutsOpen((v) => !v),
  });

  async function handleSignOut() {
    await fetch("/api/auth/sign-out", { method: "POST" });
    resetSupabaseBrowserClient();
    router.replace("/login");
    router.refresh();
  }

  const toggleQuickTheme = () => {
    const next = resolved === "dark" ? "light" : "dark";
    setTheme(next);
    updateSettings.mutate({ theme: next });
  };

  const navGroups = [
    {
      label: "Không gian chính",
      items: [
        { href: "/overview", label: t("nav.overview"), icon: LayoutDashboard },
        { href: "/tasks", label: t("nav.tasks"), icon: CheckSquare },
        { href: "/calendar", label: t("nav.calendar"), icon: Calendar },
        { href: "/notes", label: t("nav.notes"), icon: FileText },
        { href: "/quiz", label: t("nav.quiz"), icon: FileCheck2 },
        { href: "/nexus", label: "NEXUS · Tri thức", icon: Network, isNexus: true },
      ],
    },
    {
      label: "Phát triển & Tài chính",
      items: [
        { href: "/projects", label: t("nav.projects"), icon: FolderKanban },
        { href: "/goals", label: t("nav.goals"), icon: Target },
        { href: "/habits", label: t("nav.habits"), icon: Repeat },
        { href: "/finance", label: t("nav.finance"), icon: Wallet },
        { href: "/analytics", label: t("nav.analytics"), icon: BarChart3 },
      ],
    },
    {
      label: "Hệ thống",
      items: [
        { href: "/security", label: t("nav.security"), icon: ShieldCheck },
        { href: "/settings", label: t("nav.settings"), icon: Settings },
      ],
    },
  ];

  const allNav = navGroups.flatMap((g) => g.items);
  const currentNav = allNav.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));

  const renderNav = (isCollapsed: boolean) => (
    <div className="flex flex-col h-full">
      <div
        className={cn(
          "h-16 flex items-center px-4 border-b border-line/70",
          isCollapsed ? "justify-center px-2" : "justify-between",
        )}
      >
        <Link href="/overview" className="min-w-0 hover:opacity-85 transition-opacity">
          <LifeOSLogo size={26} showWordmark={!isCollapsed} />
        </Link>
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="hidden lg:inline-flex p-1.5 rounded-xl text-muted hover:text-fg hover:bg-sunken/70 transition-colors"
            title={t("nav.collapse")}
            aria-label={t("nav.collapse")}
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Điều hướng chính">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!isCollapsed && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={isCollapsed ? item.label : undefined}
                      className={cn(
                        "relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                        isCollapsed && "justify-center px-0",
                        active ? "text-fg" : "text-muted hover:text-fg hover:bg-sunken/55",
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl bg-surface shadow-[0_1px_4px_rgba(0,0,0,0.06)] border border-line/90 -z-10"
                        />
                      )}
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0 transition-colors",
                          active ? ("isNexus" in item && item.isNexus ? "text-violet" : "text-accent") : "text-muted",
                        )}
                      />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {isCollapsed && (
        <div className="p-3 border-t border-line/70 flex justify-center">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="p-2 rounded-xl text-muted hover:text-fg hover:bg-sunken/70 transition-colors"
            title={t("nav.expand")}
            aria-label={t("nav.expand")}
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-bg ios-ambient text-fg">
      {/* Desktop iOS Liquid Glass Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 72 : 252 }}
        transition={{ type: "spring", stiffness: 360, damping: 32 }}
        className="hidden lg:block shrink-0 sticky top-0 h-screen p-3 pr-0 z-20"
      >
        <div className="h-full glass-bar rounded-3xl overflow-hidden">{renderNav(collapsed)}</div>
      </motion.aside>

      {/* Mobile Glass Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              className="relative z-10 w-72 p-3 h-full"
            >
              <div className="h-full glass-panel rounded-3xl overflow-hidden relative">
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="absolute top-4 right-4 p-1.5 rounded-xl text-muted hover:text-fg hover:bg-sunken/70 z-10"
                  aria-label="Đóng"
                >
                  <X className="h-4 w-4" />
                </button>
                {renderNav(false)}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 px-4 sm:px-6 lg:px-8 pt-3 pb-1">
          <div className="h-14 glass-bar rounded-2xl px-3.5 sm:px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Mở menu"
              >
                <Menu className="h-4 w-4" />
              </Button>
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-fg truncate">
                {currentNav?.label ?? "LIFEOS"}
              </h1>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex items-center gap-2 h-9 px-3 rounded-xl bg-sunken/60 hover:bg-sunken border border-line/80 text-xs text-muted transition-all active:scale-[0.98]"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t("nav.searchPlaceholder")}</span>
                <kbd className="hidden sm:inline font-mono text-2xs bg-surface/80 border border-line rounded-md px-1.5 py-0.5">
                  Ctrl K
                </kbd>
              </button>

              <Button
                variant="ghost"
                size="icon"
                onClick={toggleQuickTheme}
                title={resolved === "dark" ? "Chế độ sáng" : "Chế độ tối"}
                aria-label="Đổi giao diện sáng/tối"
              >
                {resolved === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShortcutsOpen(true)}
                title={t("shortcuts.title")}
                aria-label={t("shortcuts.title")}
                className="hidden sm:inline-flex"
              >
                <Keyboard className="h-4 w-4" />
              </Button>

              <NotificationCenter />

              <Dropdown
                trigger={
                  <button
                    type="button"
                    className="h-9 w-9 rounded-full bg-sunken border border-line flex items-center justify-center text-xs font-semibold text-fg overflow-hidden hover:border-accent/60 transition-all active:scale-95"
                    aria-label="Tài khoản"
                  >
                    {profile?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={profile.avatar_url} alt={profile.full_name ?? ""} className="h-full w-full object-cover" />
                    ) : (
                      initials(profile?.full_name, profile?.email)
                    )}
                  </button>
                }
              >
                {(close) => (
                  <div className="w-56">
                    <div className="px-3.5 py-2.5 border-b border-line">
                      <p className="text-xs font-semibold text-fg truncate">{profile?.full_name || "Người dùng LifeOS"}</p>
                      <p className="text-2xs text-muted truncate font-mono mt-0.5">{profile?.email}</p>
                    </div>
                    <DropdownItem
                      onClick={() => {
                        close();
                        router.push("/settings");
                      }}
                    >
                      <Settings className="h-3.5 w-3.5 text-muted" />
                      {t("nav.settings")}
                    </DropdownItem>
                    <DropdownItem
                      onClick={() => {
                        close();
                        router.push("/security");
                      }}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-muted" />
                      {t("nav.security")}
                    </DropdownItem>
                    <div className="my-1 border-t border-line" />
                    <DropdownItem
                      danger
                      onClick={() => {
                        close();
                        void handleSignOut();
                      }}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {t("auth.signOut")}
                    </DropdownItem>
                  </div>
                )}
              </Dropdown>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-5 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Floating iOS Bottom Dock on Mobile (respects iPhone safe-area) */}
      <nav
        aria-label="Điều hướng di động"
        className="lg:hidden fixed bottom-2.5 inset-x-3 z-30 glass-bar rounded-2xl px-1.5 py-1.5 flex items-center justify-around"
        style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {[
          { href: "/overview", label: "Tổng quan", icon: LayoutDashboard },
          { href: "/tasks", label: "Việc", icon: CheckSquare },
          { href: "/nexus", label: "NEXUS", icon: Network },
          { href: "/quiz", label: "Trắc nghiệm", icon: FileCheck2 },
        ].map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 min-w-[58px] py-1.5 px-2 rounded-xl text-[10px] font-medium transition-all active:scale-95",
                active
                  ? item.href === "/nexus"
                    ? "text-violet bg-violet/12"
                    : "text-accent bg-accent/12"
                  : "text-muted",
              )}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 min-w-[58px] py-1.5 px-2 rounded-xl text-[10px] font-medium text-muted active:scale-95 transition-all"
        >
          <Menu className="h-[18px] w-[18px]" />
          <span>Thêm</span>
        </button>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
