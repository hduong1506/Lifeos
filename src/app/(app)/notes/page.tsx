"use client";

import { useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import LinkExt from "@tiptap/extension-link";
import {
  Archive,
  Bold,
  Check,
  Code,
  FileText,
  Folder,
  FolderPlus,
  Heading2,
  Italic,
  List,
  ListChecks,
  Loader2,
  Pin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import {
  createNote,
  createNoteFolder,
  deleteNote,
  deleteNoteFolder,
  getNote,
  listNoteFolders,
  listNotes,
  updateNote,
} from "@/services/notes";
import { relativeTime } from "@/lib/dates";
import { cn, normalizeTag } from "@/lib/utils";

function NotesInner() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();

  const [folderFilter, setFolderFilter] = useState<string>("all"); // "all" | "archived" | "unfiled" | folderId
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [folderModal, setFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedId = useRef<string | null>(null);

  const isArchivedView = folderFilter === "archived";
  const { data: folders = [] } = useQuery({ queryKey: ["note-folders"], queryFn: listNoteFolders });
  const { data: notes = [] } = useQuery({
    queryKey: ["notes", isArchivedView],
    queryFn: () => listNotes({ archived: isArchivedView }),
  });
  const { data: activeNote } = useQuery({
    queryKey: ["note", selectedId],
    queryFn: () => getNote(selectedId!),
    enabled: Boolean(selectedId),
  });

  const createNoteMut = useMutation({
    mutationFn: () =>
      createNote({
        folder_id: folderFilter !== "all" && folderFilter !== "archived" && folderFilter !== "unfiled" ? folderFilter : null,
      }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["notes"] });
      setSelectedId(created.id);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Không thể tạo ghi chú mới.";
      toast({ title: "Tạo ghi chú thất bại", description: msg, tone: "error" });
    },
  });

  const updateNoteMut = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateNote>[1] }) => updateNote(id, patch),
    onSuccess: (saved) => {
      setSaveState("saved");
      qc.setQueryData(["note", saved.id], saved);
      qc.invalidateQueries({ queryKey: ["notes"] });
    },
    onError: () => {
      setSaveState("idle");
      toast({ title: t("errors.unknown"), tone: "error" });
    },
  });

  const deleteNoteMut = useMutation({
    mutationFn: deleteNote,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notes"] });
      setDeletingNoteId(null);
      setSelectedId(null);
    },
  });

  const createFolderMut = useMutation({
    mutationFn: () => createNoteFolder(newFolderName.trim()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["note-folders"] });
      setNewFolderName("");
      setFolderModal(false);
    },
  });

  const deleteFolderMut = useMutation({
    mutationFn: deleteNoteFolder,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["note-folders"] });
      setFolderFilter("all");
    },
  });

  useEffect(() => {
    if (params.get("new") === "1") {
      createNoteMut.mutate();
      router.replace("/notes");
    } else if (params.get("note")) {
      setSelectedId(params.get("note"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const scheduleSave = (patch: Parameters<typeof updateNote>[1]) => {
    if (!selectedId) return;
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const targetId = selectedId;
    saveTimer.current = setTimeout(() => {
      updateNoteMut.mutate({ id: targetId, patch });
    }, 650);
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      LinkExt.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder: t("notes.placeholder") }),
    ],
    content: { type: "doc", content: [{ type: "paragraph" }] },
    onUpdate: ({ editor: ed }) => {
      if (!selectedId || hydratedId.current !== selectedId) return;
      scheduleSave({
        content: ed.getJSON() as Record<string, unknown>,
        content_text: ed.getText(),
      });
    },
  });

  // Hydrate editor when switching notes
  useEffect(() => {
    if (!activeNote || !editor) return;
    if (hydratedId.current === activeNote.id) return;
    hydratedId.current = activeNote.id;
    setTitle(activeNote.title);
    setTagsRaw(activeNote.tags.join(", "));
    setSaveState("saved");
    editor.commands.setContent(activeNote.content ?? { type: "doc", content: [{ type: "paragraph" }] }, false);
  }, [activeNote, editor]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (folderFilter === "unfiled" && n.folder_id !== null) return false;
      if (folderFilter !== "all" && folderFilter !== "archived" && folderFilter !== "unfiled" && n.folder_id !== folderFilter) {
        return false;
      }
      if (q && !n.title.toLowerCase().includes(q) && !n.content_text.toLowerCase().includes(q) && !n.tags.some((tg) => tg.includes(q))) {
        return false;
      }
      return true;
    });
  }, [notes, folderFilter, search]);

  return (
    <PageTransition className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-8.5rem)]">
      {/* Left rail: folders & note list */}
      <aside className="lg:col-span-4 xl:col-span-3 glass-panel flex flex-col overflow-hidden">
        <div className="p-3 border-b border-line space-y-2">
          <div className="flex items-center gap-1.5">
            <Button variant="primary" size="sm" className="flex-1" onClick={() => createNoteMut.mutate()} loading={createNoteMut.isPending}>
              <Plus className="h-3.5 w-3.5" />
              {t("notes.newNote")}
            </Button>
            <Button variant="secondary" size="icon" onClick={() => setFolderModal(true)} title={t("notes.newFolder")}>
              <FolderPlus className="h-4 w-4" />
            </Button>
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("common.search") + "..."}
              className="pl-8 h-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1 pt-1">
            {[
              { id: "all", label: t("notes.allNotes") },
              { id: "unfiled", label: t("notes.unfiled") },
              { id: "archived", label: t("notes.archived") },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFolderFilter(item.id)}
                className={cn(
                  "px-2 py-0.5 rounded text-2xs font-medium transition-colors",
                  folderFilter === item.id ? "bg-fg text-bg" : "bg-sunken text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFolderFilter(f.id)}
                className={cn(
                  "px-2 py-0.5 rounded text-2xs font-medium inline-flex items-center gap-1 transition-colors",
                  folderFilter === f.id ? "bg-fg text-bg" : "bg-sunken text-muted hover:text-fg",
                )}
              >
                <Folder className="h-2.5 w-2.5" />
                {f.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-line/60">
          {filteredNotes.length === 0 ? (
            <p className="text-xs text-muted text-center py-10 px-4">{t("common.empty")}</p>
          ) : (
            filteredNotes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(n.id)}
                className={cn(
                  "w-full text-left px-3.5 py-3 transition-colors hover:bg-sunken/40 space-y-1",
                  selectedId === n.id && "bg-sunken/70 border-l-2 border-accent",
                )}
              >
                <div className="flex items-center gap-1.5">
                  {n.pinned && <Pin className="h-3 w-3 text-accent shrink-0" />}
                  <p className="text-sm font-medium text-fg truncate flex-1">{n.title || t("notes.untitled")}</p>
                </div>
                {n.content_text && <p className="text-xs text-muted line-clamp-2">{n.content_text}</p>}
                <p className="text-2xs font-mono text-subtle">{relativeTime(n.updated_at, locale)}</p>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Right pane: rich text editor */}
      <section className="lg:col-span-8 xl:col-span-9 glass-panel flex flex-col overflow-hidden">
        {!activeNote ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <EmptyState
              icon={<FileText className="h-7 w-7" />}
              title={t("notes.empty")}
              className="border-0 bg-transparent"
              action={
                <Button variant="primary" size="sm" onClick={() => createNoteMut.mutate()}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("notes.newNote")}
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Editor toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-line bg-sunken/30">
              <div className="flex items-center gap-1">
                <Button
                  variant={editor?.isActive("bold") ? "subtle" : "ghost"}
                  size="icon"
                  onClick={() => editor?.chain().focus().toggleBold().run()}
                  title="Bold"
                >
                  <Bold className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant={editor?.isActive("italic") ? "subtle" : "ghost"}
                  size="icon"
                  onClick={() => editor?.chain().focus().toggleItalic().run()}
                  title="Italic"
                >
                  <Italic className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant={editor?.isActive("heading", { level: 2 }) ? "subtle" : "ghost"}
                  size="icon"
                  onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                  title="Heading"
                >
                  <Heading2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant={editor?.isActive("bulletList") ? "subtle" : "ghost"}
                  size="icon"
                  onClick={() => editor?.chain().focus().toggleBulletList().run()}
                  title="Bullet list"
                >
                  <List className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant={editor?.isActive("taskList") ? "subtle" : "ghost"}
                  size="icon"
                  onClick={() => editor?.chain().focus().toggleTaskList().run()}
                  title="Task list"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant={editor?.isActive("codeBlock") ? "subtle" : "ghost"}
                  size="icon"
                  onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
                  title="Code block"
                >
                  <Code className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-2xs font-mono text-muted inline-flex items-center gap-1">
                  {saveState === "saving" && (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      {t("common.saving")}
                    </>
                  )}
                  {saveState === "saved" && (
                    <>
                      <Check className="h-3 w-3 text-success" />
                      {t("common.saved")}
                    </>
                  )}
                </span>

                <Select
                  value={activeNote.folder_id ?? ""}
                  onChange={(e) => updateNoteMut.mutate({ id: activeNote.id, patch: { folder_id: e.target.value || null } })}
                  className="h-7 text-xs w-32"
                >
                  <option value="">{t("notes.unfiled")}</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>

                <Button
                  variant={activeNote.pinned ? "subtle" : "ghost"}
                  size="icon"
                  onClick={() => updateNoteMut.mutate({ id: activeNote.id, patch: { pinned: !activeNote.pinned } })}
                  title={activeNote.pinned ? t("notes.unpin") : t("notes.pin")}
                >
                  <Pin className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    updateNoteMut.mutate({
                      id: activeNote.id,
                      patch: { archived_at: activeNote.archived_at ? null : new Date().toISOString() },
                    })
                  }
                  title={activeNote.archived_at ? t("common.unarchive") : t("common.archive")}
                >
                  <Archive className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setDeletingNoteId(activeNote.id)} title={t("common.delete")}>
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </Button>
              </div>
            </div>

            {/* Title, tags, body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  scheduleSave({ title: e.target.value });
                }}
                placeholder={t("notes.untitled")}
                className="w-full bg-transparent text-2xl font-semibold tracking-tight text-fg placeholder:text-subtle focus:outline-none"
              />
              <input
                value={tagsRaw}
                onChange={(e) => {
                  setTagsRaw(e.target.value);
                  const tags = e.target.value.split(",").map(normalizeTag).filter(Boolean);
                  scheduleSave({ tags });
                }}
                placeholder={`${t("notes.tags")}: nhật-ký, ý-tưởng, học-tập...`}
                className="w-full bg-transparent font-mono text-xs text-muted placeholder:text-subtle focus:outline-none pb-3 border-b border-line"
              />
              <EditorContent editor={editor} />
            </div>
          </>
        )}
      </section>

      {/* Folder modal */}
      <Modal
        open={folderModal}
        onClose={() => setFolderModal(false)}
        title={t("notes.newFolder")}
        size="sm"
        footer={
          <Button
            variant="primary"
            size="sm"
            disabled={!newFolderName.trim()}
            loading={createFolderMut.isPending}
            onClick={() => createFolderMut.mutate()}
          >
            {t("common.create")}
          </Button>
        }
      >
        <div className="space-y-4">
          <Input value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="Tên thư mục..." />
          {folders.length > 0 && (
            <ul className="divide-y divide-line pt-2">
              {folders.map((f) => (
                <li key={f.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{f.name}</span>
                  <button type="button" onClick={() => deleteFolderMut.mutate(f.id)} className="text-muted hover:text-danger">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingNoteId)}
        onClose={() => setDeletingNoteId(null)}
        onConfirm={() => deletingNoteId && deleteNoteMut.mutate(deletingNoteId)}
        title={t("common.confirmDeleteTitle")}
        description={t("common.confirmDeleteDesc")}
        loading={deleteNoteMut.isPending}
      />
    </PageTransition>
  );
}

export default function NotesPage() {
  return (
    <Suspense>
      <NotesInner />
    </Suspense>
  );
}
