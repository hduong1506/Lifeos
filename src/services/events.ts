import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type { CalendarEvent, PaletteColor } from "@/types/models";

const db = () => getSupabaseBrowserClient();

export async function listEvents(fromIso?: string, toIso?: string): Promise<CalendarEvent[]> {
  let q = db().from("events").select("*").order("start_at", { ascending: true });
  if (fromIso && toIso) {
    // Include recurring events (which may have started before `fromIso`) plus range matches.
    q = q.or(`rrule.not.is.null,and(end_at.gte.${fromIso},start_at.lte.${toIso})`);
  }
  return unwrap(await q);
}

export interface EventInput {
  title: string;
  description?: string | null;
  location?: string | null;
  start_at: string;
  end_at: string;
  all_day?: boolean;
  timezone?: string;
  rrule?: string | null;
  color?: PaletteColor;
  task_id?: string | null;
}

export async function createEvent(input: EventInput): Promise<CalendarEvent> {
  return unwrap(await db().from("events").insert(input).select("*").single());
}

export async function updateEvent(id: string, patch: Partial<EventInput>): Promise<CalendarEvent> {
  return unwrap(await db().from("events").update(patch).eq("id", id).select("*").single());
}

export async function deleteEvent(id: string): Promise<void> {
  unwrap(await db().from("events").delete().eq("id", id));
}
