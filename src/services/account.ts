import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type {
  ActivityLog,
  AppNotification,
  AuthEvent,
  AuthSession,
  Profile,
  SearchResult,
  UserSettings,
} from "@/types/models";

const db = () => getSupabaseBrowserClient();

export async function getCurrentUser() {
  const { data, error } = await db().auth.getUser();
  if (error) return null;
  return data.user;
}

export async function getProfile(): Promise<Profile | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return unwrap(await db().from("profiles").select("*").eq("id", user.id).maybeSingle());
}

export async function updateProfile(patch: Partial<Pick<Profile, "full_name" | "avatar_url" | "timezone">>): Promise<Profile> {
  const user = await getCurrentUser();
  if (!user) throw new Error("unauthorized");
  return unwrap(await db().from("profiles").update(patch).eq("id", user.id).select("*").single());
}

export async function uploadAvatar(file: File): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("unauthorized");
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${user.id}/avatar-${Date.now()}.${ext}`;
  const up = await db().storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
  if (up.error) throw up.error;
  const { data } = db().storage.from("avatars").getPublicUrl(path);
  await updateProfile({ avatar_url: data.publicUrl });
  return data.publicUrl;
}

export async function getSettings(): Promise<UserSettings | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return unwrap(await db().from("user_settings").select("*").eq("user_id", user.id).maybeSingle());
}

export async function updateSettings(
  patch: Partial<Pick<UserSettings, "theme" | "language" | "week_starts_on" | "currency" | "dashboard_layout" | "notification_prefs" | "privacy">>,
): Promise<UserSettings> {
  const user = await getCurrentUser();
  if (!user) throw new Error("unauthorized");
  return unwrap(await db().from("user_settings").update(patch).eq("user_id", user.id).select("*").single());
}

export async function listNotifications(limit = 50): Promise<AppNotification[]> {
  return unwrap(
    await db().from("notifications").select("*").order("created_at", { ascending: false }).limit(limit),
  );
}

export async function generateNotifications(): Promise<number> {
  return unwrap(await db().rpc("generate_my_notifications"));
}

export async function markNotificationRead(id: string): Promise<void> {
  unwrap(await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id));
}

export async function markAllNotificationsRead(): Promise<void> {
  unwrap(await db().from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null));
}

export async function deleteNotification(id: string): Promise<void> {
  unwrap(await db().from("notifications").delete().eq("id", id));
}

export async function listActivityLogs(limit = 40): Promise<ActivityLog[]> {
  return unwrap(
    await db().from("activity_logs").select("*").order("created_at", { ascending: false }).limit(limit),
  );
}

export async function clearActivityLogs(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  unwrap(await db().from("activity_logs").delete().eq("user_id", user.id));
}

export async function listMySessions(): Promise<AuthSession[]> {
  return unwrap(await db().rpc("list_my_sessions"));
}

export async function revokeSession(sessionId: string): Promise<boolean> {
  return unwrap(await db().rpc("revoke_my_session", { p_session: sessionId }));
}

export async function signOutOtherSessions(): Promise<void> {
  const { error } = await db().auth.signOut({ scope: "others" });
  if (error) throw error;
}

export async function listAuthEvents(limit = 30): Promise<AuthEvent[]> {
  return unwrap(await db().rpc("my_auth_events", { p_limit: limit }));
}

export async function searchEverything(query: string, limit = 8): Promise<SearchResult[]> {
  if (!query.trim()) return [];
  return unwrap(await db().rpc("search_everything", { p_query: query.trim(), p_limit: limit }));
}
