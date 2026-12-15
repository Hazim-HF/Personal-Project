"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { type Account, type Feeling, type Transaction } from "@/lib/api";
import { addPeriods, daysBetween, today } from "@/lib/commitments";
import { currentMonth, monthRange, usePreferences } from "@/lib/preferences";
import { FEELINGS } from "@/app/components/ui";
import MonthStart from "@/app/components/MonthStart";
import { isLockedSavings, isOwnTransfer, isRefund } from "@/lib/finance";
import { categoryOf, sum } from "@/lib/insights";
import { COLORS, ChartCard, Legend, formatCompactRM, formatRM } from "@/app/dashboard/charts";
import { type Drilldown } from "@/app/dashboard/TransactionsModal";

// A report for one week, month, quarter or year, or any dates you pick:
// totals, how fast the money went compared with the period before, and where
// it went. KWSP, Tabung Haji and moves between your own accounts are left out
// unless you pick that bank. Months can start on payday.

type Kind = "week" | "month" | "quarter" | "year" | "custom";
const KINDS: { id: Kind; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "quarter", label: "Quarter" },
  { id: "year", label: "Year" },
  { id: "custom", label: "Dates" },
];
// Categories you've chosen to leave out, remembered on this device.
const EXCLUDED_KEY = "finance:report-excluded";
const DAY = 86_400_000;
// Periods shown in each account's sparkline (this one included).
const SPARK = 6;

type Range = { start: Date; end: Date };

type Options = { startDay: number; from: string; to: string };

function rangeOf(kind: Kind, offset: number, now: Date, { startDay, from, to }: Options): Range {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (kind === "custom") {
    // Both days included; the one before is just as long.
    const length = Math.max(daysBetween(from, to) + 1, 1);
    const [fy, fm, fd] = from.split("-").map(Number);
    return { start: new Date(fy, fm - 1, fd + offset * length), end: new Date(fy, fm - 1, fd + (offset + 1) * length) };
  }
  if (kind === "week") {
    // Weeks run Monday to Sunday.
    const monday = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7) + offset * 7);
    return { start: monday, end: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7) };
  }
  if (kind === "month") {
    const [cy, cm] = currentMonth(startDay, now).split("-").map(Number);
    const first = new Date(cy, cm - 1 + offset, 1);
    return monthRange(first.getFullYear(), first.getMonth(), startDay);
  }
  if (kind === "quarter") {
    const q = Math.floor(m / 3) + offset;
    return { start: new Date(y, q * 3, 1), end: new Date(y, q * 3 + 3, 1) };
  }
  return { start: new Date(y + offset, 0, 1), end: new Date(y + offset + 1, 0, 1) };
}

const daysIn = (r: Range) => Math.round((r.end.getTime() - r.start.getTime()) / DAY);
const inRange = (tx: Transaction, r: Range) => {
  const d = new Date(tx.date);
  return d >= r.start && d < r.end;
};
const dayIndex = (tx: Transaction, r: Range) => Math.floor((new Date(tx.date).getTime() - r.start.getTime()) / DAY);
const fmtDay = (d: Date, withYear = false) =>
  d.toLocaleDateString("en-MY", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" as const } : {}) });

function rangeLabel(kind: Kind, r: Range) {
  const last = new Date(r.end.getTime() - DAY);
  if (kind === "week" || kind === "custom") return `${fmtDay(r.start)} – ${fmtDay(last, true)}`;
  if (kind === "month") return r.start.toLocaleDateString("en-MY", { month: "long", year: "numeric" });
  if (kind === "quarter") return `Q${Math.floor(r.start.getMonth() / 3) + 1} ${r.start.getFullYear()}`;
  return String(r.start.getFullYear());
}

// Short name for the comparison period: "Nov", "Q3", "2025", "w/c 1 Dec".
function shortLabel(kind: Kind, r: Range) {
  if (kind === "week") return `w/c ${fmtDay(r.start)}`;
  if (kind === "custom") return "before";
  if (kind === "month") return r.start.toLocaleDateString("en-MY", { month: "short" });
  if (kind === "quarter") return `Q${Math.floor(r.start.getMonth() / 3) + 1}`;
  return String(r.start.getFullYear());
}

function split(txs: Transaction[]) {
  const expenses = txs.filter((tx) => tx.type === "EXPENSE");
  const refunds = txs.filter((tx) => tx.type === "INCOME" && isRefund(tx));
  const incomes = txs.filter((tx) => tx.type === "INCOME" && !isRefund(tx));
  return { expenses, refunds, incomes, spent: sum(expenses) - sum(refunds), income: sum(incomes) };
}

export default function ReportsView({
  accounts,
  transactions,
  ownerFirstName,
  onDrill,
}: {
  accounts: Account[];
  transactions: Transaction[];
  ownerFirstName: string;
  onDrill: (drill: Drilldown) => void;
}) {
  const [kind, setKind] = useState<Kind>("month");
  const [offset, setOffset] = useState(0);
  // A bank (institution, or the account's own name), or null for everything spendable.
  const [bank, setBank] = useState<string | null>(null);
  const { monthStartDay: startDay } = usePreferences();
  const [from, setFrom] = useState(() => addPeriods(today(), -29, "DAILY"));
  const [to, setTo] = useState(today);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(EXCLUDED_KEY) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this device
      if (Array.isArray(saved)) setExcluded(saved.filter((s) => typeof s === "string"));
    } catch {
      // Nothing saved, or private browsing.
    }
  }, []);

  function toggleExcluded(name: string | null) {
    const next = name === null ? [] : excluded.includes(name) ? excluded.filter((n) => n !== name) : [...excluded, name];
    setExcluded(next);
    try {
      localStorage.setItem(EXCLUDED_KEY, JSON.stringify(next));
    } catch {
      // Still applies until the page is closed.
    }
  }

  const categoryNames = useMemo(
    () => [...new Set(transactions.filter((tx) => tx.type === "EXPENSE").map(categoryOf))].sort((a, b) => a.localeCompare(b)),
    [transactions]
  );

  const bankOf = useMemo(() => {
    const byId = new Map(accounts.map((a) => [a.id, a.institution?.trim() || a.name]));
    return (acct: { id: string; name: string }) => byId.get(acct.id) ?? acct.name;
  }, [accounts]);

  const banks = useMemo(() => {
    const count = new Map<string, number>();
    for (const tx of transactions) count.set(bankOf(tx.account), (count.get(bankOf(tx.account)) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [transactions, bankOf]);

  const firstDate = useMemo(
    () => transactions.reduce((min, tx) => (tx.date < min ? tx.date : min), new Date().toISOString()),
    [transactions]
  );

  const r = useMemo(() => {
    const now = new Date();
    const options = { startDay, from, to };
    const range = rangeOf(kind, offset, now, options);
    const prevRange = rangeOf(kind, offset - 1, now, options);
    const isCurrent = now < range.end;
    const length = daysIn(range);
    const elapsed = isCurrent ? Math.min(Math.max(Math.floor((now.getTime() - range.start.getTime()) / DAY) + 1, 0), length) : length;

    const locked = new Set(accounts.filter((a) => isLockedSavings(a)).map((a) => a.id));
    const skip = new Set(excluded);
    const scoped = transactions.filter(
      (tx) =>
        (bank ? bankOf(tx.account) === bank : !locked.has(tx.account.id)) &&
        !(skip.size && (tx.type === "EXPENSE" || isRefund(tx)) && skip.has(categoryOf(tx)))
    );
    const flows = scoped.filter((tx) => !isOwnTransfer(tx, ownerFirstName));
    const cur = split(flows.filter((tx) => inRange(tx, range)));
    const prev = split(flows.filter((tx) => inRange(tx, prevRange)));
    const entries = scoped.filter((tx) => inRange(tx, range));

    // Purchases per day, and the biggest day.
    const perDay = (expenses: Transaction[], rg: Range, days: number) => {
      const out = Array.from({ length: days }, () => [] as Transaction[]);
      for (const tx of expenses) {
        const i = dayIndex(tx, rg);
        if (i >= 0 && i < days) out[i].push(tx);
      }
      return out;
    };
    const curDays = perDay(cur.expenses, range, length);
    const prevDays = perDay(prev.expenses, prevRange, daysIn(prevRange));
    const cumulative = (days: Transaction[][], upTo: number) => {
      let total = 0;
      return days.slice(0, upTo).map((txs) => (total += sum(txs)));
    };
    const pace = cumulative(curDays, elapsed);
    const pacePrev = cumulative(prevDays, prevDays.length);
    let top = -1;
    curDays.forEach((txs, i) => {
      if (txs.length && (top < 0 || sum(txs) > sum(curDays[top]))) top = i;
    });

    // Each account's purchases this period, its usual over the periods
    // before (only ones the tracker has data for) and a sparkline.
    const sparkRanges = Array.from({ length: SPARK }, (_, i) => rangeOf(kind, offset - (SPARK - 1 - i), now, options)).filter(
      (rg) => rg.end.toISOString() > firstDate
    );
    const byAccount = new Map<string, { account: Transaction["account"]; txs: Transaction[] }>();
    for (const tx of flows) {
      if (tx.type !== "EXPENSE") continue;
      const e = byAccount.get(tx.account.id) ?? { account: tx.account, txs: [] };
      e.txs.push(tx);
      byAccount.set(tx.account.id, e);
    }
    const accountRows = [...byAccount.values()]
      .map(({ account, txs }) => {
        const series = sparkRanges.map((rg) => sum(txs.filter((tx) => inRange(tx, rg))));
        const before = series.slice(0, -1);
        const here = txs.filter((tx) => inRange(tx, range));
        return {
          account,
          txs: here,
          spent: sum(here),
          usual: before.length ? before.reduce((s, v) => s + v, 0) / before.length : null,
          series,
        };
      })
      .filter((a) => a.spent > 0 || a.series.some((v) => v > 0))
      .sort((a, b) => b.spent - a.spent || (b.usual ?? 0) - (a.usual ?? 0));

    const accountType = new Map(accounts.map((a) => [a.id, a.type]));
    const onCredit = cur.expenses.filter((tx) => accountType.get(tx.account.id) === "CREDIT_CARD");
    const onDebit = cur.expenses.filter((tx) => accountType.get(tx.account.id) !== "CREDIT_CARD");

    const group = (txs: Transaction[], keyFn: (tx: Transaction) => string) => {
      const map = new Map<string, Transaction[]>();
      for (const tx of txs) map.set(keyFn(tx), [...(map.get(keyFn(tx)) ?? []), tx]);
      return [...map].map(([name, list]) => ({ name, txs: list, value: sum(list) })).sort((a, b) => b.value - a.value);
    };
    const categories = group(cur.expenses, categoryOf);
    const felt = (feeling: Feeling | null) => cur.expenses.filter((tx) => (tx.feeling ?? null) === feeling);
    const feelings = FEELINGS.map((f) => ({ ...f, txs: felt(f.id), value: sum(felt(f.id)) }));
    const regrets = group(felt("REGRET"), categoryOf);
    const sources = group(cur.incomes, (tx) => tx.category?.name ?? "Uncategorized");

    // Moves between your own accounts: not spending, but worth seeing.
    const moves = group(
      entries.filter((tx) => tx.type === "TRANSFER" && tx.transferAccount),
      (tx) => `${tx.account.name} → ${tx.transferAccount!.name}`
    );
    const untracked = entries.filter((tx) => isOwnTransfer(tx, ownerFirstName));

    return {
      range,
      prevRange,
      isCurrent,
      length,
      elapsed,
      cur,
      prev,
      entries,
      curDays,
      pace,
      pacePrev,
      top,
      accountRows,
      sparkRanges,
      credit: sum(onCredit),
      debit: sum(onDebit),
      onCredit,
      onDebit,
      categories,
      feelings,
      unrated: felt(null),
      regrets,
      sources,
      moves,
      untracked,
    };
  }, [accounts, transactions, kind, offset, bank, bankOf, ownerFirstName, firstDate, startDay, from, to, excluded]);

  const kindWord = kind === "custom" ? "period" : kind;
  const rated = r.feelings.reduce((s, f) => s + f.value, 0);
  const label = rangeLabel(kind, r.range);
  const prevLabel = rangeLabel(kind, r.prevRange);
  const prevShort = shortLabel(kind, r.prevRange);
  const canGoBack = r.range.start.toISOString() > firstDate;
  const net = r.cur.income - r.cur.spent;
  const avgPerDay = r.elapsed ? r.cur.spent / r.elapsed : 0;
  const pacePrevAtSamePoint = r.pacePrev[Math.min(r.elapsed, r.pacePrev.length) - 1] ?? 0;
  const paceNow = r.pace[r.pace.length - 1] ?? 0;
  const paceDiff = paceNow - pacePrevAtSamePoint;
  const purchases = r.credit + r.debit;
  const dateOf = (i: number) => new Date(r.range.start.getFullYear(), r.range.start.getMonth(), r.range.start.getDate() + i);

  return (
    <div className="mt-6 space-y-6">
      {/* Period type, then which period */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Report period" className="grid grid-cols-5 rounded-full border border-white/10 bg-white/5 p-1 text-sm">
          {KINDS.map((k) => (
            <button
              key={k.id}
              role="tab"
              aria-selected={kind === k.id}
              onClick={() => {
                setKind(k.id);
                setOffset(0);
              }}
              className={`rounded-full px-2 py-1.5 font-medium transition sm:px-4 ${
                kind === k.id ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
        {kind === "custom" ? (
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "From", value: from, min: undefined, max: to, set: setFrom },
              { label: "To", value: to, min: from, max: today(), set: setTo },
            ].map((d) => (
              <label key={d.label} className="flex items-center gap-2 text-sm text-slate-400">
                {d.label}
                <input
                  type="date"
                  required
                  value={d.value}
                  min={d.min}
                  max={d.max}
                  onChange={(e) => e.target.value && d.set(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/60"
                />
              </label>
            ))}
          </div>
        ) : (
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => setOffset((o) => o - 1)}
            disabled={!canGoBack}
            aria-label={`Previous ${kindWord}`}
            className="rounded-full px-3 py-1.5 text-xl leading-none text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            ‹
          </button>
          <div className="min-w-44 text-center" aria-live="polite">
            <p className="font-semibold">{label}</p>
            <p className="text-xs text-slate-400">
              {fmtDay(r.range.start)} – {fmtDay(new Date(r.range.end.getTime() - DAY))}
              {r.isCurrent ? ` · ${r.length - r.elapsed} ${r.length - r.elapsed === 1 ? "day" : "days"} left` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOffset((o) => o + 1)}
            disabled={offset >= 0}
            aria-label={`Next ${kindWord}`}
            className="rounded-full px-3 py-1.5 text-xl leading-none text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            ›
          </button>
        </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {kind === "month" && <MonthStart />}
        <button
          type="button"
          onClick={() => setChoosing((c) => !c)}
          aria-expanded={choosing}
          className="rounded-full border border-white/10 px-3.5 py-1.5 text-sm text-slate-200 transition hover:bg-white/10"
        >
          {excluded.length ? `Leaving out ${excluded.length === 1 ? excluded[0] : `${excluded.length} categories`}` : "Leave out categories"}
        </button>
        {excluded.length > 0 && (
          <button type="button" onClick={() => toggleExcluded(null)} className="text-sm text-cyan-300 hover:underline">
            Count everything
          </button>
        )}
      </div>
      {choosing && (
        <div role="group" aria-label="Categories to leave out" className="flex flex-wrap gap-2 rounded-[1.75rem] border border-white/10 bg-white/5 p-4">
          {categoryNames.map((name) => {
            const out = excluded.includes(name);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={out}
                onClick={() => toggleExcluded(name)}
                className={`rounded-full border px-3 py-1.5 text-sm transition ${
                  out ? "border-amber-300/50 bg-amber-300/10 text-amber-200 line-through" : "border-white/10 text-slate-200 hover:bg-white/10"
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      {/* Which money */}
      <div role="group" aria-label="Accounts" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {[null, ...banks].map((b) => (
          <button
            key={b ?? "all"}
            type="button"
            aria-pressed={bank === b}
            onClick={() => setBank(b)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition ${
              bank === b ? "border-white bg-white font-semibold text-slate-950" : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
            }`}
          >
            {b ?? "All accounts"}
          </button>
        ))}
      </div>

      {/* Totals */}
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Income" value={formatRM(r.cur.income)} tone="good" sub={`${prevShort} ${formatCompactRM(r.prev.income)}`} />
        <Stat label="Spending" value={formatRM(r.cur.spent)} tone="bad" sub={`${prevShort} ${formatCompactRM(r.prev.spent)}`} />
        <Stat
          label="Net"
          value={`${net >= 0 ? "+" : "-"}${formatRM(Math.abs(net))}`}
          tone={net >= 0 ? "good" : "bad"}
          sub={net < 0 ? "overspent" : r.cur.income > 0 ? `${Math.round((net / r.cur.income) * 100)}% kept` : undefined}
        />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Stat
          label="Entries"
          value={r.entries.length.toLocaleString("en-MY")}
          sub={`${r.cur.expenses.length} purchases`}
          onClick={r.entries.length ? () => onDrill({ title: `Everything in ${label}`, transactions: r.entries }) : undefined}
        />
        <Stat label="Avg / day" value={formatRM(avgPerDay)} sub={`over ${r.elapsed} ${r.elapsed === 1 ? "day" : "days"}`} />
        <Stat
          label="Top day"
          value={r.top >= 0 ? formatRM(sum(r.curDays[r.top])) : "—"}
          sub={r.top >= 0 ? fmtDay(dateOf(r.top)) : "no purchases"}
          onClick={
            r.top >= 0
              ? () => onDrill({ title: `Purchases on ${fmtDay(dateOf(r.top), true)}`, transactions: r.curDays[r.top] })
              : undefined
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Spending pace */}
        <ChartCard
          title="Spending pace"
          subtitle={
            r.cur.expenses.length || r.prev.expenses.length
              ? `${formatRM(Math.abs(paceDiff))} ${paceDiff > 0 ? "more" : "less"} than ${prevLabel} by the same day · purchases before refunds`
              : "Purchases so far, day by day"
          }
          legend={
            <Legend
              items={[
                { label: label, color: COLORS.series1 },
                { label: prevLabel, color: COLORS.muted },
              ]}
            />
          }
          table={{
            columns: ["Day", label, prevLabel],
            rows: Array.from({ length: Math.max(r.pace.length, r.pacePrev.length) }, (_, i) => [
              `Day ${i + 1}`,
              r.pace[i] !== undefined ? formatRM(r.pace[i]) : "—",
              r.pacePrev[i] !== undefined ? formatRM(r.pacePrev[i]) : "—",
            ]),
          }}
          className="lg:col-span-2"
        >
          <PaceChart
            current={r.pace}
            previous={r.pacePrev}
            length={Math.max(r.length, r.pacePrev.length)}
            labelFor={(i) => (kind === "week" ? dateOf(i).toLocaleDateString("en-MY", { weekday: "short" }) : fmtDay(dateOf(i)))}
            names={[label, prevLabel]}
            onSelect={(i) =>
              r.curDays[i]?.length &&
              onDrill({ title: `Purchases on ${fmtDay(dateOf(i), true)}`, transactions: r.curDays[i] })
            }
          />
        </ChartCard>

        {/* By account */}
        <Section title="Spending by account" subtitle={`Purchases in ${label} · sparkline shows the last ${r.sparkRanges.length} ${kindWord}s`}>
          {r.accountRows.length === 0 ? (
            <Empty />
          ) : (
            <ul className="divide-y divide-white/5">
              {r.accountRows.map((a) => (
                <li key={a.account.id}>
                  <button
                    type="button"
                    disabled={!a.txs.length}
                    onClick={() => onDrill({ title: `${a.account.name} in ${label}`, transactions: a.txs })}
                    className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400 disabled:hover:bg-transparent"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-200">{a.account.name}</span>
                      <span className="block truncate text-xs text-slate-400">
                        {a.usual !== null ? `Usually ${formatRM(a.usual)} a ${kindWord}` : "New"} · {a.txs.length} {a.txs.length === 1 ? "purchase" : "purchases"}
                      </span>
                    </span>
                    <Sparkline values={a.series} labels={r.sparkRanges.map((rg) => rangeLabel(kind, rg))} />
                    <span className="w-24 shrink-0 text-right text-sm font-semibold tabular-nums text-white">{formatRM(a.spent)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Credit vs debit */}
        <Section title="Credit vs debit" subtitle="How this period's purchases were paid">
          {purchases <= 0 ? (
            <Empty />
          ) : (
            <>
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Credit card ${Math.round((r.credit / purchases) * 100)}%, debit and cash ${Math.round((r.debit / purchases) * 100)}%`}>
                {r.credit > 0 && <span className="h-full rounded-l-full" style={{ width: `${(r.credit / purchases) * 100}%`, background: COLORS.series1 }} />}
                {r.debit > 0 && <span className="h-full rounded-r-full" style={{ width: `${(r.debit / purchases) * 100}%`, background: COLORS.series2 }} />}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  { name: "Credit card", value: r.credit, txs: r.onCredit, color: COLORS.series1 },
                  { name: "Debit, e-wallet & cash", value: r.debit, txs: r.onDebit, color: COLORS.series2 },
                ].map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    disabled={!s.txs.length}
                    onClick={() => onDrill({ title: `${s.name} purchases in ${label}`, transactions: s.txs })}
                    className="rounded-2xl p-2 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400 disabled:hover:bg-transparent"
                  >
                    <span className="flex items-center gap-2 text-sm text-slate-300">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                      {s.name} · {Math.round((s.value / purchases) * 100)}%
                    </span>
                    <span className="mt-1 block text-lg font-semibold tabular-nums text-white">{formatRM(s.value)}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </Section>

        {/* Categories */}
        <Section title="Spending by category" subtitle="Purchases before refunds · click one for its transactions">
          <RankList
            rows={r.categories}
            total={sum(r.cur.expenses)}
            onPick={(row) => onDrill({ title: `${row.name} in ${label}`, transactions: row.txs })}
          />
        </Section>

        {/* Income */}
        <Section title="Income by source" subtitle={`What came in during ${label}`}>
          <RankList
            rows={r.sources}
            total={r.cur.income}
            onPick={(row) => onDrill({ title: `${row.name} in ${label}`, transactions: row.txs })}
            good
          />
        </Section>

        {/* How it felt */}
        <Section title="How it felt" subtitle="Tap the face next to a purchase on the Transactions page to rate it" className="lg:col-span-2">
          {rated <= 0 ? (
            <Empty>
              {r.unrated.length > 0 ? `None of the ${r.unrated.length} purchases here are rated yet.` : "No purchases in this period."}
            </Empty>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {r.feelings.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    disabled={!f.txs.length}
                    onClick={() => onDrill({ title: `${f.label}, ${label}`, transactions: f.txs })}
                    className="rounded-2xl border border-white/10 p-3 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400 disabled:hover:bg-transparent"
                  >
                    <span className="text-sm text-slate-300">
                      <span aria-hidden>{f.face}</span> {f.label} · {Math.round((f.value / rated) * 100)}%
                    </span>
                    <span className="mt-1 block text-lg font-semibold tabular-nums text-white">{formatRM(f.value)}</span>
                    <span className="block text-xs text-slate-400">
                      {f.txs.length} {f.txs.length === 1 ? "purchase" : "purchases"}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm text-slate-400">
                {r.regrets.length > 0 && `Most regretted: ${r.regrets.slice(0, 2).map((g) => `${g.name} (${formatRM(g.value)})`).join(", ")}. `}
                {r.unrated.length > 0 && `${r.unrated.length} not rated.`}
              </p>
            </>
          )}
        </Section>

        {/* Transfers */}
        <Section
          title="Transfers"
          subtitle="Money moved between your own accounts. Not counted as income or spending."
          className="lg:col-span-2"
        >
          {r.moves.length === 0 && r.untracked.length === 0 ? (
            <Empty>No transfers in this period.</Empty>
          ) : (
            <ul className="divide-y divide-white/5">
              {r.moves.map((m) => (
                <TransferRow key={m.name} name={m.name} txs={m.txs} onDrill={() => onDrill({ title: m.name, subtitle: label, transactions: m.txs })} />
              ))}
              {r.untracked.length > 0 && (
                <TransferRow
                  name="To or from accounts not in the tracker"
                  txs={r.untracked}
                  onDrill={() => onDrill({ title: "Accounts not in the tracker", subtitle: label, transactions: r.untracked })}
                />
              )}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Stat({
  label,
  value,
  sub,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "good" | "bad";
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="block text-xs text-slate-400">{label}</span>
      <span
        className={`mt-1 block whitespace-nowrap text-[15px] font-semibold tabular-nums sm:text-2xl ${
          tone === "good" ? "text-emerald-400" : tone === "bad" ? "text-rose-400" : "text-white"
        }`}
      >
        {value}
      </span>
      {sub && <span className="mt-0.5 block truncate text-xs text-slate-500">{sub}</span>}
    </>
  );
  const cls = "min-w-0 rounded-3xl border border-white/10 bg-white/5 p-3 text-center sm:p-5";
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} outline-none hover:bg-white/10 focus-visible:ring-1 focus-visible:ring-cyan-400`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function Section({ title, subtitle, className = "", children }: { title: string; subtitle?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`min-w-0 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6 ${className}`}>
      <h2 className="font-semibold text-white">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Empty({ children = "Nothing in this period." }: { children?: ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-400">{children}</p>;
}

type Row = { name: string; txs: Transaction[]; value: number };

function RankList({ rows, total, onPick, good = false }: { rows: Row[]; total: number; onPick: (row: Row) => void; good?: boolean }) {
  if (!rows.length) return <Empty />;
  return (
    <ul className="space-y-3">
      {rows.map((row) => {
        const share = total > 0 ? (row.value / total) * 100 : 0;
        return (
          <li key={row.name}>
            <button
              type="button"
              onClick={() => onPick(row)}
              className="w-full rounded-lg px-1 py-1 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400"
            >
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-slate-200">{row.name}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="mr-2 text-xs text-slate-500">{share < 1 ? "<1" : Math.round(share)}%</span>
                  <span className="font-medium text-white">{formatRM(row.value)}</span>
                </span>
              </span>
              <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/10">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${Math.max(share, 1)}%`, background: good ? "#10b981" : COLORS.series1 }}
                />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function TransferRow({ name, txs, onDrill }: { name: string; txs: Transaction[]; onDrill: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onDrill}
        className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400"
      >
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300">
          ⇄
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-slate-200">{name}</span>
          <span className="block text-xs text-slate-400">
            {txs.length} {txs.length === 1 ? "transfer" : "transfers"}
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-white">{formatRM(sum(txs))}</span>
      </button>
    </li>
  );
}

// Tiny trend line; the last point (this period) is marked.
function Sparkline({ values, labels }: { values: number[]; labels: string[] }) {
  const w = 72;
  const h = 26;
  const max = Math.max(...values, 0);
  if (values.length < 2 || max <= 0) return <span className="w-[72px] shrink-0" aria-hidden />;
  const x = (i: number) => 2 + (i / (values.length - 1)) * (w - 4);
  const y = (v: number) => h - 3 - (v / max) * (h - 6);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
  const last = values.length - 1;
  return (
    <svg width={w} height={h} className="shrink-0" role="img" aria-label={values.map((v, i) => `${labels[i]}: ${formatRM(v)}`).join(", ")}>
      <path d={d} fill="none" stroke={COLORS.series1} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(values[last])} r={2.5} fill={COLORS.series1} />
    </svg>
  );
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// Running total of purchases through the period, against the period before.
function PaceChart({
  current,
  previous,
  length,
  labelFor,
  names,
  onSelect,
}: {
  current: number[];
  previous: number[];
  length: number;
  labelFor: (i: number) => string;
  names: [string, string];
  onSelect: (i: number) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const height = 240;
  const margin = { top: 16, right: 16, bottom: 28, left: 56 };
  const plotW = Math.max(width - margin.left - margin.right, 0);
  const plotH = height - margin.top - margin.bottom;
  const top = Math.max(...current, ...previous, 1);
  // A clean top value: 1 / 2 / 2.5 / 5 × 10^k.
  const mag = 10 ** Math.floor(Math.log10(top / 4));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s * 4 >= top) ?? mag * 10;
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const hi = step * 4;
  const span = Math.max(length - 1, 1);
  const x = (i: number) => margin.left + (i / span) * plotW;
  const y = (v: number) => margin.top + (1 - v / hi) * plotH;
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
  const labelEvery = Math.max(1, Math.ceil(length / Math.max(plotW / 64, 1)));

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - rect.left - margin.left) / Math.max(plotW, 1)) * span);
    setHover(Math.min(Math.max(i, 0), length - 1));
  }

  const tipLeft = hover !== null ? Math.min(Math.max(x(hover) - 90, 0), Math.max(width - 180, 0)) : 0;

  return (
    <div ref={ref} className="relative w-full">
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Spending pace: ${names[0]} ${formatRM(current[current.length - 1] ?? 0)} so far, ${names[1]} ${formatRM(previous[previous.length - 1] ?? 0)} in total`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onClick={() => hover !== null && onSelect(hover)}
          className="cursor-crosshair touch-none"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={margin.left} x2={width - margin.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? COLORS.baseline : COLORS.grid} />
              <text x={margin.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[11px]">
                {formatCompactRM(t)}
              </text>
            </g>
          ))}
          {Array.from({ length }, (_, i) => i)
            .filter((i) => i % labelEvery === 0)
            .map((i) => (
              <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="fill-slate-400 text-[11px]">
                {labelFor(i)}
              </text>
            ))}
          {previous.length > 0 && (
            <path d={path(previous)} fill="none" stroke={COLORS.muted} strokeWidth={2} strokeDasharray="4 4" strokeLinejoin="round" />
          )}
          {current.length > 0 && <path d={path(current)} fill="none" stroke={COLORS.series1} strokeWidth={2} strokeLinejoin="round" />}
          {current.length > 0 && (
            <circle cx={x(current.length - 1)} cy={y(current[current.length - 1])} r={4} fill={COLORS.series1} stroke="var(--color-slate-950)" strokeWidth={2} />
          )}
          {hover !== null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={margin.top} y2={margin.top + plotH} stroke={COLORS.baseline} />
              {previous[hover] !== undefined && <circle cx={x(hover)} cy={y(previous[hover])} r={4} fill={COLORS.muted} stroke="var(--color-slate-950)" strokeWidth={2} />}
              {current[hover] !== undefined && <circle cx={x(hover)} cy={y(current[hover])} r={4} fill={COLORS.series1} stroke="var(--color-slate-950)" strokeWidth={2} />}
            </g>
          )}
        </svg>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 w-[180px] rounded-xl border border-white/10 bg-slate-900/95 px-3 py-2 text-xs shadow-xl"
          style={{ left: tipLeft }}
        >
          <p className="font-semibold text-white">Day {hover + 1} · {labelFor(hover)}</p>
          <p className="mt-1 flex justify-between gap-2 text-slate-300">
            <span className="truncate">{names[0]}</span>
            <span className="tabular-nums text-white">{current[hover] !== undefined ? formatRM(current[hover]) : "—"}</span>
          </p>
          <p className="flex justify-between gap-2 text-slate-300">
            <span className="truncate">{names[1]}</span>
            <span className="tabular-nums text-white">{previous[hover] !== undefined ? formatRM(previous[hover]) : "—"}</span>
          </p>
          {current[hover] !== undefined && <p className="mt-1 text-cyan-300">Click for that day</p>}
        </div>
      )}
    </div>
  );
}
