"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiError, updateTask, updateWedding, type Category } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { CATEGORIES, formatRM, taskTitle } from "@/lib/wedding";
import { useReadyWedding } from "../WeddingContext";
import { card, input, primaryButton, secondaryButton } from "../ui";

export default function BudgetPage() {
  const { t, lang } = useLang();
  const { wedding, update, setWedding } = useReadyWedding();
  const [editingTotal, setEditingTotal] = useState(false);
  const [total, setTotal] = useState(String(wedding.budget));
  const [message, setMessage] = useState<string | null>(null);

  const stats = useMemo(() => {
    const costed = wedding.tasks.filter((x) => x.cost !== null && x.cost > 0);
    const planned = costed.reduce((s, x) => s + (x.cost ?? 0), 0);
    const paid = wedding.tasks.reduce((s, x) => s + x.paid, 0);
    const byCategory = CATEGORIES.map((c) => {
      const items = costed.filter((x) => x.category === c);
      return {
        category: c as Category,
        planned: items.reduce((s, x) => s + (x.cost ?? 0), 0),
        paid: items.reduce((s, x) => s + Math.min(x.paid, x.cost ?? x.paid), 0),
      };
    })
      .filter((c) => c.planned > 0)
      .sort((a, b) => b.planned - a.planned);
    const outstanding = costed
      .filter((x) => (x.cost ?? 0) > x.paid)
      .sort((a, b) => (b.cost ?? 0) - b.paid - ((a.cost ?? 0) - a.paid));
    return { planned, paid, byCategory, outstanding };
  }, [wedding.tasks]);

  const left = wedding.budget - stats.planned;
  const maxCategory = Math.max(...stats.byCategory.map((c) => c.planned), 1);

  async function saveTotal(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await updateWedding({ budget: Number(total) || 0 });
      setWedding(res.wedding);
      setEditingTotal(false);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  async function markPaid(id: string, cost: number) {
    try {
      const res = await updateTask(id, { paid: cost });
      update((w) => ({ ...w, tasks: w.tasks.map((x) => (x.id === id ? res.task : x)) }));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("common.error"));
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-ink-strong">{t("nav.budget")}</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={card}>
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{t("budget.total")}</p>
          {editingTotal ? (
            <form onSubmit={saveTotal} className="mt-2 flex gap-2">
              <input
                type="number"
                min="0"
                step="100"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                aria-label={t("budget.total")}
                className={input}
                autoFocus
              />
              <button type="submit" className={secondaryButton}>
                {t("common.save")}
              </button>
            </form>
          ) : (
            <>
              <p className="mt-2 text-2xl font-semibold text-ink-strong">{formatRM(wedding.budget)}</p>
              <button type="button" onClick={() => setEditingTotal(true)} className="mt-1 py-1 text-xs text-lavender hover:underline">
                {t("budget.editTotal")}
              </button>
            </>
          )}
        </div>
        <Stat title={t("budget.planned")} value={formatRM(stats.planned)} note={wedding.budget > 0 ? t("budget.share", { pct: Math.round((stats.planned / wedding.budget) * 100) }) : undefined} />
        <Stat title={t("budget.paid")} value={formatRM(stats.paid)} note={`${t("budget.toPay")}: ${formatRM(Math.max(stats.planned - stats.paid, 0))}`} />
        <Stat
          title={t("budget.left")}
          value={formatRM(left)}
          valueClass={left < 0 ? "text-bad" : "text-good"}
          note={left < 0 ? t("budget.over", { amt: formatRM(-left) }) : undefined}
        />
      </div>
      {message && <p className="text-sm text-bad" role="alert">{message}</p>}

      {stats.byCategory.length === 0 ? (
        <p className={`${card} text-center text-sm text-ink-muted`}>
          {t("budget.noCosts")}{" "}
          <Link href="/planner/checklist" className="text-lavender hover:underline">
            {t("nav.checklist")} →
          </Link>
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className={card}>
            <h2 className="font-semibold text-ink-strong">{t("budget.byCategory")}</h2>
            <p className="mb-4 text-xs text-ink-muted">{t("budget.plannedVsPaid")}</p>
            <div className="mb-4 flex gap-4 text-xs text-ink">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-lavender" /> {t("budget.paid")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-lavender/30" /> {t("budget.toPay")}
              </span>
            </div>
            <ul className="space-y-3">
              {stats.byCategory.map((c) => (
                <li key={c.category}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="text-ink-strong">{t(`category.${c.category}`)}</span>
                    <span className="tabular-nums text-ink">{formatRM(c.planned)}</span>
                  </div>
                  <div
                    className="flex h-3 overflow-hidden rounded-r"
                    style={{ width: `${(c.planned / maxCategory) * 100}%` }}
                    title={`${t("budget.paid")} ${formatRM(c.paid)} · ${t("budget.toPay")} ${formatRM(c.planned - c.paid)}`}
                  >
                    <span className="h-full bg-lavender" style={{ width: `${(c.paid / c.planned) * 100}%` }} />
                    <span className="h-full flex-1 bg-lavender/30" />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className={card}>
            <h2 className="mb-4 font-semibold text-ink-strong">{t("budget.outstanding")}</h2>
            {stats.outstanding.length === 0 ? (
              <p className="text-sm text-good">✓ {t("overview.noUpcoming")}</p>
            ) : (
              <ul className="divide-y divide-paper-edge">
                {stats.outstanding.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-ink-strong">{taskTitle(x, lang)}</span>
                      <span className="text-xs text-ink-muted">
                        {t("budget.balance", { amt: formatRM((x.cost ?? 0) - x.paid) })} · {formatRM(x.paid)}/{formatRM(x.cost ?? 0)}
                      </span>
                    </span>
                    <button type="button" onClick={() => markPaid(x.id, x.cost ?? 0)} className={`${primaryButton} shrink-0 px-3 py-1.5 text-xs`}>
                      {t("budget.markPaid")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Stat({ title, value, note, valueClass = "text-ink-strong" }: { title: string; value: string; note?: string; valueClass?: string }) {
  return (
    <div className={card}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{title}</p>
      <p className={`mt-2 text-2xl font-semibold ${valueClass}`}>{value}</p>
      {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
    </div>
  );
}
