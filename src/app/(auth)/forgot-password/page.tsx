"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/input";
import { useT } from "@/i18n/provider";

export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.status === 429) {
        setError(t("errors.rate_limited"));
        return;
      }
      if (!res.ok) {
        setError(t("errors.validation"));
        return;
      }
      setSent(true);
    } catch {
      setError(t("errors.network"));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="text-center py-2">
        <CheckCircle2 className="h-9 w-9 text-success mx-auto mb-3" />
        <h1 className="text-lg font-semibold text-fg">{t("auth.resetSentTitle")}</h1>
        <p className="text-xs text-muted mt-2 leading-relaxed">{t("auth.resetSentDesc")}</p>
        <Link href="/login" className="inline-block mt-6 text-xs font-medium text-accent hover:underline">
          {t("auth.backToLogin")}
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-fg mb-1">{t("auth.resetPassword")}</h1>
      <p className="text-xs text-muted mb-6">Nhập email tài khoản để nhận liên kết đặt lại mật khẩu.</p>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <FieldError message={error} />
        <Button type="submit" variant="primary" className="w-full" loading={loading}>
          {t("auth.sendResetLink")}
        </Button>
      </form>

      <p className="text-xs text-muted text-center mt-6">
        <Link href="/login" className="hover:text-fg">
          {t("auth.backToLogin")}
        </Link>
      </p>
    </div>
  );
}
