"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Note } from "@/lib/api";
import { useLife, type Life } from "@/app/components/useLife";
import { Card, Chip, Empty, Field, Loading, PageShell, Pills, PrimaryButton, SearchInput, Sheet, SheetActions, inputClass, textareaClass } from "@/app/components/ui";
import { Star } from "@/app/doa/DoaCard";

const ALL = "__all";

export default function NotesPage() {
  const life = useLife();
  const { data } = life;
  const [editing, setEditing] = useState<{ note: Note | null } | null>(null);
  const [tag, setTag] = useState(ALL);
  const [query, setQuery] = useState("");

  const action = <PrimaryButton onClick={() => setEditing({ note: null })}>New note</PrimaryButton>;

  if (!data) {
    return (
      <PageShell title="Notes" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const notes = data.notes;
  const tags = [...new Set(notes.map((n) => n.tag).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const q = query.trim().toLowerCase();
  const shown = notes
    .filter((n) => tag === ALL || n.tag === tag)
    .filter((n) => !q || `${n.title}\n${n.body}`.toLowerCase().includes(q))
    // Pinned first, then newest first.
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.sortOrder - a.sortOrder);

  return (
    <PageShell
      title="Notes"
      subtitle="Everything else: reminders, quotes, lessons, ideas."
      action={action}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      {notes.length === 0 ? (
        <Empty>No notes yet.</Empty>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {tags.length > 0 ? (
              <Pills
                label="Filter by tag"
                value={tag}
                onChange={setTag}
                options={[{ value: ALL, label: "All", count: notes.length }, ...tags.map((t) => ({ value: t, label: t, count: notes.filter((n) => n.tag === t).length }))]}
              />
            ) : (
              <span />
            )}
            <SearchInput value={query} onChange={setQuery} placeholder="Search notes" />
          </div>
          {shown.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">Nothing matches.</p>
          ) : (
            <div className="mt-5 columns-1 gap-4 md:columns-2 lg:columns-3 [&>*]:mb-4 [&>*]:break-inside-avoid">
              {shown.map((n) => (
                <Card key={n.id} className={n.pinned ? "border-amber-300/30" : ""}>
                  <div className="flex items-start justify-between gap-2">
                    <button onClick={() => setEditing({ note: n })} className="min-w-0 text-left">
                      {n.title && <h3 className="font-semibold hover:text-amber-300">{n.title}</h3>}
                      {!n.title && <span className="text-sm text-slate-400 hover:text-white">Edit</span>}
                    </button>
                    <Star on={n.pinned} label={n.pinned ? "Unpin" : "Pin to the top"} onClick={() => life.saveNote(n.id, { pinned: !n.pinned })} />
                  </div>
                  {n.body && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">{n.body}</p>}
                  <div className="mt-3 flex items-center justify-between gap-3">
                    {n.tag ? <Chip>{n.tag}</Chip> : <span />}
                    <CopyButton text={n.body.trim() || n.title} label={n.title || "this note"} />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {editing && <NoteSheet life={life} note={editing.note} tags={tags} onClose={() => setEditing(null)} />}
    </PageShell>
  );
}

// Browsers can refuse the Clipboard API (a blocked permission, or a page that
// isn't on https). Copying from a selected, off-screen field still works there.
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.style.position = "fixed";
    field.style.opacity = "0";
    const focused = document.activeElement;
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    return copied;
  }
}

// Copies a note's text (not its title), ready to paste elsewhere.
function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    setState((await copyText(text)) ? "copied" : "failed");
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className={`shrink-0 rounded-full border px-3 py-1 text-xs transition hover:bg-white/10 ${
        state === "copied"
          ? "border-emerald-300/30 text-emerald-300"
          : state === "failed"
            ? "border-rose-300/30 text-rose-300"
            : "border-white/10 text-slate-300"
      }`}
    >
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy" : "Copy"}</span>
    </button>
  );
}

function NoteSheet({ life, note, tags, onClose }: { life: Life; note: Note | null; tags: string[]; onClose: () => void }) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [tag, setTag] = useState(note?.tag ?? "");
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await life.saveNote(note?.id ?? null, { title, body, tag, pinned });
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (note && (await life.removeNote(note.id))) onClose();
  }

  return (
    <Sheet title={note ? "Edit note" : "New note"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Note">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} className={textareaClass} />
        </Field>
        <Field label="Tag" hint="Optional, e.g. Quote, Lesson, Peringatan.">
          <input list="note-tags" value={tag} onChange={(e) => setTag(e.target.value)} className={inputClass} />
          <datalist id="note-tags">
            {tags.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <label className="flex items-center gap-3 text-sm text-slate-300">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-4 w-4 accent-amber-400" />
          Pin it: show it first, and on the Today page
        </label>
        <SheetActions
          saving={saving}
          canSave={!!title.trim() || !!body.trim()}
          saveLabel={note ? "Save" : "Add note"}
          onDelete={note ? handleDelete : undefined}
        />
      </form>
    </Sheet>
  );
}
