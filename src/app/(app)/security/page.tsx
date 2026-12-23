"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  LogOut,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { PasswordInput, Label, FieldError } from "@/components/ui/input";
import { ACTION_LABEL_VI, ENTITY_LABEL_VI } from "@/lib/palette";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/modal";
import { SkeletonList } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import { ACCOUNT_KEYS } from "@/hooks/use-account";
import {
  clearActivityLogs,
  getCurrentUser,
  listActivityLogs,
  listAuthEvents,
  listMySessions,
  revokeSession,
  signOutOtherSessions,
} from "@/services/account";
import { meetsPolicy } from "@/lib/security/password";
import { relativeTime } from "@/lib/dates";

/** Parse a real User-Agent header into a concise device label. Never fabricates data. */
function summarizeUserAgent(ua: string | null): { label: string; isMobile: boolean } | null {
  if (!ua || !ua.trim()) return null;
  const isMobile = /Mobile|Android|iPhone|iPad/i.test(ua);
  const browser =
    /Edg\//i.test(ua)
      ? "Edge"
      : /Chrome\//i.test(ua)
        ? "Chrome"
        : /Firefox\//i.test(ua)
          ? "Firefox"
          : /Safari\//i.test(ua)
            ? "Safari"
            : "Browser";
  const os =
    /Windows/i.test(ua)
      ? "Windows"
      : /Mac OS X/i.test(ua)
        ? "macOS"
        : /Android/i.test(ua)
          ? "Android"
          : /iPhone|iPad/i.test(ua)
            ? "iOS"
            : /Linux/i.test(ua)
              ? "Linux"
              : "";
  return { label: os ? `${browser} · ${os}` : browser, isMobile };
}

export default function SecurityCenterPage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwLoading, setPwLoading] = useState(false);
  const [confirmSignOutOthers, setConfirmSignOutOthers] = useState(false);

  const { data: authUser } = useQuery({ queryKey: ["auth-user"], queryFn: getCurrentUser });
  const { data: sessions = [], isLoading: loadingSessions } = useQuery({
    queryKey: ACCOUNT_KEYS.sessions,
    queryFn: listMySessions,
  });
  const { data: authEvents = [] } = useQuery({
    queryKey: ACCOUNT_KEYS.authEvents,
    queryFn: () => listAuthEvents(30),
  });
  const { data: activity = [] } = useQuery({
    queryKey: ACCOUNT_KEYS.activity,
    queryFn: () => listActivityLogs(40),
  });

  const revokeMut = useMutation({
    mutationFn: revokeSession,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.sessions });
      toast({ title: t("security.revokeSession"), tone: "success" });
    },
    onError: () => toast({ title: t("errors.unknown"), tone: "error" }),
  });

  const signOutOthersMut = useMutation({
    mutationFn: signOutOtherSessions,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.sessions });
      setConfirmSignOutOthers(false);
      toast({ title: t("security.signOutOthers"), tone: "success" });
    },
    onError: () => toast({ title: t("errors.unknown"), tone: "error" }),
  });

  const clearActivityMut = useMutation({
    mutationFn: clearActivityLogs,
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_KEYS.activity }),
  });

  // Only flag multi-IP anomaly when real IP addresses were actually recorded by Supabase Auth.
  const distinctIps = useMemo(() => {
    const ips = new Set<string>();
    for (const s of sessions) if (s.ip) ips.add(s.ip);
    return ips;
  }, [sessions]);

  const emailVerified = Boolean(authUser?.email_confirmed_at);
  const otherSessionsCount = sessions.filter((s) => !s.is_current).length;

  async function onChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    if (!meetsPolicy(newPassword)) {
      setPwError(t("auth.passwordWeak"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t("auth.passwordMismatch"));
      return;
    }
    setPwLoading(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "invalid_current_password") setPwError("Mật khẩu hiện tại không đúng.");
        else if (data.error === "rate_limited") setPwError(t("errors.rate_limited"));
        else setPwError(t("errors.unknown"));
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast({ title: t("auth.passwordUpdated"), tone: "success" });
    } catch {
      setPwError(t("errors.network"));
    } finally {
      setPwLoading(false);
    }
  }

  return (
    <PageTransition className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{t("security.title")}</h2>
        <p className="text-xs text-muted mt-0.5">{t("security.subtitle")}</p>
      </div>

      {/* Overview status strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-panel p-5 flex items-start gap-3">
          {emailVerified ? (
            <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="text-xs text-muted">Email</p>
            <p className="text-sm font-semibold mt-0.5">
              {emailVerified ? t("security.emailVerified") : t("security.emailUnverified")}
            </p>
            <p className="text-2xs font-mono text-muted truncate mt-0.5">{authUser?.email}</p>
          </div>
        </div>

        <div className="glass-panel p-5 flex items-start gap-3">
          <Monitor className="h-5 w-5 text-accent shrink-0 mt-0.5" />
          <div>
            <p className="text-xs text-muted">{t("security.sessions")}</p>
            <p className="text-xl font-semibold font-mono mt-0.5">{sessions.length}</p>
          </div>
        </div>

        <div className="glass-panel p-5 flex items-start gap-3">
          {distinctIps.size > 2 ? (
            <ShieldAlert className="h-5 w-5 text-warning shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="h-5 w-5 text-success shrink-0 mt-0.5" />
          )}
          <div>
            <p className="text-xs text-muted">{t("security.suspiciousTitle")}</p>
            <p className="text-xs text-fg mt-1 leading-relaxed">
              {distinctIps.size > 2 ? t("security.suspiciousMultiIp") : t("security.allClear")}
            </p>
          </div>
        </div>
      </div>

      {/* Active Sessions & Devices */}
      <section className="glass-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{t("security.sessions")}</h3>
            <p className="text-xs text-muted mt-0.5">{t("security.noMetadataNote")}</p>
          </div>
          {otherSessionsCount > 0 && (
            <Button variant="secondary" size="sm" onClick={() => setConfirmSignOutOthers(true)}>
              <LogOut className="h-3.5 w-3.5" />
              {t("security.signOutOthers")}
            </Button>
          )}
        </div>

        {loadingSessions ? (
          <SkeletonList rows={3} />
        ) : sessions.length === 0 ? (
          <p className="text-xs text-muted py-4">{t("common.empty")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {sessions.map((s) => {
              const parsed = summarizeUserAgent(s.user_agent);
              const Icon = parsed?.isMobile ? Smartphone : Monitor;
              return (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="flex items-start gap-3 min-w-0">
                    <Icon className="h-4 w-4 text-muted mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-fg">
                          {parsed ? parsed.label : `Session ${s.id.slice(0, 8)}`}
                        </span>
                        {s.is_current && <Badge color="success">{t("security.currentSession")}</Badge>}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-2xs font-mono text-muted mt-0.5">
                        {s.ip && <span>IP: {s.ip}</span>}
                        <span>{relativeTime(s.refreshed_at || s.updated_at || s.created_at, locale)}</span>
                      </div>
                    </div>
                  </div>
                  {!s.is_current && (
                    <Button
                      variant="ghost"
                      size="xs"
                      className="text-danger hover:bg-danger/10"
                      onClick={() => revokeMut.mutate(s.id)}
                      loading={revokeMut.isPending}
                    >
                      {t("security.revokeSession")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Change password */}
        <section className="glass-panel p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold">{t("security.changePassword")}</h3>
          </div>
          <form onSubmit={onChangePassword} className="space-y-3.5">
            <div>
              <Label>{t("auth.currentPassword")}</Label>
              <PasswordInput
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("auth.newPassword")}</Label>
              <PasswordInput
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("auth.confirmPassword")}</Label>
              <PasswordInput
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <FieldError message={pwError} />
            <Button type="submit" variant="primary" size="sm" loading={pwLoading}>
              {t("common.save")}
            </Button>
          </form>
        </section>

        {/* Auth events */}
        <section className="glass-panel p-6 space-y-3">
          <h3 className="text-sm font-semibold">{t("security.authEvents")}</h3>
          {authEvents.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
          ) : (
            <ul className="divide-y divide-line/60 max-h-72 overflow-y-auto">
              {authEvents.map((ev, i) => (
                <li key={i} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <span className="font-mono text-fg">{ev.action}</span>
                  <div className="flex items-center gap-2 font-mono text-2xs text-muted">
                    {ev.ip && <span>{ev.ip}</span>}
                    <span>{relativeTime(ev.created_at, locale)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Account activity log */}
      <section className="glass-panel p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t("security.activityLog")}</h3>
          {activity.length > 0 && (
            <Button variant="ghost" size="xs" onClick={() => clearActivityMut.mutate()}>
              <Trash2 className="h-3 w-3" />
              Xóa lịch sử
            </Button>
          )}
        </div>
        {activity.length === 0 ? (
          <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
        ) : (
          <ul className="divide-y divide-line/60 max-h-80 overflow-y-auto">
            {activity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="truncate">
                  <Badge color={a.action === "security" ? "warning" : "neutral"} className="mr-2">
                    {ACTION_LABEL_VI[a.action] ?? a.action}
                  </Badge>
                  <span className="text-muted mr-1.5">{ENTITY_LABEL_VI[a.entity_type] ?? a.entity_type}</span>
                  <span className="text-fg">{a.summary}</span>
                </span>
                <span className="font-mono text-2xs text-subtle shrink-0">{relativeTime(a.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmSignOutOthers}
        onClose={() => setConfirmSignOutOthers(false)}
        onConfirm={() => signOutOthersMut.mutate()}
        title={t("security.signOutOthers")}
        description="Tất cả các thiết bị khác sẽ bị đăng xuất ngay lập tức."
        loading={signOutOthersMut.isPending}
      />
    </PageTransition>
  );
}
