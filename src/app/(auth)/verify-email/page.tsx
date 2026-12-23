"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/provider";

function VerifyContent() {
  const t = useT();
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);

  async function onResend() {
    if (!email) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) setResent(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="text-center py-2">
      <div className="h-10 w-10 rounded-lg bg-accent/12 text-accent flex items-center justify-center mx-auto mb-4">
        <Mail className="h-5 w-5" />
      </div>
      <h1 className="text-lg font-semibold text-fg">{t("auth.verifyTitle")}</h1>
      <p className="text-xs text-muted mt-2 leading-relaxed">{t("auth.verifyDesc")}</p>
      {email && <p className="text-xs font-mono text-fg mt-3 bg-sunken rounded py-1.5 px-3 inline-block">{email}</p>}
      <div className="mt-6 space-y-2">
        {email && (
          <Button variant="secondary" size="sm" className="w-full" onClick={onResend} loading={loading}>
            {resent ? t("auth.verificationResent") : t("auth.resendVerification")}
          </Button>
        )}
        <Link href="/login" className="block text-xs text-muted hover:text-fg pt-2">
          {t("auth.backToLogin")}
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyContent />
    </Suspense>
  );
}
