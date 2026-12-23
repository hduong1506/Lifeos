export type PasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4;
  checks: {
    length: boolean;
    lower: boolean;
    upper: boolean;
    digit: boolean;
    symbol: boolean;
  };
};

const COMMON = new Set([
  "password", "password1", "123456789", "1234567890", "qwertyuiop", "matkhau123", "iloveyou12",
  "abc1234567", "admin12345", "letmein123", "welcome123", "11111111111",
]);

/** Heuristic strength meter (UX only — Supabase Auth enforces the real policy). */
export function evaluatePassword(pw: string): PasswordStrength {
  const checks = {
    length: pw.length >= 10,
    lower: /[a-z]/.test(pw),
    upper: /[A-Z]/.test(pw),
    digit: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  };
  if (!pw) return { score: 0, checks };
  let score = Object.values(checks).filter(Boolean).length - 1;
  if (pw.length >= 14) score += 1;
  if (COMMON.has(pw.toLowerCase())) score = 0;
  if (/^(.)\1+$/.test(pw)) score = 0;
  score = Math.max(0, Math.min(4, score));
  return { score: score as PasswordStrength["score"], checks };
}

/** Minimum policy aligned with supabase/config.toml (length ≥ 10, lower+upper+digit). */
export function meetsPolicy(pw: string): boolean {
  const { checks } = evaluatePassword(pw);
  return checks.length && checks.lower && checks.upper && checks.digit && pw.length <= 72;
}
