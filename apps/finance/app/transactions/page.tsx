"use client";

import { useEffect, useState } from "react";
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
import AppNav from "@/app/components/AppNav";
import ExportMenu from "@/app/components/ExportMenu";

function formatMoney(amount: string, currency: string) {
  const value = Number(amount);
  return new Intl.NumberFormat("en-MY", { style: "currency", currency }).format(value);
}

const TYPE_LABELS: Record<Transaction["type"], string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
};

const selectClass =
  "rounded-xl border border-white/10 bg-slate-900 px-3 py-1.5 text-sm text-white outline-none focus:border-cyan-400 disabled:opacity-50";

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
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
          getTransactions(),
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

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />

        <div className="mb-8 mt-8 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Transactions</h1>
          <div className="flex items-center gap-3">
            <ExportMenu transactions={transactions} />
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
              {accounts.map((account) => (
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

            <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/5">
              {transactions.length === 0 ? (
                <p className="p-8 text-center text-slate-400">
                  No transactions yet. Add your first one to get started.
                </p>
              ) : (
                <>
                  {/* Phones: one card per transaction. */}
                  <ul className="divide-y divide-white/10 md:hidden">
                    {transactions.map((tx) => (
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
                        {transactions.map((tx) => {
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
                </>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
