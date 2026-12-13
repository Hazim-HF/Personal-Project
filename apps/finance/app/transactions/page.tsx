"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  getAccounts,
  getMe,
  getCategories,
  getTransactions,
  updateTransactionCategory,
  type Account,
  type Category,
  type Transaction,
} from "@/lib/api";
import { monthKey } from "@/lib/finance";
import AppNav from "@/app/components/AppNav";
import ExportMenu from "@/app/components/ExportMenu";

function formatMoney(amount: string | number, currency: string) {
  const value = Number(amount);
  return new Intl.NumberFormat("en-MY", { style: "currency", currency }).format(value);
}

const TYPE_LABELS: Record<Transaction["type"], string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Rows rendered at a time; "Show more" adds another batch.
const PAGE_SIZE = 100;

const selectClass =
  "rounded-xl border border-white/10 bg-slate-900 px-3 py-1.5 text-sm text-white outline-none focus:border-cyan-400 disabled:opacity-50";

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}

function Chip({
  active,
  onClick,
  children,
  small = false,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 whitespace-nowrap rounded-full border transition ${
        small ? "px-3 py-1 text-xs" : "px-3.5 py-1.5 text-sm"
      } ${
        active
          ? "border-cyan-400 bg-cyan-400 font-semibold text-slate-950"
          : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

export default function TransactionsPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  // Filters: a bank (and optionally one of its accounts), a year and a month.
  const [bank, setBank] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);

  async function changeCategory(tx: Transaction, categoryId: string | null) {
    setSavingId(tx.id);
    setRowError(null);
    try {
      const { transaction } = await updateTransactionCategory(tx.id, categoryId);
      setTransactions((prev) => prev.map((t) => (t.id === transaction.id ? transaction : t)));
    } catch (err) {
      setRowError({
        id: tx.id,
        message: err instanceof ApiError ? err.message : "Failed to update category",
      });
    } finally {
      setSavingId(null);
    }
  }

  const primaryText = (tx: Transaction) => tx.description || tx.merchant || tx.category?.name || tx.type;

  const amount = (tx: Transaction) => (
    <span
      className={`shrink-0 whitespace-nowrap font-semibold tabular-nums ${
        tx.type === "INCOME" ? "text-emerald-400" : tx.type === "EXPENSE" ? "text-rose-400" : "text-slate-200"
      }`}
    >
      {tx.type === "EXPENSE" ? "-" : tx.type === "INCOME" ? "+" : ""}
      {formatMoney(tx.amount, tx.currency)}
    </span>
  );

  // The category dropdown (transfers have none), with its saving/error state.
  const categoryControl = (tx: Transaction, className = "") => (
    <div className={className}>
      {tx.type === "TRANSFER" ? (
        <p className="text-slate-500">—</p>
      ) : (
        <select
          value={tx.category?.id ?? ""}
          disabled={savingId === tx.id}
          onChange={(e) => changeCategory(tx, e.target.value || null)}
          className={`${selectClass} max-w-full`}
          aria-label={`Category for ${primaryText(tx)}`}
        >
          <option value="">Uncategorized</option>
          {categories
            .filter((category) => category.type === tx.type)
            .map((category) => (
              <option key={category.id} value={category.id}>
                {category.icon ? `${category.icon} ` : ""}
                {category.name}
              </option>
            ))}
        </select>
      )}
      {savingId === tx.id && <p className="mt-1 text-xs text-slate-400">Saving…</p>}
      {rowError?.id === tx.id && <p className="mt-1 text-xs text-rose-400">{rowError.message}</p>}
    </div>
  );

  useEffect(() => {
    async function load() {
      try {
        await getMe();
        const [accountsRes, transactionsRes, categoriesRes] = await Promise.all([
          getAccounts(),
          getTransactions({ all: true }),
          getCategories(),
        ]);
        setAccounts(accountsRes.accounts);
        setTransactions(transactionsRes.transactions);
        setCategories(categoriesRes.categories);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load transactions");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  const view = useMemo(() => {
    // A bank is the account's institution (its credit cards included); accounts
    // without one stand on their own name.
    const bankById = new Map(accounts.map((a) => [a.id, a.institution?.trim() || a.name]));
    const bankOf = (acct: { id: string; name: string }) => bankById.get(acct.id) ?? acct.name;
    const sides = (tx: Transaction) => (tx.transferAccount ? [tx.account, tx.transferAccount] : [tx.account]);

    // Banks and their accounts, busiest first. A transfer counts for both sides.
    const bankCount = new Map<string, number>();
    const accountCount = new Map<string, { id: string; name: string; bank: string; count: number }>();
    for (const tx of transactions) {
      const seen = new Set<string>();
      for (const acct of sides(tx)) {
        const b = bankOf(acct);
        if (!seen.has(b)) bankCount.set(b, (bankCount.get(b) ?? 0) + 1);
        seen.add(b);
        const entry = accountCount.get(acct.id) ?? { id: acct.id, name: acct.name, bank: b, count: 0 };
        entry.count++;
        accountCount.set(acct.id, entry);
      }
    }
    const banks = [...bankCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const bankAccounts = bank ? [...accountCount.values()].filter((a) => a.bank === bank).sort((a, b) => b.count - a.count) : [];

    // The accounts in view: one account, a whole bank, or everything (null).
    const scopeIds = accountId ? new Set([accountId]) : bank ? new Set(bankAccounts.map((a) => a.id)) : null;
    const inScope = (tx: Transaction) => !scopeIds || sides(tx).some((acct) => scopeIds.has(acct.id));
    const scoped = transactions.filter(inScope);

    const years = [...new Set(transactions.map((tx) => monthKey(new Date(tx.date)).slice(0, 4)))].sort().reverse();
    const monthsWithData = new Set(
      scoped.map((tx) => monthKey(new Date(tx.date))).filter((k) => k.startsWith(`${year}-`)).map((k) => k.slice(5))
    );
    const filtered = scoped.filter((tx) => {
      if (!year) return true;
      const key = monthKey(new Date(tx.date));
      return month ? key === `${year}-${month}` : key.startsWith(`${year}-`);
    });

    // Money in / out of the accounts in view. With no bank picked that's income
    // vs spending; with one, transfers to or from outside it count too, and moves
    // between its own accounts don't.
    let moneyIn = 0;
    let moneyOut = 0;
    for (const tx of filtered) {
      const value = Number(tx.amount);
      const fromInside = !scopeIds || scopeIds.has(tx.account.id);
      if (tx.type === "TRANSFER") {
        if (!scopeIds || !tx.transferAccount) continue;
        const toInside = scopeIds.has(tx.transferAccount.id);
        if (fromInside && !toInside) moneyOut += value;
        else if (!fromInside && toInside) moneyIn += value;
      } else if (fromInside) {
        if (tx.type === "INCOME") moneyIn += value;
        else moneyOut += value;
      }
    }

    const balances = accounts.filter((a) => (accountId ? a.id === accountId : !bank || bankOf(a) === bank));
    return { banks, bankAccounts, years, monthsWithData, filtered, moneyIn, moneyOut, balances };
  }, [accounts, transactions, bank, accountId, year, month]);

  const shown = view.filtered.slice(0, visible);
  const filtering = Boolean(bank || year);
  const shortName = (name: string) =>
    bank && name.toLowerCase().startsWith(bank.toLowerCase()) ? name.slice(bank.length).replace(/^[\s-]+/, "") || name : name;

  function pickBank(next: string | null) {
    setBank(next);
    setAccountId(null);
    setVisible(PAGE_SIZE);
  }
  function pickAccount(next: string | null) {
    setAccountId(next);
    setVisible(PAGE_SIZE);
  }
  function pickYear(next: string) {
    setYear(next);
    setMonth("");
    setVisible(PAGE_SIZE);
  }
  function pickMonth(next: string) {
    setMonth(next);
    setVisible(PAGE_SIZE);
  }
  function clearFilters() {
    pickBank(null);
    pickYear("");
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />

        <div className="mb-8 mt-8 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Transactions</h1>
          <div className="flex items-center gap-3">
            <ExportMenu transactions={view.filtered} />
            <Link
              href="/transactions/new"
              className="rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:scale-[1.02]"
            >
              + Add Transaction
            </Link>
          </div>
        </div>

        {loading && <p className="text-slate-400">Loading...</p>}
        {error && <p className="text-rose-400">{error}</p>}

        {!loading && !error && (
          <>
            {/* Balances: a swipeable strip on phones, a grid on larger screens. */}
            <div className="-mx-4 mb-8 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0">
              {view.balances.map((account) => (
                <div
                  key={account.id}
                  className="w-44 shrink-0 snap-start rounded-3xl border border-white/10 bg-white/5 p-4 sm:w-auto"
                >
                  <p className="truncate text-xs uppercase tracking-wide text-slate-400" title={account.name}>
                    {account.name}
                  </p>
                  <p className="mt-2 text-lg font-semibold sm:text-xl">{formatMoney(account.balance, account.currency)}</p>
                </div>
              ))}
            </div>

            {/* Filters: bank chips, then that bank's accounts, then year / month. */}
            <section className="mb-4 space-y-3" aria-label="Filters">
              <div
                role="group"
                aria-label="Filter by bank"
                className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
              >
                <Chip active={!bank} onClick={() => pickBank(null)}>
                  All banks
                </Chip>
                {view.banks.map((b) => (
                  <Chip key={b.name} active={bank === b.name} onClick={() => pickBank(bank === b.name ? null : b.name)}>
                    {b.name}
                    <span className={`ml-1.5 tabular-nums ${bank === b.name ? "text-slate-800" : "text-slate-400"}`}>
                      {b.count}
                    </span>
                  </Chip>
                ))}
              </div>

              {view.bankAccounts.length > 1 && (
                <div
                  role="group"
                  aria-label={`Filter ${bank} by account`}
                  className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
                >
                  <Chip small active={!accountId} onClick={() => pickAccount(null)}>
                    All {bank} accounts
                  </Chip>
                  {view.bankAccounts.map((a) => (
                    <Chip small key={a.id} active={accountId === a.id} onClick={() => pickAccount(accountId === a.id ? null : a.id)}>
                      {shortName(a.name)}
                    </Chip>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <select value={year} onChange={(e) => pickYear(e.target.value)} className={selectClass} aria-label="Year">
                  <option value="">All years</option>
                  {view.years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <select
                  value={month}
                  onChange={(e) => pickMonth(e.target.value)}
                  disabled={!year}
                  className={selectClass}
                  aria-label="Month"
                  title={year ? undefined : "Pick a year first"}
                >
                  <option value="">All months</option>
                  {MONTHS.map((name, i) => {
                    const value = String(i + 1).padStart(2, "0");
                    return (
                      <option key={value} value={value} disabled={!view.monthsWithData.has(value)}>
                        {name}
                      </option>
                    );
                  })}
                </select>
                {filtering && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                  >
                    Clear filters
                  </button>
                )}
                <p className="ml-auto text-sm text-slate-400">
                  <span className="tabular-nums text-slate-200">{view.filtered.length.toLocaleString("en-MY")}</span>{" "}
                  {view.filtered.length === 1 ? "transaction" : "transactions"}
                  <span className="mx-2 text-slate-600">·</span>
                  In <span className="tabular-nums text-emerald-400">{formatMoney(view.moneyIn, "MYR")}</span>
                  <span className="mx-2 text-slate-600">·</span>
                  Out <span className="tabular-nums text-rose-400">{formatMoney(view.moneyOut, "MYR")}</span>
                </p>
              </div>
            </section>

            <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/5">
              {transactions.length === 0 ? (
                <p className="p-8 text-center text-slate-400">
                  No transactions yet. Add your first one to get started.
                </p>
              ) : view.filtered.length === 0 ? (
                <p className="p-8 text-center text-slate-400">No transactions match these filters.</p>
              ) : (
                <>
                  {/* Phones: one card per transaction. */}
                  <ul className="divide-y divide-white/10 md:hidden">
                    {shown.map((tx) => (
                      <li key={tx.id} className="px-4 py-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">{primaryText(tx)}</p>
                            <p className="truncate text-xs text-slate-400">
                              {formatDate(tx.date)} · {tx.account.name}
                              {tx.type === "TRANSFER" && tx.transferAccount ? ` → ${tx.transferAccount.name}` : ""}
                            </p>
                          </div>
                          {amount(tx)}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-xs uppercase tracking-wide text-slate-500">{TYPE_LABELS[tx.type]}</span>
                          {categoryControl(tx, "min-w-0 flex-1")}
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Larger screens: the full table. */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/10 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="px-6 py-3 text-right font-medium">Amount</th>
                          <th className="px-6 py-3 font-medium">Description</th>
                          <th className="px-6 py-3 font-medium">Type</th>
                          <th className="px-6 py-3 font-medium">Account</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {shown.map((tx) => {
                          const secondary = tx.description && tx.merchant ? tx.merchant : null;
                          return (
                            <tr key={tx.id} className="align-top">
                              <td className="px-6 py-4 text-right">{amount(tx)}</td>
                              <td className="px-6 py-4">
                                <p className="font-medium text-white">{primaryText(tx)}</p>
                                <p className="text-xs text-slate-400">
                                  {secondary ? `${secondary} · ` : ""}
                                  {formatDate(tx.date)}
                                </p>
                              </td>
                              <td className="px-6 py-4">
                                <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">{TYPE_LABELS[tx.type]}</p>
                                {categoryControl(tx)}
                              </td>
                              <td className="px-6 py-4 text-slate-300">
                                {tx.account.name}
                                {tx.type === "TRANSFER" && tx.transferAccount && (
                                  <span className="block text-xs text-slate-400">→ {tx.transferAccount.name}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {view.filtered.length > shown.length && (
                    <div className="border-t border-white/10 p-4 text-center">
                      <button
                        type="button"
                        onClick={() => setVisible((v) => v + PAGE_SIZE)}
                        className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200 hover:bg-white/10"
                      >
                        Show {Math.min(PAGE_SIZE, view.filtered.length - shown.length)} more
                        <span className="ml-1.5 text-slate-400">
                          ({(view.filtered.length - shown.length).toLocaleString("en-MY")} left)
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
