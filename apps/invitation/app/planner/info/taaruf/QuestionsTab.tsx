"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ApiError,
  createTaarufQuestion,
  deleteTaarufQuestion,
  saveTaarufAnswer,
  updateTaarufQuestion,
  type AnswerStatus,
  type Taaruf,
  type TaarufAnswer,
  type TaarufCandidate,
  type TaarufPriority,
  type TaarufQuestion,
  type TaarufTiming,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { formatDate, toDateInput } from "@/lib/wedding";
import { chip, input, label, primaryButton } from "../../ui";
import {
  ANSWER_STATUSES,
  Choice,
  EmptyState,
  PRIORITIES,
  Progress,
  Sheet,
  SheetActions,
  TIMINGS,
  answerKey,
  answerMap,
  answerTone,
  candidateStats,
  categoriesOf,
  groupByCategory,
  groupCard,
  priorityChip,
  type Update,
} from "./shared";

type Props = {
  data: Taaruf;
  update: Update;
  candidateId: string | null;
  setCandidateId: (id: string | null) => void;
};

export default function QuestionsTab({ data, update, candidateId, setCandidateId }: Props) {
  const { t } = useLang();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [priority, setPriority] = useState<TaarufPriority | "ALL">("ALL");
  const [timing, setTiming] = useState<TaarufTiming | "ALL">("ALL");
  const [hideNotRec, setHideNotRec] = useState(false);
  const [unaskedOnly, setUnaskedOnly] = useState(false);
  const [editing, setEditing] = useState<{ question: TaarufQuestion | null } | null>(null);
  const [answering, setAnswering] = useState<TaarufQuestion | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const candidate = data.candidates.find((c) => c.id === candidateId) ?? null;
  const answers = useMemo(() => answerMap(data.answers), [data.answers]);
  const categories = useMemo(() => categoriesOf(data.questions), [data.questions]);
  const stats = candidate ? candidateStats(data.questions, answers, candidate.id) : null;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.questions.filter(
      (x) =>
        (category === "ALL" || x.category === category) &&
        (priority === "ALL" || x.priority === priority) &&
        (timing === "ALL" || x.timing === timing) &&
        (!hideNotRec || !x.notRecommended) &&
        (!unaskedOnly || !candidate || !answers.has(answerKey(x.id, candidate.id))) &&
        (!q || x.text.toLowerCase().includes(q))
    );
  }, [data.questions, query, category, priority, timing, hideNotRec, unaskedOnly, candidate, answers]);

  const groups = useMemo(() => groupByCategory(visible), [visible]);

  function applyAnswer(questionId: string, cid: string, answer: TaarufAnswer | null) {
    update((d) => ({
      ...d,
      answers: [
        ...d.answers.filter((a) => !(a.questionId === questionId && a.candidateId === cid)),
        ...(answer ? [answer] : []),
      ],
    }));
  }

  async function setStatus(question: TaarufQuestion, status: AnswerStatus | null) {
    if (!candidate) return;
    const existing = answers.get(answerKey(question.id, candidate.id));
    if (status === null && (existing?.answer || existing?.note) && !window.confirm(t("tq.confirmClear"))) return;
    setBusyId(question.id);
    setMessage(null);
    try {
      const res = await saveTaarufAnswer({ questionId: question.id, candidateId: candidate.id, status });
      applyAnswer(question.id, candidate.id, res.answer);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Who the questions are being asked to */}
      <section className="rounded-3xl border border-paper-edge bg-paper-light p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("tq.askTo")}</span>
          {[{ id: null, name: t("tq.overview") } as { id: string | null; name: string }, ...data.candidates].map((c) => {
            const active = (candidate?.id ?? null) === c.id;
            return (
              <button
                key={c.id ?? "all"}
                type="button"
                onClick={() => setCandidateId(c.id)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                  active ? "border-lavender bg-lavender text-white dark:text-paper" : "border-paper-edge bg-paper text-ink hover:border-lavender"
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
        {data.candidates.length === 0 && <p className="mt-2 text-sm text-ink-muted">{t("tq.noCandidates")}</p>}
        {candidate && stats && (
          <div className="mt-4">
            <Progress value={stats.pct} label={t("tq.asked", { asked: stats.asked, total: stats.total })} />
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-ink">
              <span>
                {t("tq.asked", { asked: stats.asked, total: stats.total })} · {stats.pct}%
              </span>
              <span className="text-ink-muted">{t("tq.wajib", { done: stats.wajibAsked, total: stats.wajibTotal })}</span>
              <span className="flex flex-wrap gap-1.5">
                {(["MATCH", "DISCUSS", "RED_FLAG"] as const).map((s) => (
                  <span key={s} className={`${chip} gap-1 ${answerTone[s].chip}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${answerTone[s].dot}`} aria-hidden />
                    {t(`answerStatus.${s}`)} {stats.byStatus[s]}
                  </span>
                ))}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("tq.search")}
            aria-label={t("tq.search")}
            className={`${input} sm:max-w-xs`}
          />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("tq.category")} className={`${input} sm:w-auto`}>
              <option value="ALL">{t("tq.allCategories")}</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={timing}
              onChange={(e) => setTiming(e.target.value as TaarufTiming | "ALL")}
              aria-label={t("tq.timing")}
              className={`${input} sm:w-auto`}
            >
              <option value="ALL">{t("tq.allTimings")}</option>
              {TIMINGS.map((x) => (
                <option key={x} value={x}>
                  {t(`taarufTiming.${x}`)}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={() => setEditing({ question: null })} className={`${primaryButton} sm:ml-auto`}>
            + {t("tq.add")}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("tq.priority")}>
            {(["ALL", ...PRIORITIES] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                aria-pressed={priority === p}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  priority === p ? "border-lavender bg-lavender text-white dark:text-paper" : "border-paper-edge bg-paper-light text-ink hover:border-lavender"
                }`}
              >
                {p === "ALL" ? t("common.all") : t(`taarufPriority.${p}`)}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 py-1 text-xs text-ink">
            <input type="checkbox" checked={hideNotRec} onChange={(e) => setHideNotRec(e.target.checked)} className="h-4 w-4 accent-lavender" />
            {t("tq.hideNotRec")}
          </label>
          {candidate && (
            <label className="flex cursor-pointer items-center gap-2 py-1 text-xs text-ink">
              <input type="checkbox" checked={unaskedOnly} onChange={(e) => setUnaskedOnly(e.target.checked)} className="h-4 w-4 accent-lavender" />
              {t("tq.unaskedOnly")}
            </label>
          )}
        </div>
        <p className="text-xs text-ink-muted">{t("tq.shown", { shown: visible.length, total: data.questions.length })}</p>
        {message && (
          <p className="text-sm text-bad" role="alert">
            {message}
          </p>
        )}
      </div>

      {data.questions.length === 0 ? (
        <EmptyState>{t("tq.empty")}</EmptyState>
      ) : groups.length === 0 ? (
        <EmptyState>{t("tq.noMatch")}</EmptyState>
      ) : (
        groups.map((g) => (
          <section key={g.category} className={groupCard}>
            <h2 className="flex items-baseline justify-between gap-3 border-b border-paper-edge px-4 py-3 sm:px-5">
              <span className="font-semibold text-ink-strong">{g.category}</span>
              <span className="shrink-0 text-xs text-ink-muted">
                {candidate
                  ? `${g.items.filter((q) => answers.has(answerKey(q.id, candidate.id))).length} / ${g.items.length}`
                  : g.items.length}
              </span>
            </h2>
            <ul className="divide-y divide-paper-edge">
              {g.items.map((q) => (
                <QuestionRow
                  key={q.id}
                  question={q}
                  candidate={candidate}
                  candidates={data.candidates}
                  answers={answers}
                  busy={busyId === q.id}
                  onStatus={(s) => setStatus(q, s)}
                  onAnswer={() => setAnswering(q)}
                  onEdit={() => setEditing({ question: q })}
                  onPickCandidate={setCandidateId}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      {editing && (
        <QuestionEditor
          question={editing.question}
          categories={categories}
          defaultCategory={category === "ALL" ? categories[0] ?? "" : category}
          onClose={() => setEditing(null)}
          onSaved={(q, removed) => {
            update((d) => ({
              ...d,
              questions: removed
                ? d.questions.filter((x) => x.id !== q.id)
                : d.questions.some((x) => x.id === q.id)
                  ? d.questions.map((x) => (x.id === q.id ? q : x))
                  : [...d.questions, q],
              answers: removed ? d.answers.filter((a) => a.questionId !== q.id) : d.answers,
            }));
            setEditing(null);
          }}
        />
      )}

      {answering && candidate && (
        <AnswerEditor
          question={answering}
          candidate={candidate}
          existing={answers.get(answerKey(answering.id, candidate.id)) ?? null}
          onClose={() => setAnswering(null)}
          onSaved={(a) => {
            applyAnswer(answering.id, candidate.id, a);
            setAnswering(null);
          }}
        />
      )}
    </div>
  );
}

function QuestionRow({
  question: q,
  candidate,
  candidates,
  answers,
  busy,
  onStatus,
  onAnswer,
  onEdit,
  onPickCandidate,
}: {
  question: TaarufQuestion;
  candidate: TaarufCandidate | null;
  candidates: TaarufCandidate[];
  answers: Map<string, TaarufAnswer>;
  busy: boolean;
  onStatus: (status: AnswerStatus | null) => void;
  onAnswer: () => void;
  onEdit: () => void;
  onPickCandidate: (id: string) => void;
}) {
  const { t, lang } = useLang();
  const answer = candidate ? answers.get(answerKey(q.id, candidate.id)) : undefined;
  const statusOptions = ANSWER_STATUSES.map((s) => ({ value: s, label: t(`answerStatus.${s}`), tone: answerTone[s] }));

  return (
    <li className="flex items-start gap-3 px-4 py-4 sm:px-5">
      <span className="mt-0.5 w-6 shrink-0 text-right font-mono text-xs text-ink-muted">{q.sortOrder}</span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium leading-6 text-ink-strong">{q.text}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <span className={`${chip} ${priorityChip[q.priority]}`}>{t(`taarufPriority.${q.priority}`)}</span>
          <span className={`${chip} border border-paper-edge text-ink-muted`}>{t(`taarufTiming.${q.timing}`)}</span>
          {q.notRecommended && (
            <span className={`${chip} bg-bad/10 text-bad`} title={t("tq.notRecommendedHint")}>
              {t("tq.notRecommended")}
            </span>
          )}
        </div>

        {candidate ? (
          <>
            <Choice
              className="mt-3"
              label={t("tq.f.status")}
              options={statusOptions}
              value={answer?.status ?? null}
              onChange={onStatus}
              clearable
              disabled={busy}
            />
            {answer && (answer.answer || answer.note) && (
              <div className="mt-2 space-y-1 rounded-2xl bg-paper px-3 py-2 text-sm">
                {answer.answer && <p className="line-clamp-4 whitespace-pre-line break-words text-ink">{answer.answer}</p>}
                {answer.note && <p className="line-clamp-3 whitespace-pre-line break-words text-xs text-ink-muted">↳ {answer.note}</p>}
              </div>
            )}
            <button type="button" onClick={onAnswer} className="mt-1.5 py-1.5 text-xs font-medium text-lavender hover:underline">
              {answer?.answer || answer?.note ? t("tq.editAnswer") : t("tq.record")}
              {answer?.askedAt && <span className="ml-2 font-normal text-ink-muted">{formatDate(answer.askedAt, lang, { month: "short" })}</span>}
            </button>
          </>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {candidates.map((c) => {
              const a = answers.get(answerKey(q.id, c.id));
              if (!a) return null;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onPickCandidate(c.id)}
                  className={`${chip} gap-1 ${answerTone[a.status].chip}`}
                  title={t(`answerStatus.${a.status}`)}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${answerTone[a.status].dot}`} aria-hidden />
                  {c.name}
                  <span className="sr-only">: {t(`answerStatus.${a.status}`)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t("tq.edit")}
        title={t("tq.edit")}
        className="-mr-2 -mt-1 shrink-0 rounded-full px-2 py-1.5 text-xs font-medium text-ink-muted hover:text-lavender"
      >
        {t("common.edit")}
      </button>
    </li>
  );
}

function QuestionEditor({
  question,
  categories,
  defaultCategory,
  onClose,
  onSaved,
}: {
  question: TaarufQuestion | null;
  categories: string[];
  defaultCategory: string;
  onClose: () => void;
  onSaved: (q: TaarufQuestion, removed?: boolean) => void;
}) {
  const { t } = useLang();
  const [text, setText] = useState(question?.text ?? "");
  const [category, setCategory] = useState(question?.category ?? defaultCategory);
  const [priority, setPriority] = useState<TaarufPriority>(question?.priority ?? "PENTING");
  const [timing, setTiming] = useState<TaarufTiming>(question?.timing ?? "PERTENGAHAN");
  const [notRecommended, setNotRecommended] = useState(question?.notRecommended ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = { text, category, priority, timing, notRecommended };
    try {
      const res = question ? await updateTaarufQuestion(question.id, body) : await createTaarufQuestion(body);
      onSaved(res.question);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  async function remove() {
    if (!question || !window.confirm(t("tq.confirmDelete"))) return;
    setBusy(true);
    try {
      await deleteTaarufQuestion(question.id);
      onSaved(question, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <Sheet title={question ? t("tq.edit") : t("tq.new")} subtitle={<>🔒 {t("info.private")}</>} onClose={onClose}>
      <form onSubmit={save} className="mt-4 space-y-4">
        <div>
          <label htmlFor="tq-text" className={label}>
            {t("tq.f.text")}
          </label>
          <textarea id="tq-text" required rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="tq-category" className={label}>
            {t("tq.category")}
          </label>
          <input
            id="tq-category"
            required
            maxLength={60}
            list="tq-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={input}
          />
          <datalist id="tq-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="tq-priority" className={label}>
              {t("tq.priority")}
            </label>
            <select id="tq-priority" value={priority} onChange={(e) => setPriority(e.target.value as TaarufPriority)} className={input}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {t(`taarufPriority.${p}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tq-timing" className={label}>
              {t("tq.timing")}
            </label>
            <select id="tq-timing" value={timing} onChange={(e) => setTiming(e.target.value as TaarufTiming)} className={input}>
              {TIMINGS.map((x) => (
                <option key={x} value={x}>
                  {t(`taarufTiming.${x}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex cursor-pointer items-start gap-2 py-1 text-sm text-ink">
          <input
            type="checkbox"
            checked={notRecommended}
            onChange={(e) => setNotRecommended(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-lavender"
          />
          <span>
            {t("tq.notRecommended")}
            <span className="block text-xs text-ink-muted">{t("tq.notRecommendedHint")}</span>
          </span>
        </label>
        <SheetActions busy={busy} onCancel={onClose} onDelete={question ? remove : undefined} error={error} />
      </form>
    </Sheet>
  );
}

function AnswerEditor({
  question,
  candidate,
  existing,
  onClose,
  onSaved,
}: {
  question: TaarufQuestion;
  candidate: TaarufCandidate;
  existing: TaarufAnswer | null;
  onClose: () => void;
  onSaved: (answer: TaarufAnswer | null) => void;
}) {
  const { t } = useLang();
  const [status, setStatus] = useState<AnswerStatus>(existing?.status ?? "ASKED");
  const [answer, setAnswer] = useState(existing?.answer ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [askedAt, setAskedAt] = useState(toDateInput(existing?.askedAt ?? new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await saveTaarufAnswer({
        questionId: question.id,
        candidateId: candidate.id,
        status,
        answer,
        note,
        askedAt: askedAt || null,
      });
      onSaved(res.answer);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  async function clear() {
    if (!window.confirm(t("tq.confirmClear"))) return;
    setBusy(true);
    try {
      await saveTaarufAnswer({ questionId: question.id, candidateId: candidate.id, status: null });
      onSaved(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={t("tq.answerTitle", { name: candidate.name })}
      subtitle={<p className="mt-2 rounded-2xl bg-paper px-3 py-2 text-sm leading-6 text-ink">{question.text}</p>}
      onClose={onClose}
    >
      <form onSubmit={save} className="mt-4 space-y-4">
        <div>
          <span className={label}>{t("tq.f.status")}</span>
          <Choice
            label={t("tq.f.status")}
            options={ANSWER_STATUSES.map((s) => ({ value: s, label: t(`answerStatus.${s}`), tone: answerTone[s] }))}
            value={status}
            onChange={(v) => v && setStatus(v)}
          />
        </div>
        <div>
          <label htmlFor="ta-answer" className={label}>
            {t("tq.f.answer")}
          </label>
          <textarea
            id="ta-answer"
            data-autofocus
            rows={5}
            maxLength={5000}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="ta-note" className={label}>
            {t("tq.f.note")}
          </label>
          <textarea id="ta-note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className={input} />
        </div>
        <div className="sm:max-w-[12rem]">
          <label htmlFor="ta-date" className={label}>
            {t("tq.f.askedAt")}
          </label>
          <input id="ta-date" type="date" value={askedAt} onChange={(e) => setAskedAt(e.target.value)} className={input} />
        </div>
        <SheetActions busy={busy} onCancel={onClose} onDelete={existing ? clear : undefined} deleteLabel={t("tq.clear")} error={error} />
      </form>
    </Sheet>
  );
}
