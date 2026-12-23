"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, ShieldCheck, Trash2, Upload } from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, FieldError } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import { useTheme } from "@/components/providers";
import { useProfile, useSettings, useUpdateProfile, useUpdateSettings } from "@/hooks/use-account";
import { uploadAvatar } from "@/services/account";
import { resetSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn, initials } from "@/lib/utils";
import type { Locale, ThemePreference } from "@/types/models";

const TIMEZONES = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "UTC",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
];

const CURRENCIES = ["VND", "USD", "EUR", "GBP", "JPY", "SGD"];

export default function SettingsPage() {
  const { t, setLocale } = useI18n();
  const { setTheme } = useTheme();
  const router = useRouter();
  const { toast } = useToast();
  const { data: profile } = useProfile();
  const { data: settings } = useSettings();
  const updateProfile = useUpdateProfile();
  const updateSettings = useUpdateSettings();

  const [fullName, setFullName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Ho_Chi_Minh");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setTimezone(profile.timezone || "Asia/Ho_Chi_Minh");
    }
  }, [profile]);

  async function onAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: "Ảnh tối đa 2MB", tone: "error" });
      return;
    }
    setUploadingAvatar(true);
    try {
      const url = await uploadAvatar(file);
      updateProfile.mutate({ avatar_url: url });
      toast({ title: t("common.saved"), tone: "success" });
    } catch {
      toast({ title: t("errors.unknown"), tone: "error" });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function onEmailChange(e: React.FormEvent) {
    e.preventDefault();
    setEmailMsg(null);
    setEmailLoading(true);
    try {
      const res = await fetch("/api/account/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newEmail }),
      });
      if (!res.ok) {
        toast({ title: t("errors.validation"), tone: "error" });
        return;
      }
      setEmailMsg(t("settings.changeEmailHint"));
      setNewEmail("");
    } finally {
      setEmailLoading(false);
    }
  }

  async function onDeleteAccount() {
    setDeleteErr(null);
    setDeleteLoading(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "service_role_missing") {
          setDeleteErr("Chức năng xóa tài khoản cần biến môi trường SUPABASE_SERVICE_ROLE_KEY trên server.");
        } else {
          setDeleteErr("Email xác nhận không khớp.");
        }
        return;
      }
      resetSupabaseBrowserClient();
      router.replace("/login");
      router.refresh();
    } finally {
      setDeleteLoading(false);
    }
  }

  const notif = settings?.notification_prefs ?? {
    deadline: true,
    goal: true,
    habit: true,
    system: true,
    security: true,
    deadline_hours: 24,
  };
  const privacy = settings?.privacy ?? { hide_amounts: false, activity_log: true };

  return (
    <PageTransition className="space-y-6 max-w-3xl">
      <h2 className="text-lg font-semibold tracking-tight">{t("settings.title")}</h2>

      {/* 1. Profile */}
      <section className="glass-panel p-6 space-y-4">
        <h3 className="text-sm font-semibold">{t("settings.sections.profile")}</h3>
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-full bg-sunken border border-line flex items-center justify-center text-base font-medium overflow-hidden shrink-0">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              initials(profile?.full_name, profile?.email)
            )}
          </div>
          <label className="inline-flex items-center gap-2 h-8 px-3 rounded-md border border-line bg-surface hover:bg-sunken/50 text-xs font-medium cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            {uploadingAvatar ? t("common.saving") : t("settings.uploadAvatar")}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onAvatarChange} />
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProfile.mutate(
              { full_name: fullName.trim() || null, timezone },
              { onSuccess: () => toast({ title: t("common.saved"), tone: "success" }) },
            );
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div>
            <Label>{t("auth.fullName")}</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
          </div>
          <div>
            <Label>{t("calendar.timezone")}</Label>
            <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
              {TIMEZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" size="sm" loading={updateProfile.isPending}>
              {t("common.save")}
            </Button>
          </div>
        </form>
      </section>

      {/* 2. Account */}
      <section className="glass-panel p-6 space-y-4">
        <h3 className="text-sm font-semibold">{t("settings.sections.account")}</h3>
        <form onSubmit={onEmailChange} className="space-y-3 max-w-md">
          <div>
            <Label>{t("settings.changeEmail")}</Label>
            <Input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder={profile?.email ?? "new@domain.com"}
            />
            <p className="text-2xs text-muted mt-1">{t("settings.changeEmailHint")}</p>
          </div>
          {emailMsg && <p className="text-xs text-success">{emailMsg}</p>}
          <Button type="submit" variant="secondary" size="sm" loading={emailLoading}>
            {t("common.save")}
          </Button>
        </form>
      </section>

      {/* 3. Appearance & 4. Language */}
      <section className="glass-panel p-6 space-y-5">
        <div>
          <h3 className="text-sm font-semibold mb-3">{t("settings.sections.appearance")}</h3>
          <div className="grid grid-cols-3 gap-2 max-w-md">
            {(
              [
                ["light", t("settings.themeLight")],
                ["dark", t("settings.themeDark")],
                ["system", t("settings.themeSystem")],
              ] as [ThemePreference, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setTheme(val);
                  updateSettings.mutate({ theme: val });
                }}
                className={cn(
                  "h-9 rounded-md border text-xs font-medium transition-colors",
                  (settings?.theme ?? "system") === val
                    ? "border-accent bg-accent/10 text-fg"
                    : "border-line text-muted hover:text-fg",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label>{t("settings.sections.language")}</Label>
            <Select
              value={settings?.language ?? "vi"}
              onChange={(e) => {
                const lang = e.target.value as Locale;
                setLocale(lang);
                updateSettings.mutate({ language: lang });
              }}
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </Select>
          </div>
          <div>
            <Label>Tiền tệ mặc định</Label>
            <Select
              value={settings?.currency ?? "VND"}
              onChange={(e) => updateSettings.mutate({ currency: e.target.value })}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Ngày bắt đầu tuần</Label>
            <Select
              value={String(settings?.week_starts_on ?? 1)}
              onChange={(e) => updateSettings.mutate({ week_starts_on: Number(e.target.value) })}
            >
              <option value="1">Thứ 2</option>
              <option value="0">Chủ nhật</option>
            </Select>
          </div>
        </div>
      </section>

      {/* 5. Notifications */}
      <section className="glass-panel p-6 space-y-3">
        <h3 className="text-sm font-semibold">{t("settings.sections.notifications")}</h3>
        {(
          [
            ["deadline", "Thông báo deadline công việc"],
            ["goal", "Thông báo mục tiêu"],
            ["habit", "Thông báo thói quen"],
            ["system", "Thông báo hệ thống"],
            ["security", "Cảnh báo bảo mật"],
          ] as const
        ).map(([key, label]) => (
          <div key={key} className="flex items-center justify-between py-1.5 text-sm">
            <span>{label}</span>
            <Switch
              checked={Boolean(notif[key])}
              onChange={(checked) => updateSettings.mutate({ notification_prefs: { ...notif, [key]: checked } })}
            />
          </div>
        ))}
      </section>

      {/* 6. Privacy */}
      <section className="glass-panel p-6 space-y-3">
        <h3 className="text-sm font-semibold">{t("settings.sections.privacy")}</h3>
        <div className="flex items-center justify-between py-1.5 text-sm">
          <span>Ẩn số tiền trên màn hình tài chính</span>
          <Switch
            checked={Boolean(privacy.hide_amounts)}
            onChange={(checked) => updateSettings.mutate({ privacy: { ...privacy, hide_amounts: checked } })}
          />
        </div>
        <div className="flex items-center justify-between py-1.5 text-sm">
          <span>Ghi nhận lịch sử hoạt động cá nhân</span>
          <Switch
            checked={Boolean(privacy.activity_log)}
            onChange={(checked) => updateSettings.mutate({ privacy: { ...privacy, activity_log: checked } })}
          />
        </div>
      </section>

      {/* 7. Security link */}
      <section className="glass-panel p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-accent shrink-0" />
          <div>
            <h3 className="text-sm font-semibold">{t("security.title")}</h3>
            <p className="text-xs text-muted">{t("security.subtitle")}</p>
          </div>
        </div>
        <Link href="/security">
          <Button variant="secondary" size="sm">
            Mở
          </Button>
        </Link>
      </section>

      {/* 8. Data Management */}
      <section className="glass-panel p-6 space-y-4">
        <h3 className="text-sm font-semibold">{t("settings.sections.data")}</h3>
        <div className="flex flex-wrap items-center gap-3">
          <a href="/api/account/export" download>
            <Button variant="secondary" size="sm">
              <Download className="h-3.5 w-3.5" />
              {t("settings.exportData")}
            </Button>
          </a>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" />
            {t("settings.deleteAccount")}
          </Button>
        </div>
      </section>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t("settings.deleteAccount")}
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" size="sm" onClick={onDeleteAccount} loading={deleteLoading}>
              {t("common.delete")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-muted leading-relaxed">{t("settings.deleteAccountWarn")}</p>
          <div>
            <Label>Nhập lại email của bạn để xác nhận ({profile?.email})</Label>
            <Input value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} placeholder={profile?.email ?? ""} />
          </div>
          <FieldError message={deleteErr} />
        </div>
      </Modal>
    </PageTransition>
  );
}
