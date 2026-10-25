"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, deleteWedding, updateWedding } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { cardUrl, daysUntil, dueDateOf, formatDate, formatRM, isOverdue, taskTitle, toDateInput } from "@/lib/wedding";
import { useReadyWedding } from "./WeddingContext";
import { card, chip, dangerButton, input, label, primaryButton } from "./ui";

export default function OverviewPage() {
  const { t, lang } = useLang();
  const { wedding } = useReadyWedding();

  const stats = useMemo(() => {
    const total = wedding.tasks.length;
    const done = wedding.tasks.filter((x) => x.done).length;
    const overdue = wedding.tasks.filter((x) => isOverdue(x, wedding.weddingDate)).length;
    const upcoming = wedding.tasks
      .filter((x) => !x.done)
      .map((x) => ({ task: x, due: dueDateOf(x, wedding.weddingDate) }))
      .sort((a, b) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity))
      .slice(0, 5);
    const planned = wedding.tasks.reduce((s, x) => s + (x.cost ?? 0), 0);
    const paid = wedding.tasks.reduce((s, x) => s + x.paid, 0);
    const attendingPax = wedding.guests.filter((g) => g.rsvpStatus === "ATTENDING").reduce((s, g) => s + (g.rsvpPax ?? g.pax), 0);
    const pending = wedding.guests.filter((g) => g.rsvpStatus === "PENDING").length;
    return { total, done, overdue, upcoming, planned, paid, attendingPax, pending };
  }, [wedding]);

  const days = wedding.weddingDate ? daysUntil(wedding.weddingDate) : null;
  const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Hero countdown */}
      <section className={`${card} relative overflow-hidden text-center`}>
        <div aria-hidden className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-purple-300/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-10 -right-10 h-40 w-40 rounded-full bg-fuchsia-200/30 blur-3xl" />
        <p className="relative font-script text-5xl leading-tight text-ink-strong">
          {wedding.brideName} <span className="font-serif text-3xl italic text-gold">&amp;</span> {wedding.groomName}
        </p>
        {days === null ? (
          <p className="relative mt-3 text-sm text-ink-muted">{t("overview.noDate")}</p>
        ) : (
          <>
            <p className="relative mt-3 font-serif text-3xl text-lavender">
              {days > 0 ? t("overview.daysToGo", { n: days }) : days === 0 ? t("overview.today") : t("overview.daysAgo", { n: -days })}
            </p>
            <p className="relative mt-1 text-sm text-ink-muted">{formatDate(wedding.weddingDate, lang, { weekday: "long" })}</p>
          </>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Progress + upcoming */}
        <section className={`${card} lg:col-span-2`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-ink-strong">{t("overview.progress")}</h2>
            <Link href="/planner/checklist" className="-my-1 py-1.5 text-sm text-lavender hover:underline">
              {t("overview.seeAll")} →
            </Link>
          </div>
          <div
            className="mt-3 h-3 overflow-hidden rounded-full bg-paper-edge"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t("overview.progress")}
          >
            <div className="h-full rounded-full bg-lavender transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-ink">
            {t("overview.tasksDone", { done: stats.done, total: stats.total })} · {pct}%
            {stats.overdue > 0 && <span className={`${chip} ml-2 bg-bad/10 text-bad`}>{t("overview.overdue", { n: stats.overdue })}</span>}
          </p>

          <h3 className="mt-6 text-sm font-semibold text-ink-strong">{t("overview.upcoming")}</h3>
          {stats.upcoming.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">{t("overview.noUpcoming")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-paper-edge">
              {stats.upcoming.map(({ task, due }) => {
                const late = isOverdue(task, wedding.weddingDate);
                return (
                  <li key={task.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="text-ink-strong">{taskTitle(task, lang)}</span>
                    <span className={`shrink-0 text-xs ${late ? "font-semibold text-bad" : "text-ink-muted"}`}>
                      {due ? formatDate(due, lang, { month: "short" }) : "—"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          {/* Budget */}
          <Link href="/planner/budget" className={`${card} block transition hover:border-lavender`}>
            <h2 className="font-semibold text-ink-strong">{t("nav.budget")}</h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Row label={t("budget.total")} value={formatRM(wedding.budget)} />
              <Row label={t("budget.planned")} value={formatRM(stats.planned)} />
              <Row label={t("budget.paid")} value={formatRM(stats.paid)} />
              <Row
                label={t("budget.left")}
                value={formatRM(wedding.budget - stats.planned)}
                className={wedding.budget - stats.planned < 0 ? "text-bad" : "text-good"}
              />
            </dl>
          </Link>

          {/* Guests */}
          <Link href="/planner/guests" className={`${card} block transition hover:border-lavender`}>
            <h2 className="font-semibold text-ink-strong">{t("nav.guests")}</h2>
            <p className="mt-2 font-serif text-3xl text-lavender">{stats.attendingPax}</p>
            <p className="text-sm text-ink">{t("overview.guestsAttending", { n: stats.attendingPax })}</p>
            {stats.pending > 0 && <p className="mt-1 text-xs text-ink-muted">{t("overview.guestsPending", { n: stats.pending })}</p>}
          </Link>

          {/* E-kad */}
          <section className={card}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-ink-strong">{t("nav.ekad")}</h2>
              {wedding.card && (
                <span className={`${chip} ${wedding.card.status === "PUBLISHED" ? "bg-good/10 text-good" : "bg-warn/10 text-warn"}`}>
                  {wedding.card.status === "PUBLISHED" ? t("overview.ekadLive") : t("overview.ekadDraft")}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-ink-muted">{t("overview.wishes", { n: wedding.wishes.filter((w) => !w.hidden).length })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/planner/ekad" className="py-1.5 text-sm font-medium text-lavender hover:underline">
                {t("overview.editEkad")} →
              </Link>
              {wedding.card?.status === "PUBLISHED" && (
                <a href={cardUrl(wedding.card.slug)} target="_blank" rel="noopener noreferrer" className="py-1.5 text-sm text-ink hover:underline">
                  {t("overview.openEkad")} ↗
                </a>
              )}
            </div>
          </section>
        </div>
      </div>

      <Settings />
    </div>
  );
}

function Row({ label: l, value, className = "text-ink-strong" }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-muted">{l}</dt>
      <dd className={`font-medium tabular-nums ${className}`}>{value}</dd>
    </div>
  );
}

function Settings() {
  const { t } = useLang();
  const router = useRouter();
  const { wedding, setWedding } = useReadyWedding();
  const [brideName, setBride] = useState(wedding.brideName);
  const [groomName, setGroom] = useState(wedding.groomName);
  const [weddingDate, setDate] = useState(toDateInput(wedding.weddingDate));
  const [budget, setBudget] = useState(String(wedding.budget));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await updateWedding({ brideName, groomName, weddingDate: weddingDate || null, budget: Number(budget) || 0 });
      setWedding(res.wedding);
      setMessage({ ok: true, text: t("common.saved") });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : t("common.error") });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(t("overview.deleteConfirm"))) return;
    try {
      await deleteWedding();
      setWedding(null);
      router.push("/planner");
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : t("common.error") });
    }
  }

  return (
    <section className={card}>
      <h2 className="font-semibold text-ink-strong">{t("overview.settings")}</h2>
      <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="set-bride" className={label}>{t("onboard.bride")}</label>
          <input id="set-bride" required maxLength={60} value={brideName} onChange={(e) => setBride(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="set-groom" className={label}>{t("onboard.groom")}</label>
          <input id="set-groom" required maxLength={60} value={groomName} onChange={(e) => setGroom(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="set-date" className={label}>{t("onboard.date")}</label>
          <input id="set-date" type="date" value={weddingDate} onChange={(e) => setDate(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="set-budget" className={label}>{t("onboard.budget")}</label>
          <input id="set-budget" type="number" min="0" step="100" value={budget} onChange={(e) => setBudget(e.target.value)} className={input} />
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? t("common.saving") : t("common.save")}
          </button>
          {message && (
            <span className={`text-sm ${message.ok ? "text-good" : "text-bad"}`} role="status">
              {message.text}
            </span>
          )}
        </div>
      </form>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-paper-edge pt-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("overview.danger")}</span>
        <button type="button" onClick={remove} className={dangerButton}>
          {t("overview.deletePlan")}
        </button>
      </div>
    </section>
  );
}
