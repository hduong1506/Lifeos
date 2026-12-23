import type { Locale } from "@/types/models";

const ZERO_DECIMAL = new Set(["VND", "JPY", "KRW", "IDR"]);

export function formatMoney(amount: number, currency: string, locale: Locale, opts?: { compact?: boolean; sign?: boolean }): string {
  const intl = locale === "en" ? "en-US" : "vi-VN";
  const digits = ZERO_DECIMAL.has(currency) ? 0 : 2;
  try {
    const f = new Intl.NumberFormat(intl, {
      style: "currency",
      currency,
      maximumFractionDigits: opts?.compact ? 1 : digits,
      minimumFractionDigits: opts?.compact ? 0 : digits,
      notation: opts?.compact ? "compact" : "standard",
      signDisplay: opts?.sign ? "exceptZero" : "auto",
    });
    return f.format(amount);
  } catch {
    return `${amount.toLocaleString(intl)} ${currency}`;
  }
}

export function formatNumber(n: number, locale: Locale, maxFractionDigits = 0): string {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: maxFractionDigits }).format(n);
}

export function formatPercent(ratio: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "vi-VN", { style: "percent", maximumFractionDigits: 0 }).format(ratio);
}

/** Percentage change between periods; null when the baseline is zero. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / previous;
}

/** Parse a user-typed amount like "1.250.000", "1,250,000.50" or "1250000". */
export function parseAmount(raw: string, currency: string): number | null {
  const cleaned = raw.replace(/[^\d.,-]/g, "");
  if (!cleaned) return null;
  let normalized: string;
  if (ZERO_DECIMAL.has(currency)) {
    normalized = cleaned.replace(/[.,]/g, "");
  } else {
    const lastSep = Math.max(cleaned.lastIndexOf("."), cleaned.lastIndexOf(","));
    if (lastSep === -1) normalized = cleaned;
    else {
      const intPart = cleaned.slice(0, lastSep).replace(/[.,]/g, "");
      const dec = cleaned.slice(lastSep + 1);
      normalized = dec.length <= 2 ? `${intPart}.${dec}` : intPart + dec;
    }
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}
