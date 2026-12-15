"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { type Transaction } from "@/lib/api";
import { displayPayee } from "@/lib/finance";
import { formatMYR, hoursText, usePreferences } from "@/lib/preferences";

export type Drilldown = {
  title: string;
  subtitle?: string;
  transactions: Transaction[];
};

// Hours of work when that switch is on; a date uses the pay of its month.
function formatRM(value: number, date?: string) {
  return hoursText(value, date) ?? formatMYR(value);
}

function formatDate(date: string, long = false) {
  return new Date(date).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(long ? { weekday: "long" as const } : {}),
  });
}

const TYPE_LABEL: Record<Transaction["type"], string> = { INCOME: "Income", EXPENSE: "Expense", TRANSFER: "Transfer" };

function amountText(tx: Transaction) {
  const value = formatRM(Number(tx.amount), tx.date);
  return tx.type === "INCOME" ? `+${value}` : tx.type === "EXPENSE" ? `−${value}` : value;
}

function amountClass(tx: Transaction) {
  return tx.type === "INCOME" ? "text-emerald-400" : tx.type === "EXPENSE" ? "text-rose-400" : "text-slate-200";
}

// Pop-up listing the transactions behind a chart mark; click a row for its
// full details. Closes on Esc, backdrop click or the close button, and hands
// focus back to whatever opened it.
export default function TransactionsModal({ drill, onClose }: { drill: Drilldown; onClose: () => void }) {
  usePreferences();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [sort, setSort] = useState<"date" | "amount">("date");
  // A single transaction opens straight into its details.
  const [selected, setSelected] = useState<Transaction | null>(
    drill.transactions.length === 1 ? drill.transactions[0] : null
  );

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const sorted = useMemo(
    () =>
      [...drill.transactions].sort((a, b) =>
        sort === "date"
          ? new Date(b.date).getTime() - new Date(a.date).getTime()
          : Number(b.amount) - Number(a.amount)
      ),
    [drill.transactions, sort]
  );

  const totals = useMemo(() => {
    let moneyIn = 0;
    let moneyOut = 0;
    let transfers = 0;
    for (const tx of drill.transactions) {
      if (tx.type === "INCOME") moneyIn += Number(tx.amount);
      else if (tx.type === "EXPENSE") moneyOut += Number(tx.amount);
      else transfers += 1;
    }
    return { moneyIn, moneyOut, transfers };
  }, [drill.transactions]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-t-[2rem] border border-white/10 bg-slate-900 shadow-2xl sm:rounded-[2rem]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
          <div className="min-w-0">
            {selected && drill.transactions.length > 1 && (
              <button
                onClick={() => setSelected(null)}
                className="mb-1 text-xs text-cyan-300 hover:text-cyan-200"
              >
                ← Back to {drill.transactions.length} transactions
              </button>
            )}
            {/* A single-transaction drill opens straight into details; keep
                what was clicked visible as context. */}
            {selected && drill.transactions.length === 1 && drill.title !== displayPayee(selected) && (
              <p className="mb-1 text-xs text-slate-400">{drill.title}</p>
            )}
            <h2 id={titleId} className="truncate text-lg font-semibold text-white">
              {selected ? displayPayee(selected) || TYPE_LABEL[selected.type] : drill.title}
            </h2>
            {!selected && drill.subtitle && <p className="mt-0.5 text-sm text-slate-400">{drill.subtitle}</p>}
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-sm text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {selected ? (
          <TransactionDetails tx={selected} />
        ) : drill.transactions.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-400">No transactions here.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm">
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-300">
                <span>
                  {drill.transactions.length} transaction{drill.transactions.length === 1 ? "" : "s"}
                </span>
                {totals.moneyIn > 0 && (
                  <span>
                    In <span className="font-semibold text-emerald-400">{formatRM(totals.moneyIn)}</span>
                  </span>
                )}
                {totals.moneyOut > 0 && (
                  <span>
                    Out <span className="font-semibold text-rose-400">{formatRM(totals.moneyOut)}</span>
                  </span>
                )}
                {totals.transfers > 0 && <span className="text-slate-400">{totals.transfers} transfers</span>}
              </div>
              <div className="flex rounded-full border border-white/10 p-0.5 text-xs">
                {(["date", "amount"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSort(s)}
                    className={`rounded-full px-3 py-1 transition ${
                      sort === s ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {s === "date" ? "Newest" : "Largest"}
                  </button>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-white/5 overflow-y-auto px-3 pb-3">
              {sorted.map((tx) => (
                <li key={tx.id}>
                  <button
                    onClick={() => setSelected(tx)}
                    className="flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-left hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-none"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-white">{displayPayee(tx) || TYPE_LABEL[tx.type]}</span>
                      <span className="block truncate text-xs text-slate-400">
                        {formatDate(tx.date)} · {tx.account.name}
                        {tx.type === "TRANSFER" && tx.transferAccount ? ` → ${tx.transferAccount.name}` : ""}
                        {tx.category ? ` · ${tx.category.name}` : ""}
                      </span>
                    </span>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${amountClass(tx)}`}>{amountText(tx)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

function TransactionDetails({ tx }: { tx: Transaction }) {
  const rows: [string, string][] = [
    ["Date", formatDate(tx.date, true)],
    ["Type", TYPE_LABEL[tx.type]],
    ["Account", tx.account.name],
    ...(tx.type === "TRANSFER" && tx.transferAccount ? ([["To account", tx.transferAccount.name]] as [string, string][]) : []),
    ["Category", tx.category ? `${tx.category.icon ? `${tx.category.icon} ` : ""}${tx.category.name}` : "Uncategorized"],
    ...(tx.merchant ? ([["Merchant", tx.merchant]] as [string, string][]) : []),
    ...(tx.description ? ([["Description", tx.description]] as [string, string][]) : []),
    ["Currency", tx.currency],
    ...(tx.originalCurrency
      ? ([["Paid", `${tx.originalCurrency} ${Number(tx.originalAmount).toLocaleString("en-MY", { maximumFractionDigits: 2 })}`]] as [string, string][])
      : []),
    ...(tx.album ? ([["Album", tx.album.name]] as [string, string][]) : []),
    ...(tx.isPayback ? ([["Counts as", "Money coming back, off your spending"]] as [string, string][]) : []),
  ];

  return (
    <div className="overflow-y-auto px-6 py-5">
      <p className={`text-3xl font-semibold ${amountClass(tx)}`}>{amountText(tx)}</p>
      <dl className="mt-5 divide-y divide-white/5 rounded-2xl border border-white/10">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7rem_1fr] gap-3 px-4 py-2.5 text-sm">
            <dt className="text-slate-400">{label}</dt>
            <dd className="break-words text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
      <Link href={`/transactions?edit=${tx.id}`} className="mt-4 inline-block text-sm text-cyan-300 hover:text-cyan-200">
        Change its category, split it or edit it →
      </Link>
    </div>
  );
}
