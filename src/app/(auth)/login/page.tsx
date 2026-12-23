"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, PasswordInput, Label, FieldError } from "@/components/ui/input";
import { useT } from "@/i18n/provider";
import { env, isSupabaseConfigured } from "@/lib/env";
import { getSupabaseBrowserClient, resetSupabaseBrowserClient } from "@/lib/supabase/client";
import { safeRedirectPath } from "@/lib/security/origin";

function LoginForm() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeRedirectPath(params.get("next"));
  const urlError = params.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    urlError === "link_expired"
      ? "Liên kết xác nhận đã hết hạn. Vui lòng yêu cầu liên kết mới."
      : urlError
        ? t("errors.unauthorized")
        : null,
  );
  const [unverified, setUnverified] = useState(false);
  const [resent, setResent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setUnverified(false);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, remember }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "email_not_confirmed") {
          setUnverified(true);
          setError(t("auth.unverifiedNotice"));
        } else if (data.error === "rate_limited") {
          setError(t("errors.rate_limited"));
        } else if (data.error === "not_configured") {
          router.push("/setup");
        } else {
          setError(t("auth.invalidCredentials"));
        }
        return;
      }
      resetSupabaseBrowserClient();
      router.replace(next);
      router.refresh();
    } catch {
      setError(t("errors.network"));
    } finally {
      setLoading(false);
    }
  }

  async function onGoogle() {
    if (!isSupabaseConfigured || !env.googleOAuthEnabled) return;
    setOauthLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (err) {
        setError(t("errors.unknown"));
        setOauthLoading(false);
      }
    } catch {
      setError(t("errors.network"));
      setOauthLoading(false);
    }
  }

  async function onResend() {
    setResent(false);
    const res = await fetch("/api/auth/resend-verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (res.ok) setResent(true);
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-fg">{t("auth.signIn")}</h1>
        <p className="text-xs text-muted mt-1">{t("brand.tagline")}</p>
      </div>

      {!isSupabaseConfigured && (
        <div className="mb-4 p-3 rounded-md border border-warning/40 bg-warning/10 text-xs text-fg flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <div>
            Chưa cấu hình Supabase.{" "}
            <Link href="/setup" className="underline font-medium">
              Xem hướng dẫn thiết lập
            </Link>
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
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
          <div className="flex items-center justify-between mb-1.5">
            <Label htmlFor="password" className="mb-0">
              {t("auth.password")}
            </Label>
            <Link href="/forgot-password" className="text-xs text-muted hover:text-accent transition-colors">
              {t("auth.forgotPassword")}
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            placeholder="Nhập mật khẩu"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-muted cursor-pointer select-none">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="rounded border-line accent-accent"
          />
          {t("auth.rememberMe")}
        </label>

        {error && (
          <div className="space-y-2">
            <FieldError message={error} />
            {unverified && (
              <button type="button" onClick={onResend} className="text-xs text-accent hover:underline">
                {resent ? t("auth.verificationResent") : t("auth.resendVerification")}
              </button>
            )}
          </div>
        )}

        <Button type="submit" variant="primary" className="w-full" loading={loading}>
          {t("auth.signIn")}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </form>

      <div className="relative my-5">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-line" />
        </div>
        <div className="relative flex justify-center text-2xs uppercase tracking-wider">
          <span className="bg-surface px-2.5 text-muted">hoặc</span>
        </div>
      </div>

      <Button
        variant="secondary"
        className="w-full"
        onClick={onGoogle}
        loading={oauthLoading}
        disabled={!env.googleOAuthEnabled || !isSupabaseConfigured}
        title={!env.googleOAuthEnabled ? t("auth.googleNotConfigured") : undefined}
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.92 2.29-1.97 3v2.49h3.18c1.86-1.71 2.94-4.24 2.94-7.24 0-.42-.04-.83-.24-1.23z"
          />
          <path
            fill="currentColor"
            d="M12.17 21c2.65 0 4.88-.88 6.51-2.38l-3.18-2.49c-.88.59-2.01.94-3.33.94-2.56 0-4.73-1.73-5.51-4.05H3.38v2.56C5 18.81 8.33 21 12.17 21z"
          />
          <path
            fill="currentColor"
            d="M6.66 13.02c-.2-.59-.31-1.22-.31-1.87s.11-1.28.31-1.87V6.72H3.38A8.99 8.99 0 0 0 2.4 11.15c0 1.45.35 2.82.98 4.03l3.28-2.16z"
          />
          <path
            fill="currentColor"
            d="M12.17 5.23c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.04 2.29 14.82 1.3 12.17 1.3 8.33 1.3 5 3.49 3.38 6.72l3.28 2.56c.78-2.32 2.95-4.05 5.51-4.05z"
          />
        </svg>
        {t("auth.continueWithGoogle")}
      </Button>
      {!env.googleOAuthEnabled && (
        <p className="text-2xs text-muted text-center mt-1.5">{t("auth.googleNotConfigured")}</p>
      )}

      <p className="text-xs text-muted text-center mt-6">
        {t("auth.noAccount")}{" "}
        <Link href="/register" className="text-fg font-medium hover:text-accent transition-colors">
          {t("auth.createAccount")}
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
