"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ApiError, updateTaarufQuestion, type SelfStatus, type Taaruf, type TaarufQuestion } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { input, label } from "../../ui";
import {
  Choice,
  EmptyState,
  Progress,
  SELF_STATUSES,
  Sheet,
  SheetActions,
  categoriesOf,
  groupByCategory,
  groupCard,
  selfTone,
  type Update,
} from "./shared";

type Filter = SelfStatus | "NONE" | "ALL";

export default function SelfPrepTab({ data, update }: { data: Taaruf; update: Update }) {
  const { t } = useLang();
  const [category, setCategory] = useState("ALL");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [editing, setEditing] = useState<TaarufQuestion | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const questions = data.questions;
  const categories = useMemo(() => categoriesOf(questions), [questions]);
  const answered = questions.filter((q) => q.selfAnswer.trim()).length;
  const pct = questions.length ? Math.round((answered / questions.length) * 100) : 0;

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { ALL: questions.length, READY: 0, WORK: 0, UNSURE: 0, NONE: 0 };
    for (const q of questions) c[q.selfStatus ?? "NONE"] += 1;
    return c;
  }, [questions]);

  const groups = useMemo(
    () =>
      groupByCategory(
        questions.filter(
          (q) => (category === "ALL" || q.category === category) && (filter === "ALL" || (q.selfStatus ?? "NONE") === filter)
        )
      ),
    [questions, category, filter]
  );

  function saved(q: TaarufQuestion) {
    update((d) => ({ ...d, questions: d.questions.map((x) => (x.id === q.id ? q : x)) }));
  }

  async function setStatus(q: TaarufQuestion, selfStatus: SelfStatus | null) {
    setBusyId(q.id);
    setMessage(null);
    try {
      const res = await updateTaarufQuestion(q.id, { selfStatus });
      saved(res.question);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusyId(null);
    }
  }

  const statusOptions = SELF_STATUSES.map((s) => ({ value: s, label: t(`selfStatus.${s}`), tone: selfTone[s] }));

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-paper-edge bg-paper-light p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-ink-strong">{t("ts.title")}</h2>
          <span className="text-sm text-ink">
            {t("ts.answered", { n: answered, total: questions.length })} · {pct}%
          </span>
        </div>
        <Progress className="mt-3" value={pct} label={t("ts.answered", { n: answered, total: questions.length })} />
        <p className="mt-3 max-w-2xl text-xs text-ink-muted">{t("ts.help")}</p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("ts.f.status")}>
          {(["ALL", ...SELF_STATUSES, "NONE"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                filter === f ? "border-lavender bg-lavender text-white dark:text-paper" : "border-paper-edge bg-paper text-ink hover:border-lavender"
              }`}
            >
              {f !== "ALL" && f !== "NONE" && <span className={`h-2 w-2 rounded-full ${selfTone[f].dot}`} aria-hidden />}
              {f === "ALL" ? t("common.all") : t(`selfStatus.${f}`)} · {counts[f]}
            </button>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("tq.category")} className={`${input} sm:w-auto`}>
          <option value="ALL">{t("tq.allCategories")}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {message && (
          <p className="text-sm text-bad" role="alert">
            {message}
          </p>
        )}
      </div>

      {questions.length === 0 ? (
        <EmptyState>{t("tq.empty")}</EmptyState>
      ) : groups.length === 0 ? (
        <EmptyState>{t("tq.noMatch")}</EmptyState>
      ) : (
        groups.map((g) => (
          <section key={g.category} className={groupCard}>
            <h2 className="flex items-baseline justify-between gap-3 border-b border-paper-edge px-4 py-3 sm:px-5">
              <span className="font-semibold text-ink-strong">{g.category}</span>
              <span className="shrink-0 text-xs text-ink-muted">
                {g.items.filter((q) => q.selfAnswer.trim()).length} / {g.items.length}
              </span>
            </h2>
            <ul className="divide-y divide-paper-edge">
              {g.items.map((q) => (
                <li key={q.id} className="flex items-start gap-3 px-4 py-4 sm:px-5">
                  <span className="mt-0.5 w-6 shrink-0 text-right font-mono text-xs text-ink-muted">{q.sortOrder}</span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium leading-6 text-ink-strong">{q.text}</p>
                    <Choice
                      className="mt-2.5"
                      label={t("ts.f.status")}
                      options={statusOptions}
                      value={q.selfStatus}
                      onChange={(s) => setStatus(q, s)}
                      clearable
                      disabled={busyId === q.id}
                    />
                    {(q.selfAnswer || q.selfPlan) && (
                      <div className="mt-2 space-y-1 rounded-2xl bg-paper px-3 py-2 text-sm">
                        {q.selfAnswer && <p className="line-clamp-4 whitespace-pre-line break-words text-ink">{q.selfAnswer}</p>}
                        {q.selfPlan && (
                          <p className="line-clamp-3 whitespace-pre-line break-words text-xs text-ink-muted">
                            <span className="font-semibold">{t("ts.plan")}:</span> {q.selfPlan}
                          </p>
                        )}
                      </div>
                    )}
                    <button type="button" onClick={() => setEditing(q)} className="mt-1.5 py-1.5 text-xs font-medium text-lavender hover:underline">
                      {q.selfAnswer || q.selfPlan ? t("ts.edit") : t("ts.write")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {editing && (
        <SelfEditor
          question={editing}
          onClose={() => setEditing(null)}
          onSaved={(q) => {
            saved(q);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function SelfEditor({
  question,
  onClose,
  onSaved,
}: {
  question: TaarufQuestion;
  onClose: () => void;
  onSaved: (q: TaarufQuestion) => void;
}) {
  const { t } = useLang();
  const [selfStatus, setSelfStatus] = useState<SelfStatus | null>(question.selfStatus);
  const [selfAnswer, setSelfAnswer] = useState(question.selfAnswer);
  const [selfPlan, setSelfPlan] = useState(question.selfPlan);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await updateTaarufQuestion(question.id, { selfStatus, selfAnswer, selfPlan });
      onSaved(res.question);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={t("ts.title")}
      subtitle={<p className="mt-2 rounded-2xl bg-paper px-3 py-2 text-sm leading-6 text-ink">{question.text}</p>}
      onClose={onClose}
    >
      <form onSubmit={save} className="mt-4 space-y-4">
        <div>
          <span className={label}>{t("ts.f.status")}</span>
          <Choice
            label={t("ts.f.status")}
            options={SELF_STATUSES.map((s) => ({ value: s, label: t(`selfStatus.${s}`), tone: selfTone[s] }))}
            value={selfStatus}
            onChange={setSelfStatus}
            clearable
          />
        </div>
        <div>
          <label htmlFor="ts-answer" className={label}>
            {t("ts.f.answer")}
          </label>
          <textarea
            id="ts-answer"
            data-autofocus
            rows={5}
            maxLength={5000}
            value={selfAnswer}
            onChange={(e) => setSelfAnswer(e.target.value)}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="ts-plan" className={label}>
            {t("ts.f.plan")}
          </label>
          <textarea id="ts-plan" rows={3} maxLength={5000} value={selfPlan} onChange={(e) => setSelfPlan(e.target.value)} className={input} />
        </div>
        <SheetActions busy={busy} onCancel={onClose} error={error} />
      </form>
    </Sheet>
  );
}
