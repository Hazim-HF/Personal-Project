"use client";

import { useState } from "react";
import type { Note, TipKind } from "@/lib/api";
import NoteSheet from "@/app/components/NoteSheet";
import { useCareer } from "@/app/components/useCareer";
import { Card, GhostButton, Loading, PageShell } from "@/app/components/ui";
import { TIP_GROUPS } from "@/lib/career";

export default function TipsPage() {
  const career = useCareer();
  const [editing, setEditing] = useState<{ note: Note | null; kind: TipKind } | null>(null);
  const notes = career.data?.notes ?? [];

  return (
    <PageShell
      title="Tips"
      subtitle="Resume, LinkedIn, interview, networking, work and recruiter tips worth keeping."
      error={career.error}
      onDismissError={() => career.setError(null)}
    >
      {!career.data ? (
        <Loading />
      ) : (
        <div className="space-y-8">
          <nav aria-label="Tip sections" className="flex flex-wrap gap-2">
            {TIP_GROUPS.map((g) => (
              <a
                key={g.id}
                href={`#${g.id}`}
                className="rounded-full border border-white/10 px-4 py-1.5 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                {g.label}
              </a>
            ))}
          </nav>

          {TIP_GROUPS.map((g) => {
            const tips = notes.filter((n) => n.kind === g.kind);
            return (
              <section key={g.id} aria-labelledby={g.id}>
                <div className="mb-3 flex items-end justify-between gap-4">
                  <div>
                    <h2 id={g.id} className="scroll-mt-6 text-lg font-semibold">
                      {g.label}
                    </h2>
                    <p className="text-sm text-slate-400">{g.blurb}</p>
                  </div>
                  <GhostButton onClick={() => setEditing({ note: null, kind: g.kind })}>Add tip</GhostButton>
                </div>
                {tips.length === 0 ? (
                  <p className="text-sm text-slate-400">No tips here yet.</p>
                ) : (
                  <div className="space-y-4">
                    {tips.map((t) => (
                      <Card key={t.id}>
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-medium text-emerald-300">{t.title}</p>
                          <button
                            onClick={() => setEditing({ note: t, kind: g.kind })}
                            className="shrink-0 text-xs text-slate-400 hover:text-white"
                            aria-label={`Edit tip ${t.title}`}
                          >
                            Edit
                          </button>
                        </div>
                        <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-slate-300">
                          {t.body}
                        </p>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {editing && (
        <NoteSheet career={career} note={editing.note} kind={editing.kind} onClose={() => setEditing(null)} />
      )}
    </PageShell>
  );
}
