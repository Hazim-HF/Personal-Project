"use client";

import { useState, type FormEvent } from "react";
import type { Note } from "@/lib/api";
import { useCareer, type Career } from "@/app/components/useCareer";
import { Card, GhostButton, Loading, PageShell, PrimaryButton, inputClass } from "@/app/components/ui";
import NoteSheet from "@/app/components/NoteSheet";
import { formatDate } from "@/lib/career";

// One question with a box for what was said, saved when you leave the box.
function QuestionItem({ note, index, career, onEdit }: { note: Note; index: number; career: Career; onEdit: () => void }) {
  const [answer, setAnswer] = useState(note.body);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (answer === note.body) return;
    setSaving(true);
    await career.saveNote(note.id, { body: answer });
    setSaving(false);
  }

  return (
    <li className="rounded-3xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">
          <span className="mr-2 text-emerald-300">{index + 1}.</span>
          {note.title}
        </p>
        <button onClick={onEdit} className="shrink-0 text-xs text-slate-400 hover:text-white">
          Edit
        </button>
      </div>
      <textarea
        aria-label={`What was said: ${note.title}`}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        onBlur={save}
        rows={2}
        placeholder="What did they say?"
        className={`${inputClass} mt-3`}
      />
      <p className="mt-1 h-4 text-xs text-slate-400" aria-live="polite">
        {saving ? "Saving…" : ""}
      </p>
    </li>
  );
}

export default function OneToOnePage() {
  const career = useCareer();
  const [newQuestion, setNewQuestion] = useState("");
  const [editing, setEditing] = useState<{ note: Note | null; kind: "ONE_TO_ONE" | "SESSION" } | null>(null);
  const notes = career.data?.notes ?? [];
  const questions = notes.filter((n) => n.kind === "ONE_TO_ONE");
  const sessions = notes
    .filter((n) => n.kind === "SESSION")
    .sort((a, b) => (b.noteDate ?? "").localeCompare(a.noteDate ?? ""));

  async function addQuestion(e: FormEvent) {
    e.preventDefault();
    if (!newQuestion.trim()) return;
    if (await career.saveNote(null, { kind: "ONE_TO_ONE", title: newQuestion.trim() })) setNewQuestion("");
  }

  return (
    <PageShell
      title="One-to-one dengan boss besar"
      subtitle="Questions to ask, and what was said."
      error={career.error}
      onDismissError={() => career.setError(null)}
    >
      {!career.data ? (
        <Loading />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <ol className="space-y-3">
              {questions.map((q, i) => (
                // Keyed on updatedAt too, so an edit made in the sheet shows here.
                <QuestionItem
                  key={`${q.id}:${q.updatedAt}`}
                  note={q}
                  index={i}
                  career={career}
                  onEdit={() => setEditing({ note: q, kind: "ONE_TO_ONE" })}
                />
              ))}
            </ol>
            <form onSubmit={addQuestion} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                placeholder="Add a question…"
                aria-label="New question"
                className={inputClass}
              />
              <GhostButton type="submit" disabled={!newQuestion.trim()}>
                Add question
              </GhostButton>
            </form>
          </div>

          <Card className="h-fit">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-semibold">Session notes</h2>
              <PrimaryButton onClick={() => setEditing({ note: null, kind: "SESSION" })}>Add notes</PrimaryButton>
            </div>
            {sessions.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">
                After a one-to-one, add the date and anything worth remembering: feedback, next steps, follow-ups.
              </p>
            ) : (
              <ul className="mt-4 space-y-4">
                {sessions.map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => setEditing({ note: s, kind: "SESSION" })}
                      className="w-full text-left"
                      aria-label={`Edit notes from ${formatDate(s.noteDate) || "a session"}`}
                    >
                      <p className="text-xs text-emerald-300">{formatDate(s.noteDate)}</p>
                      {s.title && <p className="font-medium">{s.title}</p>}
                      <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm text-slate-300">{s.body}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {editing && (
        <NoteSheet career={career} note={editing.note} kind={editing.kind} onClose={() => setEditing(null)} />
      )}
    </PageShell>
  );
}
