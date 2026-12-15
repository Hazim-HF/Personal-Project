"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { type Account, type BudgetWithSpending, type MoneyData, type SavingsGoal, type TaxClaim, type Transaction } from "@/lib/api";
import { isRefund, monthKey } from "@/lib/finance";
import {
  balanceBefore,
  categoryOf,
  detectBills,
  findLoans,
  keyOf,
  ordinal,
  shiftMonth,
  spendableTransactions,
  sum,
  type Bill,
} from "@/lib/insights";
import { cardBill, dayOf, daysBetween, dueText, shortDay, upcoming } from "@/lib/commitments";
import { balancesByPerson, leftOn } from "@/lib/shares";
import { COLORS, formatRM } from "@/app/dashboard/charts";
import { UpcomingRow } from "@/app/commitments/CommitmentForms";
import { type Drilldown } from "@/app/dashboard/TransactionsModal";
import SavingsGoals from "@/app/monthly/SavingsGoals";
import { readSkippedSuggestions, reliefsFor, suggestClaims, totalRelief } from "@/lib/taxRelief";
import { readEaClaims } from "@/lib/taxFiling";

export type PlanTab = "spend" | "save" | "owe";
type Tab = PlanTab;
const TABS: { id: Tab; label: string }[] = [
  { id: "spend", label: "Spend" },
  { id: "save", label: "Save" },
  { id: "owe", label: "Owe" },
];
// Categories shown as rings against your usual month when no budgets are set.
const USUAL_RINGS = 5;
// Days ahead, and rows, on the "Coming up" card.
const AHEAD = 14;
const COMING_SHOWN = 5;

const shortDate = (date: string) => new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "short" });

export default function PlanView({
  accounts,
  transactions,
  budgets,
  budgetEnd = null,
  initialTab = "spend",
  goals,
  onGoalsChange,
  taxClaims = null,
  money = null,
  ownerFirstName,
  onDrill,
}: {
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetWithSpending[];
  // When this month's budgets end, if your month starts on payday.
  budgetEnd?: string | null;
  initialTab?: Tab;
  goals: SavingsGoal[] | null;
  onGoalsChange: (goals: SavingsGoal[]) => void;
  // This year's tax relief claims; null when they couldn't be loaded.
  taxClaims?: TaxClaim[] | null;
  // Planned payments, instalments and shared bills; null when they couldn't be loaded.
  money?: MoneyData | null;
  ownerFirstName: string;
  onDrill: (drill: Drilldown) => void;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const now = new Date();
  const nowKey = monthKey(now);
  const today = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - today;
  const monthLabel = now.toLocaleDateString("en-MY", { month: "long", year: "numeric" });

  const p = useMemo(() => {
    const spendable = spendableTransactions(accounts, transactions, ownerFirstName);
    const bills = detectBills(spendable, nowKey, ownerFirstName);
    const isSub = (b: Bill) => b.category === "Subscriptions";

    // Where each regular payment stands this month.
    const status = (b: Bill) => {
      if (b.paid.length) return "paid" as const;
      if (today > b.usualDay + 3) return "late" as const;
      if (b.usualDay <= today + 7) return "soon" as const;
      return "later" as const;
    };
    const grouped = {
      late: bills.filter((b) => status(b) === "late"),
      soon: bills.filter((b) => status(b) === "soon"),
      later: bills.filter((b) => status(b) === "later"),
      paid: bills.filter((b) => status(b) === "paid"),
    };

    // This month's spending by category against the three months before.
    const month = spendable.filter((tx) => keyOf(tx) === nowKey);
    const spentBy = (txs: Transaction[]) => {
      const out = new Map<string, number>();
      for (const tx of txs) {
        if (tx.type === "EXPENSE") out.set(categoryOf(tx), (out.get(categoryOf(tx)) ?? 0) + Number(tx.amount));
        else if (tx.type === "INCOME" && isRefund(tx)) out.set(categoryOf(tx), (out.get(categoryOf(tx)) ?? 0) - Number(tx.amount));
      }
      return out;
    };
    const firstKey = transactions.reduce((min, tx) => (keyOf(tx) < min ? keyOf(tx) : min), nowKey);
    const prevKeys = [1, 2, 3].map((d) => shiftMonth(nowKey, -d)).filter((k) => k >= firstKey);
    const prevSpent = prevKeys.map((k) => spentBy(spendable.filter((tx) => keyOf(tx) === k)));
    const usualBy = (name: string) =>
      prevSpent.length ? prevSpent.reduce((s, m) => s + (m.get(name) ?? 0), 0) / prevSpent.length : 0;
    const curSpent = spentBy(month);
    const allNames = new Set([...curSpent.keys(), ...prevSpent.flatMap((m) => [...m.keys()])]);
    const usualRings = [...allNames]
      .map((name) => ({
        name,
        spent: Math.max(curSpent.get(name) ?? 0, 0),
        target: usualBy(name),
        txs: month.filter((tx) => tx.type === "EXPENSE" && categoryOf(tx) === name),
      }))
      .filter((r) => r.target >= 1)
      .sort((a, b) => b.target - a.target)
      .slice(0, USUAL_RINGS);
    const usualTotal = [...allNames].reduce((s, n) => s + usualBy(n), 0);
    const spentTotal = [...curSpent.values()].reduce((s, v) => s + v, 0);
    const income = sum(month.filter((tx) => tx.type === "INCOME" && !isRefund(tx)));
    const usualIncome = prevKeys.length
      ? prevKeys.reduce((s, k) => s + sum(spendable.filter((tx) => keyOf(tx) === k && tx.type === "INCOME" && !isRefund(tx))), 0) / prevKeys.length
      : 0;

    // Cards: owed now, and this month's payments.
    const cards = accounts
      .filter((a) => a.type === "CREDIT_CARD" || a.type === "LOAN")
      .map((a) => {
        const payments = transactions
          .filter((tx) => tx.type === "TRANSFER" && tx.transferAccount?.id === a.id)
          .sort((x, y) => y.date.localeCompare(x.date));
        const monthPaid = payments.filter((tx) => keyOf(tx) === nowKey);
        const startOfMonth = balanceBefore(a, transactions.filter((tx) => keyOf(tx) >= nowKey));
        return {
          account: a,
          bill: a.type === "CREDIT_CARD" ? cardBill(a, transactions) : null,
          owed: Math.max(-Number(a.balance), 0),
          owedAtStart: Math.max(-startOfMonth, 0),
          paidThisMonth: sum(monthPaid),
          lastPayment: payments[0] ?? null,
          payments,
        };
      });
    const loans = findLoans(transactions);

    return {
      bills,
      grouped,
      dueMonthly: bills.reduce((s, b) => s + b.usualAmount, 0),
      subscriptions: bills.filter(isSub).reduce((s, b) => s + b.usualAmount, 0),
      paidSoFar: grouped.paid.reduce((s, b) => s + sum(b.paid), 0),
      stillToCome: [...grouped.late, ...grouped.soon, ...grouped.later].reduce((s, b) => s + b.usualAmount, 0),
      usualRings,
      usualTotal,
      spentTotal,
      income,
      usualIncome,
      cards,
      loans,
      owedToYou: loans.reduce((s, l) => s + l.lent - l.repaid, 0),
    };
  }, [accounts, transactions, ownerFirstName, nowKey, today]);

  const cardOwed = p.cards.reduce((s, c) => s + c.owed, 0);
  const overall = budgets.find((b) => !b.category) ?? null;
  const categoryBudgets = budgets.filter((b) => b.category);
  const incomeBase = Math.max(p.income, p.usualIncome);
  const coming = money ? upcoming({ ...money, accounts, transactions }, AHEAD) : [];
  const people = balancesByPerson(money?.shares ?? []);
  const budgetDays = budgetEnd ? Math.max(daysBetween(dayOf(new Date()), dayOf(budgetEnd)) - 1, 0) : daysLeft;
  const friendsNet = people.reduce((s, x) => s + x.net, 0);
  const claiming = (money?.shares ?? []).filter((s) => s.kind === "CLAIM").reduce((s, c) => s + leftOn(c), 0);

  return (
    <div className="mt-8 space-y-6">
      {/* Due every month */}
      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-7">
        <p className="text-sm text-slate-400">Due every month</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{formatRM(p.dueMonthly)}</p>
        <p className="mt-2 text-sm text-slate-400">
          {formatRM(p.subscriptions)} subscriptions · {formatRM(p.dueMonthly - p.subscriptions)} other bills
          {incomeBase > 0 && <> · {Math.round((p.dueMonthly / incomeBase) * 100)}% of your usual income</>}
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-sm">
          <Figure label="Paid this month" value={formatRM(p.paidSoFar)} tone="good" />
          <Figure label="Still to come" value={formatRM(p.stillToCome)} />
          <Figure label={cardOwed > 0 ? "Owed on cards" : "Cards"} value={formatRM(cardOwed)} tone={cardOwed > 0 ? "bad" : undefined} />
        </div>
      </section>

      {/* Spend / Save / Owe */}
      <div role="tablist" aria-label="Plan" className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
              tab === t.id ? "bg-white text-slate-950" : "text-slate-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "spend" && (
        <>
          {/* Budget rings */}
          <Card
            title="Monthly budgets"
            right={
              budgets.length > 0 ? (
                <Over spent={overall ? overall.spent : categoryBudgets.reduce((s, b) => s + b.spent, 0)} limit={overall ? overall.amount : categoryBudgets.reduce((s, b) => s + b.amount, 0)} />
              ) : (
                <Link href="/budgets" className="text-sm font-medium text-cyan-300 hover:underline">
                  Set budgets
                </Link>
              )
            }
            subtitle={
              budgets.length > 0
                ? `${formatRM(overall ? overall.amount : categoryBudgets.reduce((s, b) => s + b.amount, 0))} budget · ${budgetDays} ${budgetDays === 1 ? "day" : "days"} left${budgetDays === daysLeft ? ` in ${monthLabel}` : ", until payday"}`
                : `No budgets yet, so each ring is against your usual month (average of the 3 before) · ${daysLeft} days left`
            }
          >
            <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2">
              {budgets.length > 0 ? (
                <>
                  {overall && <Ring label="All spending" spent={overall.spent} limit={overall.amount} />}
                  {!overall && categoryBudgets.length > 1 && (
                    <Ring
                      label="All budgets"
                      spent={categoryBudgets.reduce((s, b) => s + b.spent, 0)}
                      limit={categoryBudgets.reduce((s, b) => s + b.amount, 0)}
                    />
                  )}
                  {categoryBudgets.map((b) => (
                    <Ring key={b.id} label={b.category!.name} spent={b.spent} limit={b.amount} />
                  ))}
                </>
              ) : (
                <>
                  <Ring label="All spending" spent={p.spentTotal} limit={p.usualTotal} usual />
                  {p.usualRings.map((r) => (
                    <Ring
                      key={r.name}
                      label={r.name}
                      spent={r.spent}
                      limit={r.target}
                      usual
                      onClick={r.txs.length ? () => onDrill({ title: `${r.name} in ${monthLabel}`, transactions: r.txs }) : undefined}
                    />
                  ))}
                </>
              )}
            </div>
          </Card>

          {coming.length > 0 && (
            <Card
              title="Coming up"
              right={
                <Link href="/commitments" className="text-sm font-medium text-cyan-300 hover:underline">
                  See all
                </Link>
              }
              subtitle={`Planned payments, instalments and card bills in the next ${AHEAD} days`}
            >
              <ul className="divide-y divide-white/5">
                {coming.slice(0, COMING_SHOWN).map((u) => (
                  <UpcomingRow key={u.key} item={u} />
                ))}
              </ul>
              {coming.length > COMING_SHOWN && <p className="mt-2 text-xs text-slate-400">and {coming.length - COMING_SHOWN} more</p>}
            </Card>
          )}

          {/* Regular payments */}
          <Card
            title="Subscriptions & bills"
            right={<span className="text-sm tabular-nums text-slate-300">{formatRM(p.dueMonthly)}/mo</span>}
            subtitle="Paid about once a month at a steady amount, found from the last 6 months"
          >
            {p.bills.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">No regular payments found yet.</p>
            ) : (
              <div className="space-y-5">
                <BillGroup title="Not seen yet" tone="warn" bills={p.grouped.late} today={today} onDrill={onDrill} />
                <BillGroup title="Next 7 days" bills={p.grouped.soon} today={today} onDrill={onDrill} />
                <BillGroup title="Later this month" bills={p.grouped.later} today={today} onDrill={onDrill} />
                <BillGroup title="Paid this month" bills={p.grouped.paid} today={today} onDrill={onDrill} />
              </div>
            )}
          </Card>
        </>
      )}

      {tab === "save" && (
        <>
          <SavingsGoals
            month={nowKey}
            accounts={accounts}
            transactions={transactions}
            goals={goals}
            onGoalsChange={onGoalsChange}
            onDrill={onDrill}
          />
          {taxClaims && <TaxReliefCard claims={taxClaims} transactions={transactions} />}
        </>
      )}

      {tab === "owe" && (
        <>
          <Card
            title="Cards & loans"
            right={<span className="text-sm font-semibold tabular-nums text-white">{formatRM(cardOwed)} owed</span>}
            subtitle="What's owed now and what you've paid off this month"
          >
            {p.cards.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">No credit cards or loans.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {p.cards.map((c) => (
                  <li key={c.account.id}>
                    <button
                      type="button"
                      onClick={() => onDrill({ title: `Payments to ${c.account.name}`, transactions: c.payments })}
                      disabled={!c.payments.length}
                      className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400"
                    >
                      <Avatar text={c.account.institution ?? c.account.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-white">{c.account.name}</span>
                        <span className="block truncate text-xs text-slate-400">
                          {c.paidThisMonth > 0
                            ? `Paid ${formatRM(c.paidThisMonth)} this month`
                            : c.lastPayment
                              ? `Last paid ${formatRM(Number(c.lastPayment.amount))} on ${shortDate(c.lastPayment.date)}`
                              : "No payments yet"}
                          {c.owedAtStart > 0 ? ` · ${formatRM(c.owedAtStart)} owed on the 1st` : ""}
                        </span>
                        {c.bill && c.bill.payable > 0.005 && (
                          <span className="block truncate text-xs text-amber-300">
                            ! {formatRM(c.bill.payable)} left on the {shortDay(c.bill.closedOn)} statement
                            {c.bill.due && `, due ${dueText(c.bill.due)}`}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold tabular-nums text-white">{formatRM(c.owed)}</span>
                        <span className={`block text-xs ${c.owed > 0 ? "text-rose-300" : "text-emerald-400"}`}>{c.owed > 0 ? "owed" : "paid off"}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {money && (
            <div className="grid gap-4 sm:grid-cols-2">
              <LinkCard
                href="/owed"
                title="Split bills & claims"
                value={`${friendsNet + claiming < 0 ? "-" : "+"}${formatRM(Math.abs(friendsNet + claiming))}`}
                text={
                  people.length === 0 && claiming === 0
                    ? "Nothing waiting. Share a bill or claim an expense back"
                    : [people.length > 0 && `${people.length} ${people.length === 1 ? "friend" : "friends"}`, claiming > 0 && `${formatRM(claiming)} in claims`]
                        .filter(Boolean)
                        .join(" · ")
                }
              />
              <LinkCard href="/commitments" title="Instalments & loans" value="See what's left" text="Every plan, what's left on it and when it ends" />
            </div>
          )}

          <Card
            title="Who owes you"
            right={<span className="text-sm font-semibold tabular-nums text-emerald-400">+{formatRM(p.owedToYou)}</span>}
            subtitle={'Money lent out (marked "loan to …"), less what has come back'}
          >
            {p.loans.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">Nobody owes you anything.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {p.loans.map((l) => {
                  const owed = l.lent - l.repaid;
                  return (
                    <li key={l.name}>
                      <button
                        type="button"
                        onClick={() =>
                          onDrill({
                            title: `Loan to ${l.name}`,
                            subtitle: `Lent ${formatRM(l.lent)} · repaid ${formatRM(l.repaid)} · still owed ${formatRM(owed)}`,
                            transactions: l.txs,
                          })
                        }
                        className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400"
                      >
                        <Avatar text={l.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-white">{l.name}</span>
                          <span className="block truncate text-xs text-slate-400">
                            Lent {formatRM(l.lent)}
                            {l.repaid > 0 ? ` · ${Math.round((l.repaid / l.lent) * 100)}% repaid` : " · nothing back yet"} · last {shortDate(l.lastDate)}
                          </span>
                          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
                            <span className="block h-full rounded-full bg-emerald-400" style={{ width: `${Math.min((l.repaid / l.lent) * 100, 100)}%` }} />
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-semibold tabular-nums text-emerald-400">+{formatRM(owed)}</span>
                          <span className="block text-xs text-slate-400">owes you</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Card({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">{title}</h2>
        {right}
      </div>
      {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

// This year's tax relief at a glance, linking to the tracker.
function TaxReliefCard({ claims, transactions }: { claims: TaxClaim[]; transactions: Transaction[] }) {
  const now = new Date();
  const year = now.getFullYear();
  const { reliefs } = reliefsFor(year);
  const yearClaims = claims.filter((c) => c.year === year);
  const relief = reliefs
    .filter((r) => r.kind !== "rebate")
    .reduce((s, r) => s + totalRelief(r, yearClaims.filter((c) => c.relief === r.key), null).counted, 0);
  const skipped = new Set(readSkippedSuggestions());
  const toCheck = suggestClaims(transactions, claims, year, readEaClaims(year)).filter((s) => !skipped.has(s.key)).length;
  const daysLeft = Math.ceil((new Date(year, 11, 31, 23, 59, 59).getTime() - now.getTime()) / 86_400_000);

  return (
    <Link
      href="/tax"
      className="block rounded-[2rem] border border-white/10 bg-white/5 p-4 transition hover:border-cyan-400/40 hover:bg-white/[0.07] sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">Tax relief · YA {year}</h2>
        <span aria-hidden className="text-slate-400">→</span>
      </div>
      <p className="mt-3 text-2xl font-semibold tabular-nums">{formatRM(relief)}</p>
      <p className="mt-1 text-sm text-slate-400">
        {toCheck > 0 ? (
          <span className="text-amber-300">
            ! {toCheck} {toCheck === 1 ? "payment" : "payments"} in your spending may be claimable
          </span>
        ) : (
          "Nothing new to check in your spending"
        )}
        {daysLeft <= 31 && <> · {daysLeft} days left to spend on reliefs this year</>}
      </p>
    </Link>
  );
}

function LinkCard({ href, title, value, text }: { href: string; title: string; value: string; text: string }) {
  return (
    <Link href={href} className="block rounded-[2rem] border border-white/10 bg-white/5 p-4 transition hover:border-cyan-400/40 hover:bg-white/[0.07] sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">{title}</h2>
        <span aria-hidden className="text-slate-400">→</span>
      </div>
      <p className="mt-3 text-xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-slate-400">{text}</p>
    </Link>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs text-slate-400">{label}</p>
      <p className={`mt-0.5 truncate font-semibold tabular-nums ${tone === "good" ? "text-emerald-400" : tone === "bad" ? "text-rose-400" : "text-white"}`}>{value}</p>
    </div>
  );
}

function Over({ spent, limit }: { spent: number; limit: number }) {
  const over = spent - limit;
  return over > 0 ? (
    <span className="text-sm font-semibold tabular-nums text-rose-400">{formatRM(over)} over</span>
  ) : (
    <span className="text-sm font-semibold tabular-nums text-emerald-400">{formatRM(-over)} left</span>
  );
}

function Avatar({ text }: { text: string }) {
  return (
    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-base font-semibold text-slate-200">
      {text.trim().charAt(0).toUpperCase()}
    </span>
  );
}

// A ring that fills as spending reaches its limit; red once it goes past.
function Ring({
  label,
  spent,
  limit,
  usual = false,
  onClick,
}: {
  label: string;
  spent: number;
  limit: number;
  usual?: boolean;
  onClick?: () => void;
}) {
  const pct = limit > 0 ? (spent / limit) * 100 : 0;
  const over = spent > limit && limit > 0;
  const size = 88;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const filled = Math.min(pct, 100) / 100;
  const color = over ? COLORS.negative : COLORS.series1;
  const body = (
    <>
      <span className="relative block" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-white)" strokeOpacity={0.1} strokeWidth={stroke} />
          {filled > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${filled * circ} ${circ}`}
            />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums text-white">
          {limit > 0 ? `${Math.round(pct)}%` : "—"}
        </span>
      </span>
      <span className="mt-2 block max-w-28 truncate text-center text-sm text-slate-200" title={label}>
        {label}
      </span>
      <span className={`block text-center text-xs tabular-nums ${over ? "font-medium text-rose-400" : "text-slate-400"}`}>
        {limit <= 0 ? "no usual yet" : over ? `${formatRM(spent - limit)} over` : `${formatRM(limit - spent)} left`}
      </span>
      {usual && limit > 0 && <span className="block text-center text-[11px] text-slate-500">of {formatRM(limit)} usual</span>}
    </>
  );
  const label2 = `${label}: ${formatRM(spent)} of ${formatRM(limit)}${over ? ", over" : ""}`;
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={`${label2}. Show transactions`} className="flex w-28 shrink-0 flex-col items-center rounded-2xl py-2 outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400">
      {body}
    </button>
  ) : (
    <div role="img" aria-label={label2} className="flex w-28 shrink-0 flex-col items-center py-2">
      {body}
    </div>
  );
}

function BillGroup({
  title,
  bills,
  today,
  tone,
  onDrill,
}: {
  title: string;
  bills: Bill[];
  today: number;
  tone?: "warn";
  onDrill: (drill: Drilldown) => void;
}) {
  if (!bills.length) return null;
  const total = bills.reduce((s, b) => s + (b.paid.length ? sum(b.paid) : b.usualAmount), 0);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h3 className={`text-sm font-medium ${tone === "warn" ? "text-amber-300" : "text-slate-200"}`}>{title}</h3>
        <span className="text-sm tabular-nums text-slate-400">{formatRM(total)}</span>
      </div>
      <ul className="divide-y divide-white/5">
        {bills.map((b) => {
          const paid = b.paid.length > 0;
          const when = paid
            ? `Paid ${shortDate(b.paid[0].date)}`
            : tone === "warn"
              ? `Usually by the ${ordinal(b.usualDay)}`
              : b.usualDay === today
                ? "Due today"
                : `Due around the ${ordinal(b.usualDay)}`;
          return (
            <li key={b.label}>
              <button
                type="button"
                onClick={() =>
                  onDrill({
                    title: b.label,
                    subtitle: `Usually ${formatRM(b.usualAmount)} around the ${ordinal(b.usualDay)}`,
                    transactions: [...b.paid, ...b.history],
                  })
                }
                className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400"
              >
                <span
                  aria-hidden
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border text-sm ${
                    paid ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300" : "border-white/10 bg-white/5 text-slate-300"
                  }`}
                >
                  {paid ? "✓" : b.label.charAt(0)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-medium ${paid ? "text-slate-400 line-through decoration-slate-500" : "text-white"}`}>{b.label}</span>
                  <span className={`block truncate text-xs ${tone === "warn" ? "text-amber-300" : "text-slate-400"}`}>
                    {b.category} · {when} · {b.accountName}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-white">{formatRM(paid ? sum(b.paid) : b.usualAmount)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
