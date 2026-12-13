"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { type Account, type Budget, type Transaction } from "@/lib/api";
import {
  classifyExpense,
  displayPayee,
  isLockedSavings,
  isOwnTransfer,
  isRefund,
  merchantName,
  monthKey,
} from "@/lib/finance";
import { COLORS, ChartCard, ColumnChart, formatRM } from "./charts";
import { type Drilldown } from "./TransactionsModal";

// One month at a glance, budget-planner style: headline tiles, progress cards,
// daily spending and the tables behind them. KWSP & Tabung Haji are left out
// (money you can't spend), as are moves between your own accounts.

// Categories that vary from week to week, so they're never treated as bills.
const VARIABLE_CATEGORIES = new Set(["Food & Dining", "Groceries", "Transport", "Entertainment"]);
// Savings target: the "20" of the 50/30/20 rule the budget templates start from.
const SAVINGS_TARGET = 0.2;
const LOAN_OUT = /loan to ([^)]+)\)/i;
const LOAN_BACK = /loan repayment from ([^)]+)\)/i;

const categoryOf = (tx: Transaction) => classifyExpense(tx).category ?? "Uncategorized";
const sum = (txs: Transaction[]) => txs.reduce((s, tx) => s + Number(tx.amount), 0);
const keyOf = (tx: Transaction) => monthKey(new Date(tx.date));

function shiftMonth(key: string, delta: number) {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}

function monthName(key: string, style: "long" | "short" = "long") {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-MY", { month: style, year: "numeric" });
}

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
}

function shortDate(date: string) {
  return new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "short" });
}

type Bill = {
  label: string;
  latest: string;
  usualAmount: number;
  usualDay: number;
  paid: Transaction[];
  history: Transaction[];
};

type Loan = { name: string; lent: number; repaid: number; txs: Transaction[] };

export default function MonthView({
  accounts,
  transactions,
  budgets,
  ownerFirstName,
  onDrill,
}: {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  ownerFirstName: string;
  onDrill: (drill: Drilldown) => void;
}) {
  const nowKey = monthKey(new Date());
  const firstKey = useMemo(
    () => transactions.reduce((min, tx) => (keyOf(tx) < min ? keyOf(tx) : min), nowKey),
    [transactions, nowKey]
  );
  const [month, setMonth] = useState(nowKey);

  const m = useMemo(() => {
    const included = new Set(accounts.filter((a) => !isLockedSavings(a)).map((a) => a.id));
    const spendable = transactions.filter((tx) => included.has(tx.account.id) && !isOwnTransfer(tx, ownerFirstName));
    const inMonth = (key: string) => spendable.filter((tx) => keyOf(tx) === key);

    const split = (txs: Transaction[]) => {
      const expenses = txs.filter((tx) => tx.type === "EXPENSE");
      const refunds = txs.filter((tx) => tx.type === "INCOME" && isRefund(tx));
      const incomes = txs.filter((tx) => tx.type === "INCOME" && !isRefund(tx));
      return { expenses, refunds, incomes, spent: sum(expenses) - sum(refunds), income: sum(incomes) };
    };
    const cur = split(inMonth(month));

    // "Usual" = the average of the three months before, counting only months
    // the tracker has data for.
    const prevKeys = [1, 2, 3].map((d) => shiftMonth(month, -d)).filter((k) => k >= firstKey);
    const prev = prevKeys.map((k) => split(inMonth(k)));
    const avg = (f: (p: (typeof prev)[number]) => number) =>
      prev.length ? prev.reduce((s, p) => s + f(p), 0) / prev.length : null;
    const usualSpent = avg((p) => p.spent);
    const usualIncome = avg((p) => p.income);

    // Budgets are standing monthly limits; an overall one wins over the sum.
    const budgetByCategory = new Map(budgets.filter((b) => b.category).map((b) => [b.category!.name, b.amount]));
    const overall = budgets.find((b) => !b.category)?.amount ?? null;
    const categoryBudgetTotal = [...budgetByCategory.values()].reduce((s, v) => s + v, 0);
    const totalBudget = overall ?? (categoryBudgetTotal > 0 ? categoryBudgetTotal : null);

    // Spending by category against its budget, or the usual month without one.
    // Every category spent on this month or in the months before (like a
    // planner's full list), plus any with a budget.
    const names = new Set([
      ...cur.expenses.map(categoryOf),
      ...prev.flatMap((p) => p.expenses.map(categoryOf)),
      ...budgetByCategory.keys(),
    ]);
    const categories = [...names]
      .map((name) => {
        const txs = cur.expenses.filter((tx) => categoryOf(tx) === name);
        const usual = prev.length
          ? prev.reduce((s, p) => s + sum(p.expenses.filter((tx) => categoryOf(tx) === name)), 0) / prev.length
          : null;
        const budget = budgetByCategory.get(name) ?? null;
        return { name, txs, spent: sum(txs), budget, usual, target: budget ?? usual };
      })
      // Drop the odd one-off that rounds to nothing.
      .filter((c) => c.spent > 0 || c.budget !== null || (c.usual ?? 0) >= 1)
      .sort((a, b) => b.spent - a.spent || (b.target ?? 0) - (a.target ?? 0));

    const sourceOf = (tx: Transaction) => tx.category?.name ?? "Uncategorized";
    const incomeSources = [...new Set([...cur.incomes, ...prev.flatMap((p) => p.incomes)].map(sourceOf))]
      .map((name) => {
        const txs = cur.incomes.filter((tx) => sourceOf(tx) === name);
        const usual = prev.length
          ? prev.reduce((s, p) => s + sum(p.incomes.filter((tx) => sourceOf(tx) === name)), 0) / prev.length
          : null;
        return { name, txs, amount: sum(txs), usual };
      })
      .sort((a, b) => b.amount - a.amount || (b.usual ?? 0) - (a.usual ?? 0));

    // Daily purchases (before refunds), up to today in the current month.
    const [y, mo] = month.split("-").map(Number);
    const daysInMonth = new Date(y, mo, 0).getDate();
    const lastDay = month === nowKey ? new Date().getDate() : daysInMonth;
    const days = Array.from({ length: lastDay }, (_, i) => i + 1);
    const dayTxs = days.map((d) => cur.expenses.filter((tx) => new Date(tx.date).getDate() === d));

    // Bills: payees paid about once a month, a steady amount, in at least 3 of
    // the 6 months before, and still going (paid in one of the last 2).
    const windowKeys = [1, 2, 3, 4, 5, 6].map((d) => shiftMonth(month, -d));
    const recentKeys = windowKeys.slice(0, 2);
    const byPayee = new Map<string, Transaction[]>();
    for (const tx of spendable) {
      if (tx.type !== "EXPENSE") continue;
      const k = keyOf(tx);
      if (k !== month && !windowKeys.includes(k)) continue;
      const payee = merchantName(tx, ownerFirstName);
      byPayee.set(payee, [...(byPayee.get(payee) ?? []), tx]);
    }
    const bills: Bill[] = [];
    for (const [label, txs] of byPayee) {
      const history = txs.filter((tx) => keyOf(tx) !== month);
      const months = new Set(history.map(keyOf));
      if (months.size < 3 || !recentKeys.some((k) => months.has(k))) continue;
      if (history.length / months.size > 1.5) continue;
      const amounts = history.map((tx) => Number(tx.amount));
      const usualAmount = median(amounts);
      if (usualAmount < 10) continue;
      const steady = amounts.filter((a) => Math.abs(a - usualAmount) <= Math.max(0.25 * usualAmount, 5)).length;
      if (steady / amounts.length < 0.6) continue;
      const latestTx = [...history].sort((a, b) => b.date.localeCompare(a.date))[0];
      if (VARIABLE_CATEGORIES.has(categoryOf(latestTx))) continue;
      bills.push({
        label,
        latest: displayPayee(latestTx),
        usualAmount,
        usualDay: median(history.map((tx) => new Date(tx.date).getDate())),
        paid: txs.filter((tx) => keyOf(tx) === month),
        history,
      });
    }
    bills.sort((a, b) => a.usualDay - b.usualDay || b.usualAmount - a.usualAmount);
    const billsExpected = bills.reduce((s, b) => s + b.usualAmount, 0);
    const billsPaid = bills.reduce((s, b) => s + sum(b.paid), 0);
    const billsPaidCount = bills.filter((b) => b.paid.length).length;

    // Balances at month end, rebuilt from today's by undoing later transactions.
    const later = transactions.filter((tx) => keyOf(tx) > month);
    const balanceAtEnd = (a: Account, after: Transaction[]) =>
      after.reduce((bal, tx) => {
        const amt = Number(tx.amount);
        if (tx.account.id === a.id) bal -= tx.type === "INCOME" ? amt : -amt;
        if (tx.type === "TRANSFER" && tx.transferAccount?.id === a.id) bal -= amt;
        return bal;
      }, Number(a.balance));
    const spendAccounts = accounts.filter((a) => included.has(a.id));
    const endBalance = spendAccounts.reduce((s, a) => s + balanceAtEnd(a, later), 0);
    const laterFromStart = transactions.filter((tx) => keyOf(tx) >= month);
    const startBalance = spendAccounts.reduce((s, a) => s + balanceAtEnd(a, laterFromStart), 0);

    // Credit cards: what was paid off this month and what's owed at its end.
    const cards = accounts
      .filter((a) => a.type === "CREDIT_CARD")
      .map((a) => {
        const monthTxs = transactions.filter(
          (tx) => keyOf(tx) === month && (tx.account.id === a.id || tx.transferAccount?.id === a.id)
        );
        const payments = monthTxs.filter((tx) => tx.type === "TRANSFER" && tx.transferAccount?.id === a.id);
        const purchases = monthTxs.filter((tx) => tx.type === "EXPENSE" && tx.account.id === a.id);
        return { account: a, payments, paid: sum(payments), spent: sum(purchases), owed: -balanceAtEnd(a, later), txs: monthTxs };
      });

    // Money you've lent (marked "loan to …") less what's come back, to date.
    const loanMap = new Map<string, Loan>();
    for (const tx of transactions) {
      if (keyOf(tx) > month) continue;
      const out = tx.type === "EXPENSE" ? LOAN_OUT.exec(tx.description ?? "") : null;
      const back = tx.type === "INCOME" ? LOAN_BACK.exec(tx.description ?? "") : null;
      const name = (out ?? back)?.[1].trim();
      if (!name) continue;
      const loan = loanMap.get(name) ?? { name, lent: 0, repaid: 0, txs: [] };
      if (out) loan.lent += Number(tx.amount);
      else loan.repaid += Number(tx.amount);
      loan.txs.push(tx);
      loanMap.set(name, loan);
    }
    const loans = [...loanMap.values()].filter((l) => l.lent - l.repaid > 0.005).sort((a, b) => b.lent - b.repaid - (a.lent - a.repaid));

    return {
      ...cur,
      usualSpent,
      usualIncome,
      prevCount: prev.length,
      totalBudget,
      hasBudgets: budgets.length > 0,
      categories,
      incomeSources,
      days,
      dayTxs,
      daily: dayTxs.map(sum),
      bills,
      billsExpected,
      billsPaid,
      billsPaidCount,
      endBalance,
      startBalance,
      cards,
      loans,
      owedToYou: loans.reduce((s, l) => s + l.lent - l.repaid, 0),
    };
  }, [accounts, transactions, budgets, ownerFirstName, month, nowKey, firstKey]);

  const saved = m.income - m.spent;
  const isCurrent = month === nowKey;
  // Mid-month the pay may not be in yet, so the target comes from the income
  // you usually get when that's more than what has come in so far.
  const targetFromUsual = isCurrent && (m.usualIncome ?? 0) > m.income;
  const savingsTarget = (targetFromUsual ? m.usualIncome! : m.income) * SAVINGS_TARGET;
  const savedNote =
    saved < 0 ? "spent more than came in" : m.income > 0 ? `${((saved / m.income) * 100).toFixed(0)}% of income` : undefined;
  const spendTarget = m.totalBudget ?? m.usualSpent;
  const targetWord = m.totalBudget !== null ? "budget" : "usual month";
  const today = new Date().getDate();
  const cardPaid = m.cards.reduce((s, c) => s + c.paid, 0);
  const cardOwed = m.cards.reduce((s, c) => s + c.owed, 0);
  const label = monthName(month);
  const short = monthName(month, "short");

  return (
    <div className="mt-6 space-y-6">
      {/* Month picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/5 p-1 text-sm">
          <button
            type="button"
            onClick={() => setMonth((k) => shiftMonth(k, -1))}
            disabled={month <= firstKey}
            aria-label="Previous month"
            className="rounded-full px-3 py-1 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            ‹
          </button>
          <span className="min-w-36 px-2 text-center font-medium" aria-live="polite">
            {label}
          </span>
          <button
            type="button"
            onClick={() => setMonth((k) => shiftMonth(k, 1))}
            disabled={month >= nowKey}
            aria-label="Next month"
            className="rounded-full px-3 py-1 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            ›
          </button>
        </div>
        <p className="text-xs text-slate-400">
          {isCurrent ? `So far this month (to ${ordinal(today)}) · ` : ""}
          KWSP, Tabung Haji and moves between your own accounts are left out
        </p>
      </div>

      {/* Headline tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Income" value={formatRM(m.income)} sub={m.usualIncome !== null ? `usual ${formatRM(m.usualIncome)}` : undefined} />
        <Tile
          label={m.totalBudget !== null ? "Budget" : "Usual spending"}
          value={spendTarget !== null ? formatRM(spendTarget) : "—"}
          sub={
            m.totalBudget !== null ? undefined : (
              <Link href="/budgets" className="text-cyan-300 hover:underline">
                No budget set · set one
              </Link>
            )
          }
        />
        <Tile label="Spent" value={formatRM(m.spent)} sub={`${m.expenses.length} purchases`} />
        <Tile
          label="Saved"
          value={formatRM(saved)}
          tone={saved >= 0 ? "good" : "bad"}
          sub={savedNote}
        />
        <Tile
          label={m.totalBudget !== null ? "Left to spend" : "Vs usual month"}
          value={spendTarget !== null ? formatRM(Math.abs(spendTarget - m.spent)) : "—"}
          tone={spendTarget === null ? undefined : spendTarget - m.spent >= 0 ? "good" : "bad"}
          sub={spendTarget === null ? undefined : spendTarget - m.spent >= 0 ? `under your ${targetWord}` : `over your ${targetWord}`}
        />
        <Tile
          label={isCurrent ? "Balance now" : "Month-end balance"}
          value={formatRM(m.endBalance)}
          sub={`${m.endBalance - m.startBalance >= 0 ? "▲" : "▼"} ${formatRM(Math.abs(m.endBalance - m.startBalance))} since the 1st`}
          tone={m.endBalance - m.startBalance >= 0 ? "good" : "bad"}
          toneSubOnly
        />
      </div>

      {/* This month's spending / bills / cards & loans / savings */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Spending"
          value={formatRM(m.spent)}
          caption={`spent in ${short}`}
          progress={spendTarget ? { value: m.spent, max: spendTarget, overIsBad: true } : undefined}
          rows={[
            [m.totalBudget !== null ? "Monthly budget" : "Usual month", spendTarget !== null ? formatRM(spendTarget) : "—"],
            ["Spent", formatRM(m.spent)],
            [
              spendTarget !== null && m.spent > spendTarget ? "Over by" : "Left",
              spendTarget !== null ? formatRM(Math.abs(spendTarget - m.spent)) : "—",
            ],
          ]}
          onClick={() =>
            onDrill({ title: `Spending in ${label}`, subtitle: `${formatRM(m.spent)} after refunds`, transactions: [...m.expenses, ...m.refunds] })
          }
        />
        <SummaryCard
          title="Bills"
          value={`${m.billsPaidCount} of ${m.bills.length}`}
          caption="regular bills paid"
          progress={m.billsExpected > 0 ? { value: m.billsPaid, max: m.billsExpected } : undefined}
          rows={[
            ["Usual total", formatRM(m.billsExpected)],
            ["Paid", formatRM(m.billsPaid)],
            ["Still to come", formatRM(m.bills.filter((b) => !b.paid.length).reduce((s, b) => s + b.usualAmount, 0))],
          ]}
          onClick={
            m.bills.length
              ? () => onDrill({ title: `Bills paid in ${label}`, transactions: m.bills.flatMap((b) => b.paid) })
              : undefined
          }
        />
        <SummaryCard
          title="Cards & loans"
          value={formatRM(cardPaid)}
          caption="paid to credit cards"
          rows={[
            ["Card spending", formatRM(m.cards.reduce((s, c) => s + c.spent, 0))],
            ["Owed on cards at month end", formatRM(Math.max(cardOwed, 0))],
            ["Owed to you (loans)", formatRM(m.owedToYou)],
          ]}
          onClick={() =>
            onDrill({ title: `Credit cards in ${label}`, subtitle: "Card purchases and payments", transactions: m.cards.flatMap((c) => c.txs) })
          }
        />
        <SummaryCard
          title="Savings"
          value={formatRM(saved)}
          caption={saved >= 0 ? `saved in ${short}` : `overspent in ${short}`}
          tone={saved >= 0 ? "good" : "bad"}
          progress={savingsTarget > 0 ? { value: Math.max(saved, 0), max: savingsTarget } : undefined}
          rows={[
            [targetFromUsual ? "Target (20% of usual income)" : "Target (20% of income)", formatRM(savingsTarget)],
            ["Saved", formatRM(saved)],
            [saved >= savingsTarget ? "Above target by" : "Short of target by", formatRM(Math.abs(savingsTarget - saved))],
          ]}
        />
      </div>

      <ChartCard
        title="Daily spending"
        subtitle={`Purchases each day of ${label}, before refunds · click a day for its transactions`}
        table={{
          columns: ["Day", "Spent", "Purchases"],
          rows: m.days.map((d, i) => [`${d} ${short}`, formatRM(m.daily[i]), m.dayTxs[i].length]),
        }}
      >
        {m.expenses.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">No purchases in {label} yet.</p>
        ) : (
          <ColumnChart
            categories={m.days.map(String)}
            series={[{ name: "Spent", color: COLORS.series2, values: m.daily }]}
            labelExtremes
            height={220}
            onSelect={(i) =>
              onDrill({
                title: `Spending on ${m.days[i]} ${short}`,
                subtitle: `${formatRM(m.daily[i])} across ${m.dayTxs[i].length} purchase${m.dayTxs[i].length === 1 ? "" : "s"}`,
                transactions: m.dayTxs[i],
              })
            }
          />
        )}
      </ChartCard>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        {/* Spending vs budget */}
        <Panel
          title={m.hasBudgets ? "Spending vs budget" : "Spending vs your usual month"}
          subtitle={
            m.hasBudgets
              ? "Categories without a budget are compared with your usual month"
              : `No budgets set, so each category is compared with the average of the ${m.prevCount === 1 ? "month" : `${m.prevCount} months`} before`
          }
        >
          {m.categories.length === 0 ? (
            <Empty>No spending in {label}.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-2 text-left font-medium">Category</th>
                  <th className="hidden py-2 pl-3 text-right font-medium sm:table-cell">{m.hasBudgets ? "Budget" : "Usual"}</th>
                  <th className="py-2 pl-3 text-right font-medium">Spent</th>
                  <th className="py-2 pl-3 text-right font-medium">Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {m.categories.map((c) => {
                  const left = c.target !== null ? c.target - c.spent : null;
                  return (
                    <ClickRow
                      key={c.name}
                      label={`${c.name}: spent ${formatRM(c.spent)}. Show transactions`}
                      onClick={
                        c.txs.length
                          ? () => onDrill({ title: `${c.name} in ${label}`, subtitle: `${formatRM(c.spent)} across ${c.txs.length} purchases`, transactions: c.txs })
                          : undefined
                      }
                    >
                      <td className="w-full max-w-0 py-2 pr-2">
                        <span className="block truncate text-slate-200">{c.name}</span>
                        <Bar value={c.spent} max={c.target ?? 0} overIsBad />
                      </td>
                      <td className="hidden whitespace-nowrap py-2 pl-2 text-right tabular-nums text-slate-400 sm:table-cell">
                        {c.target !== null ? formatRM(c.target) : "—"}
                        {m.hasBudgets && c.budget === null && c.usual !== null && (
                          <span className="block text-[10px] uppercase tracking-wide text-slate-500">usual</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2 pl-2 text-right font-medium tabular-nums text-white">{formatRM(c.spent)}</td>
                      <td className={`whitespace-nowrap py-2 pl-2 text-right tabular-nums ${left !== null && left < 0 ? "text-rose-400" : "text-slate-300"}`}>
                        {left === null ? "—" : left < 0 ? `−${formatRM(-left)}` : formatRM(left)}
                      </td>
                    </ClickRow>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-white/10 text-sm font-semibold">
                <tr>
                  <td className="py-2">Total</td>
                  <td className="hidden py-2 text-right tabular-nums text-slate-300 sm:table-cell">
                    {formatRM(m.categories.reduce((s, c) => s + (c.target ?? 0), 0))}
                  </td>
                  <td className="py-2 text-right tabular-nums">{formatRM(m.categories.reduce((s, c) => s + c.spent, 0))}</td>
                  <td className="py-2" />
                </tr>
              </tfoot>
            </table>
          )}
          {m.refunds.length > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              Before {formatRM(sum(m.refunds))} of refunds, which the Spent tile takes off.
            </p>
          )}
        </Panel>

        {/* Income */}
        <Panel title="Income" subtitle="This month against your usual month">
          {m.incomeSources.length === 0 ? (
            <Empty>No income recorded in {label} yet.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-2 text-left font-medium">Source</th>
                  <th className="py-2 pl-3 text-right font-medium">Usual</th>
                  <th className="py-2 pl-3 text-right font-medium">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {m.incomeSources.map((s) => (
                  <ClickRow
                    key={s.name}
                    label={`${s.name}: ${formatRM(s.amount)}. Show transactions`}
                    onClick={() => onDrill({ title: `${s.name} in ${label}`, transactions: s.txs })}
                  >
                    <td className="w-full max-w-0 truncate py-2 pr-2 text-slate-200">{s.name}</td>
                    <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums text-slate-400">{s.usual !== null ? formatRM(s.usual) : "—"}</td>
                    <td className={`whitespace-nowrap py-2 pl-2 text-right font-medium tabular-nums ${s.amount > 0 ? "text-emerald-400" : "text-slate-400"}`}>
                      {formatRM(s.amount)}
                    </td>
                  </ClickRow>
                ))}
              </tbody>
              <tfoot className="border-t border-white/10 font-semibold">
                <tr>
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right tabular-nums text-slate-300">{m.usualIncome !== null ? formatRM(m.usualIncome) : "—"}</td>
                  <td className="py-2 text-right tabular-nums">{formatRM(m.income)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </Panel>

        {/* Bills */}
        <Panel title="Bills" subtitle="Payments that recur about once a month at a steady amount, found from the last 6 months">
          {m.bills.length === 0 ? (
            <Empty>No regular bills found before {label}.</Empty>
          ) : (
            <ul className="divide-y divide-white/5">
              {m.bills.map((b) => {
                const paid = sum(b.paid);
                const overdue = !b.paid.length && (!isCurrent || today > b.usualDay + 3);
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
                      className="flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left text-sm outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400"
                    >
                      <Check done={b.paid.length > 0} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-slate-200">{b.label}</span>
                        <span className="block truncate text-xs text-slate-500">{b.latest}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-medium tabular-nums text-white">
                          {formatRM(b.paid.length ? paid : b.usualAmount)}
                        </span>
                        <span className={`block text-xs ${b.paid.length ? "text-emerald-400" : overdue ? "text-amber-300" : "text-slate-400"}`}>
                          {b.paid.length
                            ? `Paid ${shortDate(b.paid[0].date)}`
                            : overdue
                              ? `Not seen (usually ${ordinal(b.usualDay)})`
                              : `Due around the ${ordinal(b.usualDay)}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Cards & loans */}
        <Panel title="Cards & loans" subtitle="Credit card payments this month, and money you've lent that hasn't come back">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 text-left font-medium">Credit card</th>
                <th className="hidden py-2 pl-3 text-right font-medium sm:table-cell">Spent</th>
                <th className="py-2 pl-3 text-right font-medium">Paid</th>
                <th className="py-2 pl-3 text-right font-medium" title="Owed on the card at the end of the month">
                  Owed
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {m.cards.map((c) => (
                <ClickRow
                  key={c.account.id}
                  label={`${c.account.name}: paid ${formatRM(c.paid)}. Show transactions`}
                  onClick={() => onDrill({ title: `${c.account.name} in ${label}`, transactions: c.txs })}
                >
                  <td className="w-full max-w-0 py-2 pr-2">
                    <span className="block truncate text-slate-200">{c.account.name}</span>
                    {c.payments[0] && <span className="block text-xs text-slate-500">Paid {shortDate(c.payments[0].date)}</span>}
                  </td>
                  <td className="hidden whitespace-nowrap py-2 pl-3 text-right tabular-nums text-slate-300 sm:table-cell">{formatRM(c.spent)}</td>
                  <td className={`whitespace-nowrap py-2 pl-3 text-right tabular-nums ${c.paid > 0 ? "text-emerald-400" : "text-slate-400"}`}>
                    {formatRM(c.paid)}
                  </td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right font-medium tabular-nums text-white">{formatRM(Math.max(c.owed, 0))}</td>
                </ClickRow>
              ))}
            </tbody>
          </table>

          <h3 className="mt-5 text-xs font-medium uppercase tracking-wide text-slate-400">Owed to you</h3>
          {m.loans.length === 0 ? (
            <Empty>No loans outstanding.</Empty>
          ) : (
            <table className="mt-1 w-full text-sm">
              <thead className="sr-only">
                <tr>
                  <th>Person</th>
                  <th>Lent</th>
                  <th>Repaid</th>
                  <th>Still owed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {m.loans.map((l) => (
                  <ClickRow
                    key={l.name}
                    label={`${l.name} owes ${formatRM(l.lent - l.repaid)}. Show transactions`}
                    onClick={() =>
                      onDrill({
                        title: `Loan to ${l.name}`,
                        subtitle: `Lent ${formatRM(l.lent)} · repaid ${formatRM(l.repaid)} · still owed ${formatRM(l.lent - l.repaid)}`,
                        transactions: l.txs,
                      })
                    }
                  >
                    <td className="w-full max-w-0 py-2 pr-2">
                      <span className="block truncate text-slate-200">{l.name}</span>
                      <span className="block text-xs text-slate-500">
                        Lent {formatRM(l.lent)}
                        {l.repaid > 0 ? ` · repaid ${formatRM(l.repaid)}` : ""}
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-2 pl-2 text-right font-medium tabular-nums text-white">{formatRM(l.lent - l.repaid)}</td>
                  </ClickRow>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Tile({
  label,
  value,
  sub,
  tone,
  toneSubOnly = false,
}: {
  label: string;
  value: string;
  sub?: ReactNode;
  tone?: "good" | "bad";
  toneSubOnly?: boolean;
}) {
  const toneClass = tone === "good" ? "text-emerald-400" : tone === "bad" ? "text-rose-400" : "";
  return (
    <div className="min-w-0 rounded-3xl border border-white/10 bg-white/5 p-4">
      <p className="truncate text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1.5 truncate text-lg font-semibold tabular-nums sm:text-xl ${toneSubOnly ? "" : toneClass}`}>{value}</p>
      {sub && <p className={`mt-0.5 text-xs ${toneSubOnly ? toneClass : "text-slate-400"}`}>{sub}</p>}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  caption,
  rows,
  progress,
  tone,
  onClick,
}: {
  title: string;
  value: string;
  caption: string;
  rows: [string, string][];
  progress?: { value: number; max: number; overIsBad?: boolean };
  tone?: "good" | "bad";
  onClick?: () => void;
}) {
  const body = (
    <>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{title}</p>
      <p className={`mt-2 text-3xl font-semibold tabular-nums ${tone === "bad" ? "text-rose-400" : "text-white"}`}>{value}</p>
      <p className="text-sm text-slate-400">{caption}</p>
      {progress && (
        <div className="mt-3">
          <Bar value={progress.value} max={progress.max} overIsBad={progress.overIsBad} thick />
        </div>
      )}
      <dl className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-sm">
        {rows.map(([k, v], i) => (
          <div key={k} className={`flex justify-between gap-3 ${i === rows.length - 1 ? "font-semibold text-white" : "text-slate-300"}`}>
            <dt className="min-w-0 truncate">{k}</dt>
            <dd className="shrink-0 tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </>
  );
  const className = "min-w-0 rounded-[2rem] border border-white/10 bg-white/5 p-5 text-left";
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`${className} outline-none transition hover:bg-white/[0.07] focus-visible:ring-1 focus-visible:ring-cyan-400`}
    >
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

// Progress against a target; past it the overflow shows in red when going over is bad.
function Bar({ value, max, overIsBad = false, thick = false }: { value: number; max: number; overIsBad?: boolean; thick?: boolean }) {
  if (!(max > 0)) return null;
  const pct = Math.min((value / max) * 100, 100);
  const over = value > max;
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      aria-label={`${Math.round((value / max) * 100)}% of ${formatRM(max)}`}
      className={`mt-1 block overflow-hidden rounded-full bg-white/10 ${thick ? "h-2" : "h-1.5"}`}
    >
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.max(pct, value > 0 ? 2 : 0)}%`, background: over && overIsBad ? COLORS.negative : COLORS.series1 }}
      />
    </span>
  );
}

function Check({ done }: { done: boolean }) {
  return (
    <span
      aria-label={done ? "Paid" : "Not paid yet"}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
        done ? "border-emerald-400 bg-emerald-400/15 text-emerald-300" : "border-white/20"
      }`}
    >
      {done && (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
      <h2 className="font-semibold text-white">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ClickRow({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) {
  if (!onClick) return <tr>{children}</tr>;
  return (
    <tr
      tabIndex={0}
      role="button"
      aria-label={label}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className="cursor-pointer outline-none hover:bg-white/5 focus-visible:bg-white/5"
    >
      {children}
    </tr>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-4 text-center text-sm text-slate-400">{children}</p>;
}
