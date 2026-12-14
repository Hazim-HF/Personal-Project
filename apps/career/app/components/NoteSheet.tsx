"use client";

import { useState, type FormEvent } from "react";
import type { Note, NoteKind } from "@/lib/api";
import type { Career } from "@/app/components/useCareer";
import { Field, GhostButton, PrimaryButton, Sheet, inputClass } from "@/app/components/ui";

const COPY: Record<NoteKind, { noun: string; titleLabel: string; bodyLabel: string; dated: boolean }> = {
  TIP: { noun: "tip", titleLabel: "Title", bodyLabel: "Tip", dated: false },
  ONE_TO_ONE: { noun: "question", titleLabel: "Question", bodyLabel: "What was said", dated: false },
  SESSION: { noun: "session note", titleLabel: "Title", bodyLabel: "Notes", dated: true },
  RESUME_TIP: { noun: "resume tip", titleLabel: "Title", bodyLabel: "Tip", dated: false },
  INTERVIEW_TIP: { noun: "interview tip", titleLabel: "Title", bodyLabel: "Tip", dated: false },
  NETWORKING_TIP: { noun: "networking tip", titleLabel: "Title", bodyLabel: "Tip", dated: false },
  LINKEDIN_TIP: { noun: "LinkedIn tip", titleLabel: "Title", bodyLabel: "Tip", dated: false },
  WORK_TIP: { noun: "work tip", titleLabel: "Title", bodyLabel: "Tip", dated: false },
  IDEA: { noun: "idea", titleLabel: "Idea", bodyLabel: "Details", dated: false },
};

const today = () => new Date().toISOString().slice(0, 10);

// Add or edit a tip, a one-to-one question, a session note or an idea for the site.
export default function NoteSheet({
  career,
  note,
  kind,
  onClose,
}: {
  career: Career;
  note: Note | null;
  kind: NoteKind;
  onClose: () => void;
}) {
  const copy = COPY[kind];
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [date, setDate] = useState(note?.noteDate ? note.noteDate.slice(0, 10) : copy.dated ? today() : "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await career.saveNote(note?.id ?? null, {
      kind,
      title,
      body,
      ...(copy.dated ? { noteDate: date || null } : {}),
    });
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (note && (await career.removeNote(note.id))) onClose();
  }

  return (
    <Sheet title={note ? `Edit ${copy.noun}` : `Add ${copy.noun}`} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        {copy.dated && (
          <Field label="Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
        )}
        <Field label={copy.titleLabel}>
          <input
            required={kind !== "SESSION"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={copy.bodyLabel}>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} className={inputClass} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <PrimaryButton type="submit" disabled={saving || (!title.trim() && !body.trim())}>
            {saving ? "Saving…" : note ? "Save" : `Add ${copy.noun}`}
          </PrimaryButton>
          {note &&
            (confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-400">Delete for good?</span>
                <GhostButton danger onClick={handleDelete}>
                  Yes, delete
                </GhostButton>
                <GhostButton onClick={() => setConfirmDelete(false)}>No</GhostButton>
              </div>
            ) : (
              <GhostButton danger onClick={() => setConfirmDelete(true)}>
                Delete
              </GhostButton>
            ))}
        </div>
      </form>
    </Sheet>
  );
}
