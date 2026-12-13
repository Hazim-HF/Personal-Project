"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ApiError,
  createTaarufCandidate,
  deleteTaarufCandidate,
  updateTaarufCandidate,
  type Taaruf,
  type TaarufCandidate,
  type TaarufNote,
  type Verdict,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { card, chip, input, label, primaryButton, secondaryButton } from "../../ui";
import { NoteEditor } from "./NotesTab";
import { Choice, EmptyState, Progress, Sheet, SheetActions, answerMap, answerTone, candidateStats, verdictTone, type Update } from "./shared";

export default function CandidatesTab({
  data,
  update,
  onOpenQuestions,
}: {
  data: Taaruf;
  update: Update;
  onOpenQuestions: (candidateId: string) => void;
}) {
  const { t } = useLang();
  const [editing, setEditing] = useState<{ candidate: TaarufCandidate | null } | null>(null);
  const [criterion, setCriterion] = useState<{ note: TaarufNote | null } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const answers = useMemo(() => answerMap(data.answers), [data.answers]);
  const criteria = data.notes.filter((n) => n.kind === "CHECKLIST");
  const sources = [...new Set(criteria.map((c) => c.source).filter(Boolean))];

  function saved(candidate: TaarufCandidate, removed = false) {
    update((d) => ({
      ...d,
      candidates: removed
        ? d.candidates.filter((c) => c.id !== candidate.id)
        : d.candidates.some((c) => c.id === candidate.id)
          ? d.candidates.map((c) => (c.id === candidate.id ? candidate : c))
          : [...d.candidates, candidate],
      answers: removed ? d.answers.filter((a) => a.candidateId !== candidate.id) : d.answers,
    }));
  }

  async function setVerdict(candidate: TaarufCandidate, criterionId: string, verdict: Verdict | null) {
    const checklist = { ...candidate.checklist };
    if (verdict) checklist[criterionId] = verdict;
    else delete checklist[criterionId];
    setMessage(null);
    saved({ ...candidate, checklist });
    try {
      const res = await updateTaarufCandidate(candidate.id, { checklist });
      saved(res.candidate);
    } catch (err) {
      saved(candidate);
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  function noteSaved(note: TaarufNote, removed = false) {
    update((d) => ({
      ...d,
      notes: removed
        ? d.notes.filter((n) => n.id !== note.id)
        : d.notes.some((n) => n.id === note.id)
          ? d.notes.map((n) => (n.id === note.id ? note : n))
          : [...d.notes, note],
    }));
    setCriterion(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-3">
        {message && (
          <p className="mr-auto text-sm text-bad" role="alert">
            {message}
          </p>
        )}
        <button type="button" onClick={() => setEditing({ candidate: null })} className={primaryButton}>
          + {t("tc.add")}
        </button>
      </div>

      {data.candidates.length === 0 ? (
        <EmptyState>{t("tc.empty")}</EmptyState>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          {data.candidates.map((c) => {
            const stats = candidateStats(data.questions, answers, c.id);
            const yes = criteria.filter((x) => c.checklist[x.id] === "YES").length;
            return (
              <li key={c.id} className={`${card} flex min-w-0 flex-col`}>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="break-words font-serif text-3xl leading-tight text-ink-strong">{c.name}</h2>
                  <button
                    type="button"
                    onClick={() => setEditing({ candidate: c })}
                    className="-mr-2 shrink-0 rounded-full px-2 py-1.5 text-xs font-medium text-ink-muted hover:text-lavender"
                  >
                    {t("common.edit")}
                  </button>
                </div>

                <div className="mt-3">
                  <div className="mb-1.5 flex items-baseline justify-between text-xs text-ink-muted">
                    <span>{t("tc.progress")}</span>
                    <span>{stats.pct}%</span>
                  </div>
                  <Progress value={stats.pct} label={`${c.name}: ${t("tc.progress")}`} />
                  <p className="mt-2 text-sm text-ink">
                    {t("tq.asked", { asked: stats.asked, total: stats.total })}
                    <span className="text-ink-muted"> · {t("tq.wajib", { done: stats.wajibAsked, total: stats.wajibTotal })}</span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(["MATCH", "DISCUSS", "RED_FLAG"] as const).map((s) => (
                      <span key={s} className={`${chip} gap-1 ${answerTone[s].chip}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${answerTone[s].dot}`} aria-hidden />
                        {t(`answerStatus.${s}`)} {stats.byStatus[s]}
                      </span>
                    ))}
                  </div>
                </div>

                {criteria.length > 0 && (
                  <div className="mt-4 border-t border-paper-edge pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-ink-strong">{t("tc.checklist")}</h3>
                      <span className={`${chip} ${yes === criteria.length ? "bg-good/10 text-good" : "bg-paper-edge text-ink"}`}>
                        {t("tc.checklistScore", { yes, total: criteria.length })}
                      </span>
                    </div>
                    <ul className="mt-2 divide-y divide-paper-edge">
                      {criteria.map((x) => (
                        <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5">
                          <div className="min-w-0 flex-1 basis-40">
                            <p className="text-sm text-ink-strong">{x.title}</p>
                            {x.body && <p className="text-xs text-ink-muted">{x.body}</p>}
                          </div>
                          <Choice
                            label={x.title}
                            options={[
                              { value: "YES" as Verdict, label: t("tc.yes"), tone: verdictTone.YES },
                              { value: "NO" as Verdict, label: t("tc.no"), tone: verdictTone.NO },
                            ]}
                            value={c.checklist[x.id] ?? null}
                            onChange={(v) => setVerdict(c, x.id, v)}
                            clearable
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {c.note && <p className="mt-3 whitespace-pre-line break-words text-sm text-ink">{c.note}</p>}

                <button
                  type="button"
                  onClick={() => onOpenQuestions(c.id)}
                  className="mt-auto self-start pt-4 text-sm font-medium text-lavender hover:underline"
                >
                  {t("tc.openQuestions")} →
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* The criteria every candidate is checked against */}
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold text-ink-strong">{t("tc.criteria")}</h2>
            <p className="mt-0.5 max-w-xl text-xs text-ink-muted">{t("tc.criteriaHelp")}</p>
          </div>
          <button type="button" onClick={() => setCriterion({ note: null })} className={secondaryButton}>
            + {t("tc.addCriterion")}
          </button>
        </div>
        {criteria.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">{t("tc.noCriteria")}</p>
        ) : (
          <ol className="mt-3 divide-y divide-paper-edge">
            {criteria.map((x, i) => (
              <li key={x.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm text-ink-strong">
                    {i + 1}. {x.title}
                  </p>
                  {x.body && <p className="text-xs text-ink-muted">{x.body}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setCriterion({ note: x })}
                  className="-mr-2 shrink-0 rounded-full px-2 py-1 text-xs font-medium text-ink-muted hover:text-lavender"
                >
                  {t("common.edit")}
                </button>
              </li>
            ))}
          </ol>
        )}
        {sources.length > 0 && <p className="mt-2 text-xs text-ink-muted">{t("tn.source", { source: sources.join("; ") })}</p>}
      </section>

      {editing && (
        <CandidateEditor
          candidate={editing.candidate}
          onClose={() => setEditing(null)}
          onSaved={(c, removed) => {
            saved(c, removed);
            setEditing(null);
          }}
        />
      )}
      {criterion && <NoteEditor kind="CHECKLIST" note={criterion.note} onClose={() => setCriterion(null)} onSaved={noteSaved} />}
    </div>
  );
}

function CandidateEditor({
  candidate,
  onClose,
  onSaved,
}: {
  candidate: TaarufCandidate | null;
  onClose: () => void;
  onSaved: (c: TaarufCandidate, removed?: boolean) => void;
}) {
  const { t } = useLang();
  const [name, setName] = useState(candidate?.name ?? "");
  const [note, setNote] = useState(candidate?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = candidate ? await updateTaarufCandidate(candidate.id, { name, note }) : await createTaarufCandidate({ name, note });
      onSaved(res.candidate);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  async function remove() {
    if (!candidate || !window.confirm(t("tc.confirmDelete"))) return;
    setBusy(true);
    try {
      await deleteTaarufCandidate(candidate.id);
      onSaved(candidate, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <Sheet title={candidate ? t("tc.edit") : t("tc.new")} subtitle={<>🔒 {t("info.private")}</>} onClose={onClose}>
      <form onSubmit={save} className="mt-4 space-y-4">
        <div>
          <label htmlFor="tc-name" className={label}>
            {t("tc.f.name")}
          </label>
          <input id="tc-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="tc-note" className={label}>
            {t("tc.f.note")}
          </label>
          <textarea id="tc-note" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className={input} />
        </div>
        <SheetActions busy={busy} onCancel={onClose} onDelete={candidate ? remove : undefined} error={error} />
      </form>
    </Sheet>
  );
}
