"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import type {
  AnswerStatus,
  SelfStatus,
  Taaruf,
  TaarufAnswer,
  TaarufPriority,
  TaarufQuestion,
  TaarufTiming,
} from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { dangerButton, primaryButton, secondaryButton } from "../../ui";

export type Update = (fn: (data: Taaruf) => Taaruf) => void;

export const PRIORITIES: TaarufPriority[] = ["WAJIB", "PENTING", "BONUS"];
export const TIMINGS: TaarufTiming[] = ["AWAL", "PERTENGAHAN", "SEBELUM_RISIK"];
export const ANSWER_STATUSES: AnswerStatus[] = ["ASKED", "MATCH", "DISCUSS", "RED_FLAG"];
export const SELF_STATUSES: SelfStatus[] = ["READY", "WORK", "UNSURE"];

type Tone = { dot: string; active: string; chip: string };

const tones = {
  lavender: { dot: "bg-lavender", active: "border-lavender bg-lavender/10 text-lavender", chip: "bg-lavender/10 text-lavender" },
  good: { dot: "bg-good", active: "border-good bg-good/10 text-good", chip: "bg-good/10 text-good" },
  warn: { dot: "bg-warn", active: "border-warn bg-warn/10 text-warn", chip: "bg-warn/10 text-warn" },
  bad: { dot: "bg-bad", active: "border-bad bg-bad/10 text-bad", chip: "bg-bad/10 text-bad" },
  muted: { dot: "bg-ink-muted", active: "border-ink-muted bg-paper-edge text-ink-strong", chip: "bg-paper-edge text-ink" },
} satisfies Record<string, Tone>;

export const answerTone: Record<AnswerStatus, Tone> = {
  ASKED: tones.lavender,
  MATCH: tones.good,
  DISCUSS: tones.warn,
  RED_FLAG: tones.bad,
};

export const selfTone: Record<SelfStatus, Tone> = {
  READY: tones.good,
  WORK: tones.warn,
  UNSURE: tones.muted,
};

export const verdictTone = { YES: tones.good, NO: tones.bad };

export const priorityChip: Record<TaarufPriority, string> = {
  WAJIB: "bg-plum/10 text-plum",
  PENTING: "bg-gold/10 text-gold",
  BONUS: "bg-paper-edge text-ink",
};

export const groupCard = "overflow-hidden rounded-3xl border border-paper-edge bg-paper-light shadow-sm";

export const answerKey = (questionId: string, candidateId: string) => `${questionId}:${candidateId}`;

export function answerMap(answers: TaarufAnswer[]) {
  return new Map(answers.map((a) => [answerKey(a.questionId, a.candidateId), a]));
}

// Questions grouped by category, in the order the categories first appear.
export function groupByCategory(questions: TaarufQuestion[]) {
  const groups = new Map<string, TaarufQuestion[]>();
  for (const q of questions) groups.set(q.category, [...(groups.get(q.category) ?? []), q]);
  return [...groups.entries()].map(([category, items]) => ({ category, items }));
}

export function categoriesOf(questions: TaarufQuestion[]) {
  return [...new Set(questions.map((q) => q.category))];
}

// The workbook's summary row for one candidate: questions not marked "not
// recommended" count towards progress.
export function candidateStats(questions: TaarufQuestion[], answers: Map<string, TaarufAnswer>, candidateId: string) {
  const counted = questions.filter((q) => !q.notRecommended);
  const wajib = counted.filter((q) => q.priority === "WAJIB");
  const asked = (q: TaarufQuestion) => answers.has(answerKey(q.id, candidateId));
  const byStatus = { ASKED: 0, MATCH: 0, DISCUSS: 0, RED_FLAG: 0 } as Record<AnswerStatus, number>;
  for (const q of questions) {
    const a = answers.get(answerKey(q.id, candidateId));
    if (a) byStatus[a.status] += 1;
  }
  const askedCount = counted.filter(asked).length;
  return {
    asked: askedCount,
    total: counted.length,
    pct: counted.length ? Math.round((askedCount / counted.length) * 100) : 0,
    wajibAsked: wajib.filter(asked).length,
    wajibTotal: wajib.length,
    byStatus,
  };
}

export function Progress({ value, label, className = "" }: { value: number; label: string; className?: string }) {
  return (
    <div
      className={`h-2 overflow-hidden rounded-full bg-paper-edge ${className}`}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className="h-full rounded-full bg-lavender transition-all" style={{ width: `${value}%` }} />
    </div>
  );
}

// A row of pill buttons for picking one value; tapping the active one clears it
// when `clearable`.
export function Choice<V extends string>({
  options,
  value,
  onChange,
  label,
  clearable = false,
  disabled = false,
  className = "",
}: {
  options: { value: V; label: string; tone: Tone }[];
  value: V | null;
  onChange: (value: V | null) => void;
  label: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useLang();
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-1.5 ${className}`}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            title={on && clearable ? t("tq.tapAgain") : undefined}
            onClick={() => onChange(on && clearable ? null : o.value)}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition disabled:opacity-60 ${
              on ? o.tone.active : "border-paper-edge bg-paper text-ink-muted hover:border-lavender hover:text-ink-strong"
            }`}
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${on ? o.tone.dot : "bg-paper-edge"}`} aria-hidden />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Bottom sheet on phones, centred dialog on larger screens (same look as the
// Maklumat editor).
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    (dialog?.querySelector<HTMLElement>("[data-autofocus]") ?? dialog?.querySelector<HTMLElement>("input, textarea, select"))?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-paper-edge bg-paper-light p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
      >
        <h2 id={id} className="font-serif text-2xl text-ink-strong">
          {title}
        </h2>
        {subtitle && <div className="mt-1 text-xs text-ink-muted">{subtitle}</div>}
        {children}
      </div>
    </div>
  );
}

export function SheetActions({
  busy,
  onCancel,
  onDelete,
  deleteLabel,
  error,
}: {
  busy: boolean;
  onCancel: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  error?: string | null;
}) {
  const { t } = useLang();
  return (
    <>
      {error && (
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {onDelete ? (
          <button type="button" onClick={onDelete} disabled={busy} className={dangerButton}>
            {deleteLabel ?? t("common.delete")}
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className={secondaryButton}>
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? t("common.saving") : t("common.save")}
          </button>
        </div>
      </div>
    </>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-3xl border border-dashed border-paper-edge p-6 text-center text-sm text-ink-muted">{children}</p>;
}
