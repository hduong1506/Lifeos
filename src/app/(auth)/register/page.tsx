"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, PasswordInput, Label, FieldError } from "@/components/ui/input";
import { useT } from "@/i18n/provider";
import { evaluatePassword, meetsPolicy } from "@/lib/security/password";
import { cn } from "@/lib/utils";

export default function RegisterPage() {
  const t = useT();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = evaluatePassword(password);
  const strengthText = t(`auth.strengthLabels.s${strength.score}` as "auth.strengthLabels.s0");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!meetsPolicy(password)) {
      setError(t("auth.passwordWeak"));
      return;
    }
    if (password !== confirm) {
      setError(t("auth.passwordMismatch"));
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "email_in_use") setError(t("auth.emailInUse"));
        else if (data.error === "rate_limited") setError(t("errors.rate_limited"));
        else if (data.error === "not_configured") router.push("/setup");
        else setError(t("errors.validation"));
        return;
      }
      if (data.requiresVerification) {
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
      } else {
        router.replace("/overview");
        router.refresh();
      }
    } catch {
      setError(t("errors.network"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-fg">{t("auth.createAccount")}</h1>
        <p className="text-xs text-muted mt-1">{t("brand.tagline")}</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="fullName">{t("auth.fullName")}</Label>
          <Input
            id="fullName"
            required
            maxLength={120}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nguyễn Văn A"
          />
        </div>

        <div>
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
          />
        </div>

        <div>
          <Label htmlFor="password">{t("auth.password")}</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            required
            placeholder="Tối thiểu 10 ký tự (chữ hoa, thường, số)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {password.length > 0 && (
            <div className="mt-2 space-y-2">
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={cn(
                      "h-1 flex-1 rounded-full transition-colors",
                      strength.score > idx
                        ? strength.score >= 3
                          ? "bg-success"
                          : strength.score === 2
                            ? "bg-warning"
                            : "bg-danger"
                        : "bg-sunken",
                    )}
                  />
                ))}
                <span className="text-2xs text-muted ml-2 font-mono">{strengthText}</span>
              </div>
              <ul className="grid grid-cols-2 gap-1 text-2xs text-muted">
                {(["length", "lower", "upper", "digit"] as const).map((k) => {
                  const ok = strength.checks[k];
                  return (
                    <li key={k} className={cn("flex items-center gap-1", ok && "text-success")}>
                      {ok ? <Check className="h-3 w-3" /> : <Circle className="h-2.5 w-2.5" />}
                      {t(`auth.pwChecks.${k}`)}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div>
          <Label htmlFor="confirm">{t("auth.confirmPassword")}</Label>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            required
            placeholder="Nhập lại mật khẩu"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>

        <FieldError message={error} />

        <Button type="submit" variant="primary" className="w-full" loading={loading}>
          {t("auth.signUp")}
        </Button>
      </form>

      <p className="text-xs text-muted text-center mt-6">
        {t("auth.hasAccount")}{" "}
        <Link href="/login" className="text-fg font-medium hover:text-accent transition-colors">
          {t("auth.signIn")}
        </Link>
      </p>
    </div>
  );
}
