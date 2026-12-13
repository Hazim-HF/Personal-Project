"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ApiError, createNote, deleteNote, updateNote, type Note, type NoteCategory } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { formatDate } from "@/lib/wedding";
import { useReadyWedding } from "../WeddingContext";
import InfoSwitch from "./InfoSwitch";
import { card, chip, dangerButton, input, label, primaryButton, secondaryButton } from "../ui";

const CATEGORIES: NoteCategory[] = ["NIKAH", "KONTAK", "DOKUMEN", "KEWANGAN", "IDEA", "LAIN"];

// One-tap starting points for the details couples usually need to keep.
const SUGGESTIONS: { key: string; category: NoteCategory }[] = [
  { key: "mas_kahwin", category: "NIKAH" },
  { key: "hantaran", category: "KEWANGAN" },
  { key: "jurunikah", category: "NIKAH" },
  { key: "wali", category: "NIKAH" },
  { key: "saksi", category: "NIKAH" },
  { key: "sijil", category: "DOKUMEN" },
  { key: "pejabat", category: "DOKUMEN" },
  { key: "kursus", category: "DOKUMEN" },
  { key: "vendor", category: "KONTAK" },
  { key: "hantaran_list", category: "LAIN" },
  { key: "tema", category: "IDEA" },
  { key: "ukuran", category: "LAIN" },
];

const categoryClass: Record<NoteCategory, string> = {
  NIKAH: "bg-lavender/10 text-lavender",
  KONTAK: "bg-good/10 text-good",
  DOKUMEN: "bg-gold/10 text-gold",
  KEWANGAN: "bg-warn/10 text-warn",
  IDEA: "bg-plum/10 text-plum",
  LAIN: "bg-paper-edge text-ink",
};

// Pinned first, then most recently updated.
const sortNotes = (notes: Note[]) =>
  [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

type Draft = { note: Note | null; category: NoteCategory; title: string };

export default function InfoPage() {
  const { t, lang } = useLang();
  const { wedding, update } = useReadyWedding();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<NoteCategory | "ALL">("ALL");
  const [editing, setEditing] = useState<Draft | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const notes = useMemo(() => sortNotes(wedding.notes ?? []), [wedding.notes]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter(
      (n) =>
        (category === "ALL" || n.category === category) &&
        (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
    );
  }, [notes, query, category]);

  // Suggestions not already used as a title.
  const suggestions = useMemo(() => {
    const titles = new Set(notes.map((n) => n.title.trim().toLowerCase()));
    return SUGGESTIONS.filter((s) => !titles.has(t(`infoSug.${s.key}` as never).toLowerCase()));
  }, [notes, t]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(CATEGORIES.map((k) => [k, 0])) as Record<NoteCategory, number>;
    for (const n of notes) c[n.category] += 1;
    return c;
  }, [notes]);

  function saved(note: Note, removed = false) {
    update((w) => ({
      ...w,
      notes: removed
        ? (w.notes ?? []).filter((n) => n.id !== note.id)
        : (w.notes ?? []).some((n) => n.id === note.id)
          ? (w.notes ?? []).map((n) => (n.id === note.id ? note : n))
          : [note, ...(w.notes ?? [])],
    }));
  }

  async function togglePin(note: Note) {
    setMessage(null);
    try {
      const res = await updateNote(note.id, { pinned: !note.pinned });
      saved(res.note);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  return (
    <div className="space-y-5">
      <InfoSwitch />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl text-ink-strong">{t("info.title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">{t("info.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ note: null, category: category === "ALL" ? "NIKAH" : category, title: "" })}
          className={primaryButton}
        >
          + {t("info.add")}
        </button>
      </div>

      {/* Search + category filter */}
      <div className="space-y-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("info.search")}
          aria-label={t("info.search")}
          className={`${input} max-w-md`}
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("info.f.category")}>
          {(["ALL", ...CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                category === c ? "border-lavender bg-lavender text-white dark:text-paper" : "border-paper-edge bg-paper-light text-ink hover:border-lavender"
              }`}
            >
              {c === "ALL" ? `${t("common.all")} · ${notes.length}` : `${t(`noteCat.${c}`)} · ${counts[c]}`}
            </button>
          ))}
        </div>
        {message && (
          <p className="text-sm text-bad" role="alert">
            {message}
          </p>
        )}
      </div>

      {/* Quick suggestions */}
      {suggestions.length > 0 && (
        <section className={notes.length === 0 ? card : ""}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("info.suggestions")}</h2>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setEditing({ note: null, category: s.category, title: t(`infoSug.${s.key}` as never) })}
                className="rounded-full border border-dashed border-paper-edge px-3 py-1.5 text-xs text-ink transition hover:border-lavender hover:text-lavender"
              >
                + {t(`infoSug.${s.key}` as never)}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Notes */}
      {notes.length === 0 ? (
        <p className={`${card} text-center text-sm text-ink-muted`}>{t("info.empty")}</p>
      ) : visible.length === 0 ? (
        <p className={`${card} text-center text-sm text-ink-muted`}>{t("info.noMatch")}</p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              onEdit={() => setEditing({ note: n, category: n.category, title: n.title })}
              onTogglePin={() => togglePin(n)}
              updatedLabel={t("info.updated", { date: formatDate(n.updatedAt, lang, { month: "short" }) })}
            />
          ))}
        </ul>
      )}

      {editing && (
        <NoteEditor
          draft={editing}
          onClose={() => setEditing(null)}
          onSaved={(note, removed) => {
            saved(note, removed);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function NoteCard({
  note,
  onEdit,
  onTogglePin,
  updatedLabel,
}: {
  note: Note;
  onEdit: () => void;
  onTogglePin: () => void;
  updatedLabel: string;
}) {
  const { t } = useLang();
  const [expanded, setExpanded] = useState(false);
  const long = note.body.length > 280 || note.body.split("\n").length > 6;

  return (
    <li className={`${card} flex min-w-0 flex-col ${note.pinned ? "ring-1 ring-lavender/40" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <span className={`${chip} ${categoryClass[note.category]}`}>{t(`noteCat.${note.category}`)}</span>
        <button
          type="button"
          onClick={onTogglePin}
          aria-pressed={note.pinned}
          aria-label={note.pinned ? t("info.unpin") : t("info.pin")}
          title={note.pinned ? t("info.unpin") : t("info.pin")}
          className={`-mr-2 -mt-1 rounded-full px-2 py-1 text-base transition ${note.pinned ? "text-lavender" : "text-ink-muted hover:text-lavender"}`}
        >
          {note.pinned ? "★" : "☆"}
        </button>
      </div>

      <button type="button" onClick={onEdit} className="mt-2 text-left">
        <h2 className="break-words font-semibold text-ink-strong">{note.title}</h2>
      </button>

      {note.body && (
        <p className={`mt-2 whitespace-pre-line break-words text-sm leading-6 text-ink ${long && !expanded ? "line-clamp-6" : ""}`}>
          {note.body}
        </p>
      )}
      {long && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 self-start py-1 text-xs text-lavender hover:underline">
          {expanded ? t("info.less") : t("info.more")}
        </button>
      )}

      {note.link && (
        <a
          href={note.link}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 self-start truncate py-1 text-xs text-lavender hover:underline"
          title={note.link}
        >
          ↗ {t("info.openLink")}
        </a>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs text-ink-muted">
        <span>{updatedLabel}</span>
        <button type="button" onClick={onEdit} className="rounded-full px-2 py-1.5 font-medium text-ink hover:text-lavender">
          {t("common.edit")}
        </button>
      </div>
    </li>
  );
}

function NoteEditor({
  draft,
  onClose,
  onSaved,
}: {
  draft: Draft;
  onClose: () => void;
  onSaved: (note: Note, removed?: boolean) => void;
}) {
  const { t } = useLang();
  const existing = draft.note;
  const [category, setCategory] = useState<NoteCategory>(draft.category);
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(existing?.body ?? "");
  const [link, setLink] = useState(existing?.link ?? "");
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    // Prefilled from a suggestion: jump straight to the details.
    const target = draft.title ? "#note-body" : "#note-title";
    dialogRef.current?.querySelector<HTMLElement>(target)?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose, draft.title]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const input = { category, title, body, link: link || null, pinned };
    try {
      const res = existing ? await updateNote(existing.id, input) : await createNote(input);
      onSaved(res.note);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!existing || !window.confirm(t("common.confirmDelete"))) return;
    try {
      await deleteNote(existing.id);
      onSaved(existing, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="note-editor-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-paper-edge bg-paper-light p-6 shadow-2xl sm:rounded-3xl"
      >
        <h2 id="note-editor-title" className="font-serif text-2xl text-ink-strong">
          {existing ? t("info.edit") : t("info.new")}
        </h2>
        <p className="mt-1 text-xs text-ink-muted">🔒 {t("info.private")}</p>
        <form onSubmit={save} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
            <div>
              <label htmlFor="note-title" className={label}>
                {t("info.f.title")}
              </label>
              <input id="note-title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={input} />
            </div>
            <div>
              <label htmlFor="note-category" className={label}>
                {t("info.f.category")}
              </label>
              <select id="note-category" value={category} onChange={(e) => setCategory(e.target.value as NoteCategory)} className={input}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`noteCat.${c}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="note-body" className={label}>
              {t("info.f.body")}
            </label>
            <textarea
              id="note-body"
              rows={7}
              maxLength={5000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t("info.f.bodyHint")}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="note-link" className={label}>
              {t("info.f.link")}
            </label>
            <input id="note-link" type="url" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} className={input} />
          </div>
          <label className="flex cursor-pointer items-center gap-2 py-1 text-sm text-ink">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-5 w-5 accent-lavender" />
            {t("info.f.pinned")}
          </label>
          {error && (
            <p className="text-sm text-bad" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {existing ? (
              <button type="button" onClick={remove} className={dangerButton}>
                {t("common.delete")}
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className={secondaryButton}>
                {t("common.cancel")}
              </button>
              <button type="submit" disabled={busy} className={primaryButton}>
                {busy ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
