import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type { Note, NoteFolder, NoteListItem } from "@/types/models";

const db = () => getSupabaseBrowserClient();

export async function listNoteFolders(): Promise<NoteFolder[]> {
  return unwrap(await db().from("note_folders").select("*").order("position").order("name"));
}

export async function createNoteFolder(name: string, parentId: string | null = null): Promise<NoteFolder> {
  return unwrap(await db().from("note_folders").insert({ name, parent_id: parentId }).select("*").single());
}

export async function deleteNoteFolder(id: string): Promise<void> {
  unwrap(await db().from("note_folders").delete().eq("id", id));
}

export async function listNotes(opts?: { archived?: boolean }): Promise<NoteListItem[]> {
  let q = db()
    .from("notes")
    .select("id, folder_id, title, content_text, tags, pinned, archived_at, created_at, updated_at")
    .order("pinned", { ascending: false })
    .order("updated_at", { ascending: false });
  if (opts?.archived) q = q.not("archived_at", "is", null);
  else q = q.is("archived_at", null);
  return unwrap(await q);
}

export async function getNote(id: string): Promise<Note> {
  return unwrap(await db().from("notes").select("*").eq("id", id).single());
}

export async function createNote(input?: { folder_id?: string | null; title?: string }): Promise<Note> {
  return unwrap(
    await db()
      .from("notes")
      .insert({
        folder_id: input?.folder_id ?? null,
        title: input?.title ?? "",
        content: { type: "doc", content: [{ type: "paragraph" }] },
        content_text: "",
      })
      .select("*")
      .single(),
  );
}

export async function updateNote(
  id: string,
  patch: Partial<Pick<Note, "title" | "content" | "content_text" | "folder_id" | "tags" | "pinned" | "archived_at">>,
): Promise<Note> {
  return unwrap(await db().from("notes").update(patch).eq("id", id).select("*").single());
}

export async function deleteNote(id: string): Promise<void> {
  unwrap(await db().from("notes").delete().eq("id", id));
}
