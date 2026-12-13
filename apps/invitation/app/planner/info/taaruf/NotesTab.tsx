"use client";

import { useState, type FormEvent } from "react";
import {
  ApiError,
  createTaarufNote,
  deleteTaarufNote,
  updateTaarufNote,
  type Taaruf,
  type TaarufNote,
  type TaarufNoteKind,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { formatDate, toDateInput } from "@/lib/wedding";
import { card, input, label, primaryButton, secondaryButton } from "../../ui";
import { EmptyState, Sheet, SheetActions, type Update } from "./shared";

// Newest first; undated notes after dated ones.
const byDate = (a: TaarufNote, b: TaarufNote) =>
  (b.noteDate ? new Date(b.noteDate).getTime() : 0) - (a.noteDate ? new Date(a.noteDate).getTime() : 0) || a.sortOrder - b.sortOrder;

export default function NotesTab({ data, update }: { data: Taaruf; update: Update }) {
  const { t } = useLang();
  const [editing, setEditing] = useState<{ kind: TaarufNoteKind; note: TaarufNote | null } | null>(null);
  const [showAfter, setShowAfter] = useState(false);

  const notes = data.notes.filter((n) => n.kind === "NOTE").sort(byDate);
  const after = data.notes.filter((n) => n.kind === "AFTER_NIKAH");

  function saved(note: TaarufNote, removed = false) {
    update((d) => ({
      ...d,
      notes: removed
        ? d.notes.filter((n) => n.id !== note.id)
        : d.notes.some((n) => n.id === note.id)
          ? d.notes.map((n) => (n.id === note.id ? note : n))
          : [...d.notes, note],
    }));
    setEditing(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button type="button" onClick={() => setEditing({ kind: "NOTE", note: null })} className={primaryButton}>
          + {t("tn.add")}
        </button>
      </div>

      {notes.length === 0 ? (
        <EmptyState>{t("tn.empty")}</EmptyState>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          {notes.map((n) => (
            <NoteCard key={n.id} note={n} onEdit={() => setEditing({ kind: "NOTE", note: n })} />
          ))}
        </ul>
      )}

      {/* Kept closed until the user chooses to look. */}
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold text-ink-strong">🔒 {t("tn.after")}</h2>
            <p className="mt-0.5 text-xs text-ink-muted">{t("tn.afterHelp")}</p>
          </div>
          <button type="button" onClick={() => setShowAfter((v) => !v)} aria-expanded={showAfter} className={secondaryButton}>
            {showAfter ? t("tn.afterHide") : t("tn.afterShow", { n: after.length })}
          </button>
        </div>
        {showAfter && (
          <>
            {after.length > 0 && (
              <ul className="mt-3 divide-y divide-paper-edge">
                {after.map((n) => (
                  <li key={n.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-ink-strong">{n.title}</p>
                      {n.body && <p className="whitespace-pre-line break-words text-xs text-ink-muted">{n.body}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing({ kind: "AFTER_NIKAH", note: n })}
                      className="-mr-2 shrink-0 rounded-full px-2 py-1 text-xs font-medium text-ink-muted hover:text-lavender"
                    >
                      {t("common.edit")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => setEditing({ kind: "AFTER_NIKAH", note: null })}
              className="mt-2 py-1.5 text-sm font-medium text-lavender hover:underline"
            >
              + {t("tn.addAfter")}
            </button>
          </>
        )}
      </section>

      {editing && <NoteEditor kind={editing.kind} note={editing.note} onClose={() => setEditing(null)} onSaved={saved} />}
    </div>
  );
}

function NoteCard({ note, onEdit }: { note: TaarufNote; onEdit: () => void }) {
  const { t, lang } = useLang();
  const [expanded, setExpanded] = useState(false);
  const long = note.body.length > 320 || note.body.split("\n").length > 7;

  return (
    <li className={`${card} flex min-w-0 flex-col`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-ink-muted">{note.noteDate ? formatDate(note.noteDate, lang, { month: "short" }) : ""}</span>
        <button type="button" onClick={onEdit} className="-mr-2 -mt-1 rounded-full px-2 py-1 text-xs font-medium text-ink-muted hover:text-lavender">
          {t("common.edit")}
        </button>
      </div>
      {note.title && <h2 className="mt-1 break-words font-semibold text-ink-strong">{note.title}</h2>}
      {note.body && (
        <p className={`mt-2 whitespace-pre-line break-words text-sm leading-6 text-ink ${long && !expanded ? "line-clamp-7" : ""}`}>{note.body}</p>
      )}
      {long && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 self-start py-1 text-xs text-lavender hover:underline">
          {expanded ? t("info.less") : t("info.more")}
        </button>
      )}
      {note.source && <p className="mt-auto pt-3 text-xs italic text-ink-muted">{t("tn.source", { source: note.source })}</p>}
    </li>
  );
}

const TEXT = {
  NOTE: { add: "tn.new", edit: "tn.edit", title: "tn.f.title", body: "tn.f.body" },
  CHECKLIST: { add: "tn.newCriterion", edit: "tn.editCriterion", title: "tn.f.criterion", body: "tn.f.description" },
  AFTER_NIKAH: { add: "tn.newAfter", edit: "tn.editAfter", title: "tn.f.reference", body: "tn.f.body" },
} as const;

// Editor for every kind of taaruf note: a dated note, a checklist criterion or
// an after-nikah reference.
export function NoteEditor({
  kind,
  note,
  onClose,
  onSaved,
}: {
  kind: TaarufNoteKind;
  note: TaarufNote | null;
  onClose: () => void;
  onSaved: (note: TaarufNote, removed?: boolean) => void;
}) {
  const { t } = useLang();
  const text = TEXT[kind];
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [source, setSource] = useState(note?.source ?? "");
  const [noteDate, setNoteDate] = useState(note ? toDateInput(note.noteDate) : toDateInput(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() && !body.trim()) {
      setError(t("tn.required"));
      return;
    }
    setBusy(true);
    setError(null);
    const fields = {
      title,
      body,
      source: source || null,
      ...(kind === "NOTE" ? { noteDate: noteDate || null } : {}),
    };
    try {
      const res = note ? await updateTaarufNote(note.id, fields) : await createTaarufNote({ kind, ...fields });
      onSaved(res.note);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  async function remove() {
    if (!note || !window.confirm(t("common.confirmDelete"))) return;
    setBusy(true);
    try {
      await deleteTaarufNote(note.id);
      onSaved(note, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <Sheet title={note ? t(text.edit) : t(text.add)} subtitle={<>🔒 {t("info.private")}</>} onClose={onClose}>
      <form onSubmit={save} className="mt-4 space-y-4">
        {kind === "NOTE" && (
          <div className="sm:max-w-[12rem]">
            <label htmlFor="tn-date" className={label}>
              {t("tn.f.date")}
            </label>
            <input id="tn-date" type="date" value={noteDate} onChange={(e) => setNoteDate(e.target.value)} className={input} />
          </div>
        )}
        <div>
          <label htmlFor="tn-title" className={label}>
            {t(text.title)}
          </label>
          <input
            id="tn-title"
            data-autofocus={kind !== "NOTE" || undefined}
            required={kind !== "NOTE"}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="tn-body" className={label}>
            {t(text.body)}
          </label>
          <textarea
            id="tn-body"
            data-autofocus={kind === "NOTE" || undefined}
            rows={kind === "NOTE" ? 8 : 3}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={input}
          />
        </div>
        {kind !== "AFTER_NIKAH" && (
          <div>
            <label htmlFor="tn-source" className={label}>
              {t("tn.f.source")}
            </label>
            <input id="tn-source" maxLength={200} value={source} onChange={(e) => setSource(e.target.value)} className={input} />
          </div>
        )}
        <SheetActions busy={busy} onCancel={onClose} onDelete={note ? remove : undefined} error={error} />
      </form>
    </Sheet>
  );
}
