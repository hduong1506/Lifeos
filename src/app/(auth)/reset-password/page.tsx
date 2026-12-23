"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PasswordInput, Label, FieldError } from "@/components/ui/input";
import { useT } from "@/i18n/provider";
import { meetsPolicy } from "@/lib/security/password";

export default function ResetPasswordPage() {
  const t = useT();
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!meetsPolicy(newPassword)) {
      setError(t("auth.passwordWeak"));
      return;
    }
    if (newPassword !== confirm) {
      setError(t("auth.passwordMismatch"));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      if (!res.ok) {
        setError(res.status === 401 ? t("errors.unauthorized") : t("errors.unknown"));
        return;
      }
      router.replace("/overview");
      router.refresh();
    } catch {
      setError(t("errors.network"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-fg mb-1">{t("auth.resetPassword")}</h1>
      <p className="text-xs text-muted mb-6">Thiết lập mật khẩu mới cho tài khoản của bạn.</p>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="pw">{t("auth.newPassword")}</Label>
          <PasswordInput id="pw" autoComplete="new-password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="confirm">{t("auth.confirmPassword")}</Label>
          <PasswordInput id="confirm" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        <FieldError message={error} />
        <Button type="submit" variant="primary" className="w-full" loading={loading}>
          {t("common.save")}
        </Button>
      </form>
    </div>
  );
}
