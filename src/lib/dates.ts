import {
  addDays,
  differenceInCalendarDays,
  endOfDay,
  format,
  formatDistanceToNowStrict,
  isSameDay,
  isToday,
  isTomorrow,
  isYesterday,
  parseISO,
  startOfDay,
} from "date-fns";
import { enUS, vi } from "date-fns/locale";
import type { Locale as AppLocale } from "@/types/models";

export const dfLocale = (locale: AppLocale) => (locale === "en" ? enUS : vi);

/** Local calendar date as YYYY-MM-DD (no UTC shift). */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parse YYYY-MM-DD as a LOCAL date (Date constructor would treat it as UTC). */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** All-day deadline → end of that local day, as an instant. */
export function allDayDeadline(dateKey: string): string {
  const d = fromDateKey(dateKey);
  d.setHours(23, 59, 0, 0);
  return d.toISOString();
}

/** All-day calendar events are stored at UTC midnight so the date never shifts. */
export function allDayToUtc(dateKey: string): string {
  return `${dateKey}T00:00:00.000Z`;
}
export function utcToAllDayKey(iso: string): string {
  return iso.slice(0, 10);
}

export function combineDateTime(dateKey: string, time: string): Date {
  const d = fromDateKey(dateKey);
  const [h, min] = time.split(":").map(Number);
  d.setHours(h ?? 0, min ?? 0, 0, 0);
  return d;
}

export function timeOf(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export type DayPeriod = "morning" | "afternoon" | "evening" | "night";
export function dayPeriod(d = new Date()): DayPeriod {
  const h = d.getHours();
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}

export function formatDate(iso: string | Date, pattern: string, locale: AppLocale): string {
  const d = typeof iso === "string" ? parseISO(iso) : iso;
  return format(d, pattern, { locale: dfLocale(locale) });
}

export function relativeTime(iso: string, locale: AppLocale): string {
  return formatDistanceToNowStrict(parseISO(iso), { addSuffix: true, locale: dfLocale(locale) });
}

export type DueState = "overdue" | "today" | "tomorrow" | "soon" | "later" | "none";
export function dueState(dueAt: string | null, done = false): DueState {
  if (!dueAt) return "none";
  const d = parseISO(dueAt);
  if (!done && d.getTime() < Date.now()) return "overdue";
  if (isToday(d)) return "today";
  if (isTomorrow(d)) return "tomorrow";
  if (differenceInCalendarDays(d, new Date()) <= 7) return "soon";
  return "later";
}

export function humanDue(dueAt: string, allDay: boolean, locale: AppLocale, labels: { today: string; tomorrow: string; yesterday: string }): string {
  const d = parseISO(dueAt);
  const time = allDay ? "" : ` · ${format(d, "HH:mm")}`;
  if (isToday(d)) return labels.today + time;
  if (isTomorrow(d)) return labels.tomorrow + time;
  if (isYesterday(d)) return labels.yesterday + time;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return format(d, sameYear ? "d MMM" : "d MMM yyyy", { locale: dfLocale(locale) }) + time;
}

export function dayRange(d = new Date()) {
  return { start: startOfDay(d), end: endOfDay(d) };
}

export function eachDay(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export { isSameDay, parseISO, addDays, startOfDay, endOfDay };
