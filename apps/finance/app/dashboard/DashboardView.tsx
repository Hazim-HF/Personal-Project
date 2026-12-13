"use client";

import { useCallback, useMemo, useState } from "react";
import { type Account, type Budget, type SavingsGoal, type Transaction } from "@/lib/api";
import ExportMenu from "@/app/components/ExportMenu";
import {
  classifyExpense,
  displayPayee,
  isLockedSavings,
  isOwnTransfer,
  isRefund,
  merchantName,
  monthKey,
  monthLabel,
  monthsBetween,
} from "@/lib/finance";
import {
  AreaLineChart,
  BarList,
  CATEGORY_COLORS,
  COLORS,
  ChartCard,
  ColumnChart,
  Legend,
  REST_COLOR,
  formatRM,
} from "./charts";
import MonthView from "./MonthView";
import TransactionsModal, { type Drilldown } from "./TransactionsModal";

type Range = "6m" | "12m" | "ytd" | "all";

const RANGES: { id: Range; label: string; short: string }[] = [
  { id: "6m", label: "Last 6 months", short: "6M" },
  { id: "12m", label: "Last 12 months", short: "12M" },
  { id: "ytd", label: "This year", short: "YTD" },
  { id: "all", label: "All time", short: "All" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const SIZE_BINS = [
  { label: "< 10", max: 10 },
  { label: "10–25", max: 25 },
  { label: "25–50", max: 50 },
  { label: "50–100", max: 100 },
  { label: "100–250", max: 250 },
  { label: "250–500", max: 500 },
  { label: "500–1k", max: 1000 },
  { label: "1k+", max: Infinity },
];

type Group = { label: string; value: number; count: number; detail: string; txs: Transaction[] };

// A spending category (or the grey "everything else" group) with its colour
// and what it cost in each month of the selected range.
type CategoryGroup = Group & { color: string; isRest: boolean; monthly: number[] };

// The category you set, else one guessed from the merchant name (the same
// guesses the budget planner uses), else "Uncategorized".
const categoryOf = (tx: Transaction) => classifyExpense(tx).category ?? "Uncategorized";
const isGuessedCategory = (tx: Transaction) => !tx.category && classifyExpense(tx).category !== null;

// Share of a total as a short percentage: "24%", or "<1%" for a sliver.
function shareText(value: number, total: number) {
  if (total <= 0) return "0%";
  const pct = (value / total) * 100;
  return pct > 0 && pct < 1 ? "<1%" : `${pct.toFixed(0)}%`;
}

// Money entering and leaving one bank (or one bank's credit cards), per month
// of the selected range.
type BankFlow = {
  bank: string;
  // The institution, so a bank's credit card panel sits next to the bank's.
  group: string;
  isCard: boolean;
  moneyIn: number[];
  moneyOut: number[];
  txs: Transaction[][];
  totalIn: number;
  totalOut: number;
};

// Keeps the top n-1 groups and folds the rest into "Other (k)", which keeps
// the folded transactions so it can still be drilled into.
function topN(items: Group[], n: number): Group[] {
  const sorted = [...items].sort((a, b) => b.value - a.value);
  if (sorted.length <= n) return sorted;
  const rest = sorted.slice(n - 1);
  const txs = rest.flatMap((i) => i.txs);
  return [
    ...sorted.slice(0, n - 1),
    {
      label: `Other (${rest.length})`,
      value: rest.reduce((s, i) => s + i.value, 0),
      count: txs.length,
      detail: `${txs.length} transactions`,
      txs,
    },
  ];
}

function groupSum(txs: Transaction[], keyOf: (tx: Transaction) => string): Group[] {
  const map = new Map<string, Transaction[]>();
  for (const tx of txs) {
    const key = keyOf(tx);
    map.set(key, [...(map.get(key) ?? []), tx]);
  }
  return [...map.entries()].map(([label, group]) => ({
    label,
    value: group.reduce((s, tx) => s + Number(tx.amount), 0),
    count: group.length,
    detail: `${group.length} transaction${group.length === 1 ? "" : "s"}`,
    txs: group,
  }));
}

const tileClass = "rounded-3xl border border-white/10 bg-white/5 p-5";

export default function DashboardView({
  accounts,
  transactions,
  budgets = [],
  goals = null,
  onGoalsChange,
  ownerName = "",
}: {
  accounts: Account[];
  transactions: Transaction[];
  // Standing monthly budgets, for the month view.
  budgets?: Budget[];
  // Savings goals for the month view; null when they couldn't be loaded.
  goals?: SavingsGoal[] | null;
  onGoalsChange?: (goals: SavingsGoal[]) => void;
  // Used to spot transfers to your own accounts among payees.
  ownerName?: string;
}) {
  const ownerFirstName = ownerName.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
  // "month": one month at a glance, budget-planner style. "trends": months side by side.
  const [view, setView] = useState<"month" | "trends">("month");
  const [range, setRange] = useState<Range>("12m");
  const [includeLocked, setIncludeLocked] = useState(false);
  const [spendView, setSpendView] = useState<"merchant" | "category" | "account">("merchant");
  const [drill, setDrill] = useState<Drilldown | null>(null);
  // Category picked out in the category chart (hover / focus on its row).
  const [categoryHover, setCategoryHover] = useState<string | null>(null);

  // Each category keeps its colour whatever the range or toggle: the biggest
  // categories across all your spending get one each (slot order = stack
  // order), the rest share a grey.
  const categorySlots = useMemo(() => {
    const lifetime = groupSum(
      transactions.filter((tx) => tx.type === "EXPENSE" && !isOwnTransfer(tx, ownerFirstName)),
      categoryOf
    ).sort((a, b) => b.value - a.value);
    return new Map(lifetime.slice(0, CATEGORY_COLORS.length).map((g, i) => [g.label, i]));
  }, [transactions, ownerFirstName]);

  const analysis = useMemo(() => {
    const included = new Set(accounts.filter((a) => includeLocked || !isLockedSavings(a)).map((a) => a.id));
    const scoped = transactions.filter((tx) => included.has(tx.account.id));

    const nowKey = monthKey(new Date());
    const earliest = scoped.reduce((min, tx) => {
      const k = monthKey(new Date(tx.date));
      return k < min ? k : min;
    }, nowKey);
    const now = new Date();
    const startKey =
      range === "all"
        ? earliest
        : range === "ytd"
          ? `${now.getFullYear()}-01`
          : monthKey(new Date(now.getFullYear(), now.getMonth() - (range === "6m" ? 5 : 11), 1));
    const months = monthsBetween(startKey < earliest ? earliest : startKey, nowKey);
    const monthIndex = new Map(months.map((m, i) => [m, i]));

    const periodAll = scoped.filter((tx) => monthIndex.has(monthKey(new Date(tx.date))));
    // Money moved to/from your own accounts outside the tracker changes net
    // worth but is neither income nor spending.
    const ownTransfers = periodAll.filter((tx) => isOwnTransfer(tx, ownerFirstName));
    const inPeriod = periodAll.filter((tx) => !isOwnTransfer(tx, ownerFirstName));
    const expenses = inPeriod.filter((tx) => tx.type === "EXPENSE");
    // Refunds and reversals reduce spending rather than counting as income.
    const refunds = inPeriod.filter((tx) => tx.type === "INCOME" && isRefund(tx));
    const incomes = inPeriod.filter((tx) => tx.type === "INCOME" && !isRefund(tx));

    // Monthly income / spending (net of refunds) / net.
    const income = months.map(() => 0);
    const spending = months.map(() => 0);
    const slot = (tx: Transaction) => monthIndex.get(monthKey(new Date(tx.date)))!;
    for (const tx of incomes) income[slot(tx)] += Number(tx.amount);
    for (const tx of expenses) spending[slot(tx)] += Number(tx.amount);
    for (const tx of refunds) spending[slot(tx)] -= Number(tx.amount);
    const net = months.map((_, i) => income[i] - spending[i]);

    // The transactions behind each chart mark, for the click-through pop-up.
    const cashFlowTx = months.map(() => [] as Transaction[]);
    for (const tx of [...incomes, ...expenses, ...refunds]) cashFlowTx[slot(tx)].push(tx);
    const monthTx = months.map(() => [] as Transaction[]);
    for (const tx of transactions) {
      const i = monthIndex.get(monthKey(new Date(tx.date)));
      if (i !== undefined && (included.has(tx.account.id) || (tx.transferAccount && included.has(tx.transferAccount.id)))) {
        monthTx[i].push(tx);
      }
    }

    // Net worth at each month end, rebuilt backwards from today's balances by
    // undoing every transaction dated after that month.
    const balanceNow = accounts.filter((a) => included.has(a.id)).reduce((s, a) => s + Number(a.balance), 0);
    const effect = (tx: Transaction) => {
      const a = Number(tx.amount);
      if (tx.type === "INCOME") return included.has(tx.account.id) ? a : 0;
      if (tx.type === "EXPENSE") return included.has(tx.account.id) ? -a : 0;
      return (included.has(tx.account.id) ? -a : 0) + (tx.transferAccount && included.has(tx.transferAccount.id) ? a : 0);
    };
    const effectAfter = new Map<string, number>(); // per month key, effect of txs in that month
    for (const tx of transactions) {
      const k = monthKey(new Date(tx.date));
      effectAfter.set(k, (effectAfter.get(k) ?? 0) + effect(tx));
    }
    const futureKeys = [...effectAfter.keys()].sort();
    const netWorthAt = (keep: (k: string) => boolean) =>
      balanceNow - futureKeys.filter((k) => !keep(k)).reduce((s, k) => s + (effectAfter.get(k) ?? 0), 0);
    const netWorth = months.map((m) => netWorthAt((k) => k <= m));
    const netWorthAtStart = months.length ? netWorthAt((k) => k < months[0]) : balanceNow;

    const totalIncome = income.reduce((s, v) => s + v, 0);
    const totalSpending = spending.reduce((s, v) => s + v, 0);
    // Shares of spending are taken of gross purchases (before refunds).
    const grossSpending = expenses.reduce((s, tx) => s + Number(tx.amount), 0);

    // Breakdowns.
    const byMerchant = groupSum(expenses, (tx) => merchantName(tx, ownerFirstName));
    const byCategory = groupSum(expenses, categoryOf);
    const byAccount = groupSum(expenses, (tx) => tx.account.name);

    // Spending by category per month, gross of refunds like the other shares:
    // the coloured categories in slot order, then the rest as one grey group.
    const expenseTx = months.map(() => [] as Transaction[]);
    for (const tx of expenses) expenseTx[slot(tx)].push(tx);
    const guessedTx = expenses.filter(isGuessedCategory);
    const guessed = { count: guessedTx.length, amount: guessedTx.reduce((s, tx) => s + Number(tx.amount), 0) };
    const restCats = byCategory.filter((g) => !categorySlots.has(g.label));
    const restTxs = restCats.flatMap((g) => g.txs);
    const categoryGroups: CategoryGroup[] = [
      ...byCategory
        .filter((g) => categorySlots.has(g.label))
        .sort((a, b) => categorySlots.get(a.label)! - categorySlots.get(b.label)!)
        .map((g) => ({ ...g, color: CATEGORY_COLORS[categorySlots.get(g.label)!], isRest: false })),
      ...(restCats.length
        ? [
            {
              label: restCats.length === 1 ? restCats[0].label : `Everything else (${restCats.length})`,
              value: restCats.reduce((s, g) => s + g.value, 0),
              count: restTxs.length,
              detail: restCats.map((g) => g.label).join(", "),
              txs: restTxs,
              color: REST_COLOR,
              isRest: true,
            },
          ]
        : []),
    ].map((g) => {
      const monthly = months.map(() => 0);
      for (const tx of g.txs) monthly[slot(tx)] += Number(tx.amount);
      return { ...g, monthly };
    });
    const incomeBySource = groupSum(incomes, (tx) =>
      tx.category?.name === "Salary" && /kwsp|epf/i.test(tx.merchant ?? "") ? "Salary (KWSP contribution)" :
      tx.category?.name === "Salary" && /tabung haji/i.test(tx.description ?? "") ? "Salary (Tabung Haji)" :
      tx.category?.name ?? "Uncategorized"
    );

    const weekday = WEEKDAYS.map(() => 0);
    const weekdayCount = WEEKDAYS.map(() => 0);
    const weekdayTx = WEEKDAYS.map(() => [] as Transaction[]);
    for (const tx of expenses) {
      const d = (new Date(tx.date).getDay() + 6) % 7; // Monday = 0
      weekday[d] += Number(tx.amount);
      weekdayCount[d] += 1;
      weekdayTx[d].push(tx);
    }

    const sizeCount = SIZE_BINS.map(() => 0);
    const sizeTotal = SIZE_BINS.map(() => 0);
    const sizeTx = SIZE_BINS.map(() => [] as Transaction[]);
    for (const tx of expenses) {
      const a = Number(tx.amount);
      const bin = SIZE_BINS.findIndex((b) => a < b.max);
      sizeCount[bin] += 1;
      sizeTotal[bin] += a;
      sizeTx[bin].push(tx);
    }

    const largest = [...expenses].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 8);

    // Money in / out of each bank per month. Everything that crossed the bank's
    // edge counts: income, spending, and transfers to or from another bank.
    // Moves between two accounts at the same bank (e.g. AEON pots) cancel out,
    // so they're left out. A bank's credit cards get their own panel, so card
    // spending and the card payments from that bank's savings both show. Every
    // bank and e-wallet (Touch 'n Go) is shown, KWSP and Tabung Haji included,
    // whatever the "Include KWSP
    // & Tabung Haji" toggle says: this chart is for keeping an eye on each
    // bank, not for cash-flow totals.
    const panelOf = new Map(
      accounts.map((a) => {
        const group = a.institution?.trim() || a.name;
        const isCard = a.type === "CREDIT_CARD";
        return [a.id, { bank: isCard ? `${group} credit card` : group, group, isCard }];
      })
    );
    const bankOf = new Map([...panelOf].map(([id, p]) => [id, p.bank]));
    const moves: { bank: string; dir: "in" | "out"; i: number; tx: Transaction }[] = [];
    for (const tx of transactions) {
      const i = monthIndex.get(monthKey(new Date(tx.date)));
      if (i === undefined) continue;
      const from = bankOf.get(tx.account.id) ?? tx.account.name;
      if (tx.type === "TRANSFER") {
        if (!tx.transferAccount) continue;
        const to = bankOf.get(tx.transferAccount.id) ?? tx.transferAccount.name;
        if (from === to) continue;
        moves.push({ bank: from, dir: "out", i, tx }, { bank: to, dir: "in", i, tx });
      } else {
        moves.push({ bank: from, dir: tx.type === "INCOME" ? "in" : "out", i, tx });
      }
    }
    const panelByBank = new Map([...panelOf.values()].map((p) => [p.bank, p]));
    const flowMap = new Map<string, BankFlow>();
    for (const { bank, dir, i, tx } of moves) {
      const flow = flowMap.get(bank) ?? {
        bank,
        group: panelByBank.get(bank)?.group ?? bank,
        isCard: panelByBank.get(bank)?.isCard ?? false,
        moneyIn: months.map(() => 0),
        moneyOut: months.map(() => 0),
        txs: months.map(() => [] as Transaction[]),
        totalIn: 0,
        totalOut: 0,
      };
      flowMap.set(bank, flow);
      const amount = Number(tx.amount);
      if (dir === "in") {
        flow.moneyIn[i] += amount;
        flow.totalIn += amount;
      } else {
        flow.moneyOut[i] += amount;
        flow.totalOut += amount;
      }
      flow.txs[i].push(tx);
    }
    // Busiest institution first, each bank's own panel before its credit card.
    const groupVolume = new Map<string, number>();
    for (const f of flowMap.values()) {
      groupVolume.set(f.group, (groupVolume.get(f.group) ?? 0) + f.totalIn + f.totalOut);
    }
    const bankFlows = [...flowMap.values()].sort(
      (a, b) =>
        (groupVolume.get(b.group) ?? 0) - (groupVolume.get(a.group) ?? 0) ||
        a.group.localeCompare(b.group) ||
        Number(a.isCard) - Number(b.isCard)
    );

    const holdings = accounts
      .filter((a) => included.has(a.id) && Number(a.balance) > 0)
      .map((a) => ({
        label: a.name,
        value: Number(a.balance),
        // Everything that moved money in or out of this account this period.
        txs: transactions.filter(
          (tx) =>
            monthIndex.has(monthKey(new Date(tx.date))) &&
            (tx.account.id === a.id || tx.transferAccount?.id === a.id)
        ),
      }));
    const owed = accounts
      .filter((a) => included.has(a.id) && Number(a.balance) < 0)
      .reduce((s, a) => s + Math.abs(Number(a.balance)), 0);

    // Plain-language findings.
    const insights: string[] = [];
    if (months.length && totalSpending > 0) {
      const peak = spending.indexOf(Math.max(...spending));
      insights.push(`Your highest-spending month was ${monthLabel(months[peak])} at ${formatRM(spending[peak])}.`);
    }
    const topMerchant = [...byMerchant].sort((a, b) => b.value - a.value)[0];
    if (topMerchant && grossSpending > 0) {
      insights.push(
        `${topMerchant.label} is your biggest spend: ${formatRM(topMerchant.value)} (${((topMerchant.value / grossSpending) * 100).toFixed(0)}% of spending) across ${topMerchant.count} transaction${topMerchant.count === 1 ? "" : "s"}.`
      );
    }
    const topCategory = byCategory.filter((c) => c.label !== "Uncategorized").sort((a, b) => b.value - a.value)[0];
    if (topCategory && grossSpending > 0) {
      insights.push(
        `${topCategory.label} is your biggest spending category: ${formatRM(topCategory.value)} (${shareText(topCategory.value, grossSpending)} of spending).`
      );
    }
    const smallCount = sizeCount[0] + sizeCount[1];
    if (expenses.length > 0) {
      insights.push(
        `${((smallCount / expenses.length) * 100).toFixed(0)}% of your purchases are under RM25, but they add up to only ${formatRM(sizeTotal[0] + sizeTotal[1])}. Most money leaves in a few large payments.`
      );
    }
    // Categories you set yourself, not the guesses the category views fill in.
    const unset = expenses.filter((tx) => !tx.category).reduce((s, tx) => s + Number(tx.amount), 0);
    if (grossSpending > 0 && unset / grossSpending > 0.2) {
      insights.push(
        `${shareText(unset, grossSpending)} of spending has no category set, so the category views guess from merchant names. Categorize it on the Transactions page to make them exact.`
      );
    }
    const busiestDay = weekday.indexOf(Math.max(...weekday));
    if (totalSpending > 0) insights.push(`You spend the most on ${WEEKDAY_NAMES[busiestDay]}s.`);
    const ownOut = ownTransfers.filter((tx) => tx.type === "EXPENSE").reduce((s, tx) => s + Number(tx.amount), 0);
    const ownIn = ownTransfers.filter((tx) => tx.type === "INCOME").reduce((s, tx) => s + Number(tx.amount), 0);
    if (ownOut + ownIn > 0) {
      insights.push(
        `${formatRM(ownOut)} sent to and ${formatRM(ownIn)} received from your own accounts outside the tracker are left out of income and spending.`
      );
    }

    return {
      months,
      income,
      spending,
      net,
      netWorth,
      totals: {
        income: totalIncome,
        spending: totalSpending,
        net: totalIncome - totalSpending,
        rate: totalIncome > 0 ? (totalIncome - totalSpending) / totalIncome : 0,
        avgSpending: months.length ? totalSpending / months.length : 0,
        netWorthNow: balanceNow,
        netWorthChange: balanceNow - netWorthAtStart,
      },
      byMerchant,
      byCategory,
      byAccount,
      categoryGroups,
      expenseTx,
      guessed,
      grossSpending,
      incomeBySource,
      weekday,
      weekdayCount,
      weekdayTx,
      sizeCount,
      sizeTotal,
      sizeTx,
      cashFlowTx,
      monthTx,
      largest,
      bankFlows,
      holdings,
      owed,
      insights,
      expenseCount: expenses.length,
    };
  }, [accounts, transactions, range, includeLocked, ownerFirstName, categorySlots]);

  const monthLabels = analysis.months.map(monthLabel);
  const rangeLabel = RANGES.find((r) => r.id === range)!.label.toLowerCase();
  const topIncome = topN(analysis.incomeBySource, 8);
  const holdingsSorted = [...analysis.holdings].sort((a, b) => b.value - a.value);
  const closeDrill = useCallback(() => setDrill(null), []);
  const spendItems =
    spendView === "merchant" ? analysis.byMerchant : spendView === "category" ? analysis.byCategory : analysis.byAccount;
  const topSpend = topN(spendItems, 10);
  // Category list: biggest first, the grey group last.
  const categoryRanked = [...analysis.categoryGroups].sort(
    (a, b) => Number(a.isRest) - Number(b.isRest) || b.value - a.value
  );
  const categoryMax = Math.max(...analysis.categoryGroups.map((g) => g.value), 0);
  const categoryMonthSummary = (i: number) => {
    const total = analysis.categoryGroups.reduce((s, g) => s + g.monthly[i], 0);
    const biggest = [...analysis.categoryGroups]
      .filter((g) => g.monthly[i] > 0)
      .sort((a, b) => b.monthly[i] - a.monthly[i])
      .slice(0, 3)
      .map((g) => `${g.label} ${formatRM(g.monthly[i])}`);
    return `${formatRM(total)} in purchases${biggest.length ? ` · biggest: ${biggest.join(", ")}` : ""}`;
  };

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">Exploring {transactions.length.toLocaleString()} transactions</p>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
        </div>
        <ExportMenu transactions={transactions} />
      </div>

      <div role="tablist" aria-label="Dashboard view" className="mt-6 inline-flex rounded-full border border-white/10 bg-white/5 p-1 text-sm">
        {(
          [
            ["month", "This month"],
            ["trends", "Trends"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`rounded-full px-5 py-1.5 transition ${
              view === id ? "bg-cyan-400 font-medium text-slate-950" : "text-slate-300 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "month" ? (
        <MonthView
          accounts={accounts}
          transactions={transactions}
          budgets={budgets}
          goals={goals}
          onGoalsChange={onGoalsChange}
          ownerFirstName={ownerFirstName}
          onDrill={setDrill}
        />
      ) : (
      <>
      {/* One filter row; it scopes everything below. */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-white/10 bg-white/5 p-1 text-sm">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              aria-label={r.label}
              aria-pressed={range === r.id}
              className={`rounded-full px-4 py-1.5 transition ${
                range === r.id ? "bg-white font-medium text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              <span className="sm:hidden">{r.short}</span>
              <span className="hidden sm:inline">{r.label}</span>
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={includeLocked}
            onChange={(e) => setIncludeLocked(e.target.checked)}
            className="accent-cyan-400"
          />
          Include KWSP &amp; Tabung Haji
        </label>
        <span className="text-xs text-slate-400">Tip: click any bar or point to see its transactions</span>
      </div>

      {/* KPI row */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={tileClass}>
          <p className="text-xs uppercase tracking-wide text-slate-400">Net worth</p>
          <p className="mt-2 text-3xl font-semibold">{formatRM(analysis.totals.netWorthNow)}</p>
          <p className={`mt-1 text-xs ${analysis.totals.netWorthChange >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {analysis.totals.netWorthChange >= 0 ? "▲" : "▼"} {formatRM(Math.abs(analysis.totals.netWorthChange))} this period
          </p>
        </div>
        <div className={tileClass}>
          <p className="text-xs uppercase tracking-wide text-slate-400">Income</p>
          <p className="mt-2 text-2xl font-semibold">{formatRM(analysis.totals.income)}</p>
          <p className="mt-1 text-xs text-slate-400">
            {formatRM(analysis.months.length ? analysis.totals.income / analysis.months.length : 0)} / month avg
          </p>
        </div>
        <div className={tileClass}>
          <p className="text-xs uppercase tracking-wide text-slate-400">Spending</p>
          <p className="mt-2 text-2xl font-semibold">{formatRM(analysis.totals.spending)}</p>
          <p className="mt-1 text-xs text-slate-400">
            {formatRM(analysis.totals.avgSpending)} / month avg · {analysis.expenseCount} purchases
          </p>
        </div>
        <div className={tileClass}>
          <p className="text-xs uppercase tracking-wide text-slate-400">Savings rate</p>
          <p className="mt-2 text-2xl font-semibold">{(analysis.totals.rate * 100).toFixed(0)}%</p>
          <p className={`mt-1 text-xs ${analysis.totals.net >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {analysis.totals.net >= 0 ? "Saved " : "Overspent "}
            {formatRM(Math.abs(analysis.totals.net))}
          </p>
        </div>
      </div>

      {analysis.insights.length > 0 && (
        <section className="mt-6 rounded-[2rem] border border-cyan-400/20 bg-cyan-400/5 p-6">
          <h2 className="mb-3 font-semibold">What stands out</h2>
          <ul className="space-y-1.5 text-sm text-slate-300">
            {analysis.insights.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-cyan-300">•</span>
                {line}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <ChartCard
          title="Net worth over time"
          subtitle="Balance across accounts at each month end, minus card debt"
          table={{
            columns: ["Month", "Net worth"],
            rows: analysis.months.map((m, i) => [monthLabel(m), formatRM(analysis.netWorth[i])]),
          }}
        >
          <AreaLineChart
            name="Net worth"
            points={analysis.months.map((m, i) => ({ label: monthLabel(m), value: analysis.netWorth[i] }))}
            onSelect={(i) =>
              setDrill({
                title: `Everything that moved your money in ${monthLabel(analysis.months[i])}`,
                subtitle: `Net worth at month end: ${formatRM(analysis.netWorth[i])} · includes transfers between your accounts`,
                transactions: analysis.monthTx[i],
              })
            }
          />
        </ChartCard>

        <ChartCard
          title="Income vs spending"
          subtitle="Per month; transfers between your own accounts are excluded"
          legend={
            <Legend
              items={[
                { label: "Income", color: COLORS.series1 },
                { label: "Spending", color: COLORS.series2 },
              ]}
            />
          }
          table={{
            columns: ["Month", "Income", "Spending"],
            rows: analysis.months.map((m, i) => [monthLabel(m), formatRM(analysis.income[i]), formatRM(analysis.spending[i])]),
          }}
        >
          <ColumnChart
            categories={monthLabels}
            series={[
              { name: "Income", color: COLORS.series1, values: analysis.income },
              { name: "Spending", color: COLORS.series2, values: analysis.spending },
            ]}
            onSelect={(i) =>
              setDrill({
                title: `Income & spending in ${monthLabel(analysis.months[i])}`,
                subtitle: `Income ${formatRM(analysis.income[i])} · spending ${formatRM(analysis.spending[i])} (after refunds)`,
                transactions: analysis.cashFlowTx[i],
              })
            }
          />
        </ChartCard>

        <ChartCard
          className="lg:col-span-2"
          title="Spending by category"
          subtitle="Purchases before refunds · point at a category to pick it out by month, click for its transactions"
          table={{
            columns: ["Category", "Spent", "Share", "Per month", "Purchases"],
            rows: [...analysis.byCategory]
              .sort((a, b) => b.value - a.value)
              .map((c) => [
                c.label,
                formatRM(c.value),
                shareText(c.value, analysis.grossSpending),
                formatRM(c.value / analysis.months.length),
                c.count,
              ]),
          }}
        >
          {categoryRanked.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No spending in this period.</p>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-center">
              {/* Ranked list; its swatches are the chart's legend. */}
              <ul className="space-y-0.5" onMouseLeave={() => setCategoryHover(null)}>
                {categoryRanked.map((g) => {
                  const share = shareText(g.value, analysis.grossSpending);
                  return (
                    <li key={g.label}>
                      <button
                        type="button"
                        onClick={() =>
                          setDrill({
                            title: `Spending: ${g.label}`,
                            subtitle: `${formatRM(g.value)} across ${g.count} purchase${g.count === 1 ? "" : "s"} · ${share} of spending · ${rangeLabel}${g.isRest && g.detail ? ` · ${g.detail}` : ""}`,
                            transactions: g.txs,
                          })
                        }
                        onMouseEnter={() => setCategoryHover(g.label)}
                        onFocus={() => setCategoryHover(g.label)}
                        onBlur={() => setCategoryHover(null)}
                        aria-label={`${g.label}: ${formatRM(g.value)}, ${share} of spending. Show transactions`}
                        title={g.isRest ? g.detail : undefined}
                        className="block w-full rounded-lg px-2 py-1.5 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-cyan-400"
                      >
                        <span className="flex items-center gap-2 text-sm">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: g.color }} />
                          <span className="min-w-0 flex-1 truncate text-slate-200">{g.label}</span>
                          <span className="shrink-0 font-medium tabular-nums text-white">{formatRM(g.value)}</span>
                          <span className="w-9 shrink-0 text-right text-xs tabular-nums text-slate-400">{share}</span>
                        </span>
                        <span className="ml-[1.125rem] mt-1 block h-1.5 overflow-hidden rounded-full bg-white/5">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${categoryMax > 0 ? Math.max((g.value / categoryMax) * 100, 1) : 0}%`,
                              background: g.color,
                            }}
                          />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <ColumnChart
                categories={monthLabels}
                series={analysis.categoryGroups.map((g) => ({ name: g.label, color: g.color, values: g.monthly }))}
                stacked
                highlight={categoryHover}
                height={300}
                onSelect={(i) =>
                  setDrill({
                    title: `Spending by category in ${monthLabel(analysis.months[i])}`,
                    subtitle: categoryMonthSummary(i),
                    transactions: analysis.expenseTx[i],
                  })
                }
              />
            </div>
          )}
          {analysis.guessed.count > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              {`${analysis.guessed.count.toLocaleString()} of ${analysis.expenseCount.toLocaleString()} purchases (${formatRM(analysis.guessed.amount)}, ${shareText(analysis.guessed.amount, analysis.grossSpending)} of spending) have no category set, so their category is guessed from the merchant name. Set categories on the Transactions page to correct them.`}
            </p>
          )}
        </ChartCard>

        <ChartCard
          className="lg:col-span-2"
          title="Money in & out by bank"
          subtitle="Every bank, credit card and e-wallet, KWSP and Tabung Haji included · each on its own scale · card payments and transfers count, moves between accounts in one panel don't"
          legend={
            <Legend
              items={[
                { label: "Money in", color: COLORS.series1 },
                { label: "Money out", color: COLORS.series2 },
              ]}
            />
          }
          table={{
            columns: ["Bank", "Month", "Money in", "Money out", "Net"],
            rows: analysis.bankFlows.flatMap((f) =>
              analysis.months.flatMap((m, i) =>
                f.txs[i].length
                  ? [[f.bank, monthLabel(m), formatRM(f.moneyIn[i]), formatRM(f.moneyOut[i]), formatRM(f.moneyIn[i] - f.moneyOut[i])]]
                  : []
              )
            ),
          }}
        >
          {analysis.bankFlows.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Nothing in this period.</p>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-6 md:grid-cols-2">
              {analysis.bankFlows.map((flow) => (
                <div key={flow.bank} className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
                    <h3 className="text-sm font-medium text-white">{flow.bank}</h3>
                    <p className="text-xs tabular-nums text-slate-400">
                      In {formatRM(flow.totalIn)} · Out {formatRM(flow.totalOut)}
                    </p>
                  </div>
                  <ColumnChart
                    categories={monthLabels}
                    series={[
                      { name: "Money in", color: COLORS.series1, values: flow.moneyIn },
                      { name: "Money out", color: COLORS.series2, values: flow.moneyOut },
                    ]}
                    height={190}
                    onSelect={(i) =>
                      setDrill({
                        title: `${flow.bank} in ${monthLabel(analysis.months[i])}`,
                        subtitle: `Money in ${formatRM(flow.moneyIn[i])} · money out ${formatRM(flow.moneyOut[i])} · moves within ${flow.bank} left out`,
                        transactions: flow.txs[i],
                      })
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Monthly net cash flow"
          subtitle="Income minus spending: blue means you saved, red means you overspent"
          legend={
            <Legend
              items={[
                { label: "Saved", color: COLORS.positive },
                { label: "Overspent", color: COLORS.negative },
              ]}
            />
          }
          table={{
            columns: ["Month", "Net"],
            rows: analysis.months.map((m, i) => [monthLabel(m), formatRM(analysis.net[i])]),
          }}
        >
          <ColumnChart
            categories={monthLabels}
            series={[{ name: "Net", color: COLORS.positive, values: analysis.net }]}
            colorForValue={(v) => (v >= 0 ? COLORS.positive : COLORS.negative)}
            labelExtremes
            onSelect={(i) =>
              setDrill({
                title: `Cash flow in ${monthLabel(analysis.months[i])}`,
                subtitle: `${analysis.net[i] >= 0 ? "Saved" : "Overspent by"} ${formatRM(Math.abs(analysis.net[i]))}`,
                transactions: analysis.cashFlowTx[i],
              })
            }
          />
        </ChartCard>

        <ChartCard
          title="Where the money goes"
          subtitle={`Top spending by ${spendView}`}
          actions={
            <select
              value={spendView}
              onChange={(e) => setSpendView(e.target.value as typeof spendView)}
              className="rounded-full border border-white/10 bg-slate-900 px-3 py-1 text-xs text-slate-200 outline-none"
              aria-label="Group spending by"
            >
              <option value="merchant">By merchant</option>
              <option value="category">By category</option>
              <option value="account">By account</option>
            </select>
          }
          table={{
            columns: [spendView[0].toUpperCase() + spendView.slice(1), "Spent", "Transactions"],
            rows: [...spendItems].sort((a, b) => b.value - a.value).map((s) => [s.label, formatRM(s.value), s.count]),
          }}
        >
          <BarList
            items={topSpend}
            onSelect={(i) =>
              setDrill({
                title: `Spending: ${topSpend[i].label}`,
                subtitle: `${formatRM(topSpend[i].value)} across ${topSpend[i].count} transactions · ${rangeLabel}`,
                transactions: topSpend[i].txs,
              })
            }
          />
        </ChartCard>

        <ChartCard
          title="Spending by day of week"
          subtitle="Total spent on each weekday"
          table={{
            columns: ["Day", "Spent", "Purchases"],
            rows: WEEKDAYS.map((d, i) => [d, formatRM(analysis.weekday[i]), analysis.weekdayCount[i]]),
          }}
        >
          <ColumnChart
            categories={WEEKDAYS}
            series={[{ name: "Spent", color: COLORS.series1, values: analysis.weekday }]}
            height={220}
            labelExtremes
            onSelect={(i) =>
              setDrill({
                title: `Spending on ${WEEKDAY_NAMES[i]}s`,
                subtitle: `${formatRM(analysis.weekday[i])} across ${analysis.weekdayCount[i]} purchases · ${rangeLabel}`,
                transactions: analysis.weekdayTx[i],
              })
            }
          />
        </ChartCard>

        <ChartCard
          title="Purchase size distribution"
          subtitle="How many purchases fall in each amount range (RM)"
          table={{
            columns: ["Amount (RM)", "Purchases", "Total"],
            rows: SIZE_BINS.map((b, i) => [b.label, analysis.sizeCount[i], formatRM(analysis.sizeTotal[i])]),
          }}
        >
          <ColumnChart
            categories={SIZE_BINS.map((b) => b.label)}
            series={[{ name: "Purchases", color: COLORS.series1, values: analysis.sizeCount }]}
            height={220}
            format={(v) => `${v} purchase${v === 1 ? "" : "s"}`}
            axisFormat={(v) => v.toLocaleString()}
            labelExtremes
            onSelect={(i) =>
              setDrill({
                title: `Purchases of RM ${SIZE_BINS[i].label}`,
                subtitle: `${analysis.sizeCount[i]} purchases totalling ${formatRM(analysis.sizeTotal[i])} · ${rangeLabel}`,
                transactions: analysis.sizeTx[i],
              })
            }
          />
        </ChartCard>

        <ChartCard
          title="Income sources"
          subtitle="Where your income came from this period"
          table={{
            columns: ["Source", "Income", "Transactions"],
            rows: [...analysis.incomeBySource].sort((a, b) => b.value - a.value).map((s) => [s.label, formatRM(s.value), s.count]),
          }}
        >
          <BarList
            items={topIncome}
            onSelect={(i) =>
              setDrill({
                title: `Income: ${topIncome[i].label}`,
                subtitle: `${formatRM(topIncome[i].value)} across ${topIncome[i].count} transactions · ${rangeLabel}`,
                transactions: topIncome[i].txs,
              })
            }
          />
        </ChartCard>

        <ChartCard
          title="Where your money sits"
          subtitle={`Positive balances by account${analysis.owed > 0 ? ` · ${formatRM(analysis.owed)} owed on cards` : ""}`}
          table={{
            columns: ["Account", "Balance"],
            rows: [...analysis.holdings].sort((a, b) => b.value - a.value).map((h) => [h.label, formatRM(h.value)]),
          }}
        >
          <BarList
            wideLabels
            items={holdingsSorted}
            onSelect={(i) =>
              setDrill({
                title: holdingsSorted[i].label,
                subtitle: `Balance ${formatRM(holdingsSorted[i].value)} · money in and out of this account · ${rangeLabel}`,
                transactions: holdingsSorted[i].txs,
              })
            }
          />
        </ChartCard>
      </div>

      <section className="mt-6 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
        <h2 className="mb-4 font-semibold">Largest expenses this period</h2>
        {analysis.largest.length === 0 ? (
          <p className="text-sm text-slate-400">No expenses in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            {/* Fixed layout on phones so long descriptions truncate instead of widening the table. */}
            <table className="w-full table-fixed text-left text-sm md:table-auto">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="hidden py-2 pr-3 font-medium md:table-cell">Date</th>
                  <th className="py-2 pr-3 font-medium">Merchant / description</th>
                  <th className="hidden py-2 pr-3 font-medium md:table-cell">Account</th>
                  <th className="w-28 py-2 text-right font-medium md:w-auto">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {analysis.largest.map((tx) => (
                  <tr
                    key={tx.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Details for ${displayPayee(tx)}, ${formatRM(Number(tx.amount))}`}
                    onClick={() => setDrill({ title: displayPayee(tx), transactions: [tx] })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setDrill({ title: displayPayee(tx), transactions: [tx] });
                      }
                    }}
                    className="cursor-pointer outline-none hover:bg-white/5 focus-visible:bg-white/5"
                  >
                    <td className="hidden py-2.5 pr-3 text-slate-400 md:table-cell">
                      {new Date(tx.date).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200">
                      <span className="line-clamp-2 break-words">{displayPayee(tx)}</span>
                      {tx.description && displayPayee(tx) !== tx.description && (
                        <span className="block truncate text-xs text-slate-400">{tx.description}</span>
                      )}
                      {/* Phones: date and account under the payee. */}
                      <span className="block truncate text-xs text-slate-500 md:hidden">
                        {new Date(tx.date).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })} · {tx.account.name}
                      </span>
                    </td>
                    <td className="hidden py-2.5 pr-3 text-slate-300 md:table-cell">{tx.account.name}</td>
                    <td className="whitespace-nowrap py-2.5 text-right align-top font-semibold tabular-nums">{formatRM(Number(tx.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      </>
      )}

      {drill && <TransactionsModal drill={drill} onClose={closeDrill} />}
    </>
  );
}
