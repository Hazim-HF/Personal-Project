"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  getAccounts,
  getMe,
  getCategories,
  getMoney,
  getTransactions,
  updateTransaction,
  updateTransactionCategory,
  type Account,
  type Album,
  type Category,
  type Feeling,
  type OwedShare,
  type Transaction,
} from "@/lib/api";
import { monthKey } from "@/lib/finance";
import { REST_SLOT_COLOR, categoryColors, categoryOf } from "@/lib/insights";
import AppNav from "@/app/components/AppNav";
import ExportMenu from "@/app/components/ExportMenu";
import Donut from "@/app/components/Donut";
import { FEELINGS } from "@/app/components/ui";
import { hoursText, usePreferences } from "@/lib/preferences";
import BulkBar from "./BulkBar";
import TransactionEditor from "./TransactionEditor";

// `date` picks the pay rate when amounts are shown in hours of work.
function formatMoney(amount: string | number, currency: string, date?: string) {
  const value = Number(amount);
  const hours = currency === "MYR" ? hoursText(value, date) : null;
  return hours ?? new Intl.NumberFormat("en-MY", { style: "currency", currency }).format(value);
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
// Categories named in the "Where it went" legend before "N more".
const LEGEND_TOP = 3;

// Narrows the list to rows marked one way or another.
const MARKS: { id: string; label: string; test: (tx: Transaction) => boolean }[] = [
  ...FEELINGS.map((f) => ({ id: f.id, label: `${f.face} ${f.label}`, test: (tx: Transaction) => tx.feeling === f.id })),
  { id: "UNRATED", label: "No feeling yet", test: (tx) => tx.type === "EXPENSE" && !tx.feeling },
  { id: "OPEN", label: "Waiting to be paid back", test: (tx) => (tx.owedShares ?? []).some((o) => !o.settledAt) },
  { id: "SHARED", label: "Split or claimed", test: (tx) => (tx.owedShares ?? []).length > 0 },
  { id: "PAYBACK", label: "Money that came back", test: (tx) => Boolean(tx.isPayback) },
  { id: "FOREIGN", label: "Paid in another currency", test: (tx) => Boolean(tx.originalCurrency) },
];

const selectClass =
  "rounded-xl border border-white/10 bg-slate-900 px-3 py-1.5 text-sm text-white outline-none focus:border-cyan-400 disabled:opacity-50";

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}

function formatTime(date: string) {
  const d = new Date(date);
  // Statement imports carry a date only (midnight); don't show a fake time.
  if (d.getHours() === 0 && d.getMinutes() === 0) return null;
  return d.toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });
}

// Local calendar day, "YYYY-MM-DD".
function dayKey(date: string | Date) {
  const d = new Date(date);
  return `${monthKey(d)}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayHeading(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d)
    .toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .toUpperCase();
}

// Money in minus money out for a set of rows; transfers move money between
// your own accounts, so they don't count.
function netOf(txs: Transaction[]) {
  return txs.reduce((s, tx) => s + (tx.type === "INCOME" ? 1 : tx.type === "EXPENSE" ? -1 : 0) * Number(tx.amount), 0);
}

function signed(value: number) {
  const text = formatMoney(Math.abs(value), "MYR");
  return value > 0.005 ? `+${text}` : value < -0.005 ? `-${text}` : text;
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

// Small round icon for a row: the category's emoji, or a symbol for its type.
function RowIcon({ tx }: { tx: Transaction }) {
  const glyph = tx.category?.icon || (tx.type === "TRANSFER" ? "⇄" : tx.type === "INCOME" ? "↓" : "•");
  return (
    <span
      aria-hidden
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-base text-slate-300"
    >
      {glyph}
    </span>
  );
}

export default function TransactionsPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [ownerFirstName, setOwnerFirstName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  // Filters: a bank (and optionally one of its accounts), a year and a month,
  // then search text, a category (from "Where it went") and a day (from the
  // calendar), which only narrow the list.
  const [bank, setBank] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [showCalendar, setShowCalendar] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [legendHover, setLegendHover] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [mark, setMark] = useState("");
  const [album, setAlbum] = useState("");

  const [albums, setAlbums] = useState<Album[]>([]);
  const [shares, setShares] = useState<OwedShare[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Ticking rows to change many at once; null when not selecting.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  usePreferences();

  const editing = transactions.find((tx) => tx.id === editingId) ?? null;
  const replaceRows = (rows: Transaction[]) =>
    setTransactions((prev) =>
      prev.map((t) => rows.find((r) => r.id === t.id) ?? t).sort((a, b) => b.date.localeCompare(a.date))
    );
  const refreshBalances = () =>
    getAccounts()
      .then((res) => setAccounts(res.accounts))
      .catch(() => {});

  // Taps through the faces: worth it, so-so, regret it, none.
  async function nextFeeling(tx: Transaction) {
    const order: (Feeling | null)[] = [null, "GOOD", "OKAY", "REGRET"];
    const feeling = order[(order.indexOf(tx.feeling ?? null) + 1) % order.length];
    setRowError(null);
    setTransactions((prev) => prev.map((t) => (t.id === tx.id ? { ...t, feeling } : t)));
    try {
      await updateTransaction(tx.id, { feeling });
    } catch (err) {
      setTransactions((prev) => prev.map((t) => (t.id === tx.id ? { ...t, feeling: tx.feeling ?? null } : t)));
      setRowError({ id: tx.id, message: err instanceof ApiError ? err.message : "Couldn't save how it felt" });
    }
  }

  function toggleRows(ids: string[], on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev ?? []);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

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
      {formatMoney(tx.amount, tx.currency, tx.date)}
    </span>
  );

  const checkbox = (tx: Transaction) => (
    <input
      type="checkbox"
      checked={picked?.has(tx.id) ?? false}
      onChange={(e) => toggleRows([tx.id], e.target.checked)}
      aria-label={`Select ${primaryText(tx)}`}
      className="h-5 w-5 shrink-0 accent-cyan-400"
    />
  );

  // The payee opens the editor.
  const nameButton = (tx: Transaction, className = "") => (
    <button
      type="button"
      onClick={() => setEditingId(tx.id)}
      aria-label={`Edit ${primaryText(tx)}`}
      className={`text-left font-medium text-white underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none ${className}`}
    >
      {primaryText(tx)}
    </button>
  );

  const face = (tx: Transaction) => {
    if (tx.type !== "EXPENSE") return null;
    const f = FEELINGS.find((x) => x.id === tx.feeling);
    return (
      <button
        type="button"
        onClick={() => nextFeeling(tx)}
        aria-label={`How it felt: ${f ? f.label : "not set"}. Change`}
        title={f ? f.label : "How did it feel?"}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-base transition hover:bg-white/10 ${
          f ? f.tone : "border-white/10 opacity-40 grayscale hover:opacity-100"
        }`}
      >
        {f?.face ?? "🙂"}
      </button>
    );
  };

  // Small notes on a row: its album, what it cost abroad, what's coming back.
  const notes = (tx: Transaction) => {
    const open = (tx.owedShares ?? []).filter((o) => !o.settledAt);
    const back = open.reduce((sum, o) => sum + Number(o.amount) - Number(o.paid), 0);
    const items = [
      tx.album && `${tx.album.icon || "▣"} ${tx.album.name}`,
      tx.originalCurrency && `${tx.originalCurrency} ${Number(tx.originalAmount).toLocaleString("en-MY", { maximumFractionDigits: 2 })}`,
      tx.isPayback && "↩ money back",
      open.length > 0 && `${formatMoney(back, "MYR")} coming back`,
      open.length === 0 && (tx.owedShares ?? []).length > 0 && "✓ paid back",
    ].filter(Boolean) as string[];
    if (!items.length) return null;
    return (
      <span className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((text) => (
          <span key={text} className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">
            {text}
          </span>
        ))}
      </span>
    );
  };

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
            .filter((category) => category.type === (tx.isPayback ? "EXPENSE" : tx.type))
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
        const { user } = await getMe();
        setOwnerFirstName(user.name.trim().split(/\s+/)[0]?.toUpperCase() ?? "");
        const [accountsRes, transactionsRes, categoriesRes, money] = await Promise.all([
          getAccounts(),
          getTransactions({ all: true }),
          getCategories(),
          // Albums and shared bills; the page still works without them.
          getMoney().catch(() => null),
        ]);
        setAlbums(money?.albums ?? []);
        setShares(money?.shares ?? []);
        setAccounts(accountsRes.accounts);
        setTransactions(transactionsRes.transactions);
        setCategories(categoriesRes.categories);

        // Links from other pages can open one account: /transactions?account=<id>.
        // ?edit=<id> opens one transaction, ?album=<id> and ?mark=<id> narrow the list.
        const params = new URLSearchParams(window.location.search);
        const linked = params.get("account");
        if (params.has("edit")) {
          setEditingId(params.get("edit"));
          // Off the address, so a reload doesn't open it again.
          params.delete("edit");
          window.history.replaceState(null, "", params.size ? `/transactions?${params}` : "/transactions");
        }
        setAlbum(params.get("album") ?? "");
        setMark(params.get("mark") ?? "");
        const account = accountsRes.accounts.find((a) => a.id === linked);
        if (account) {
          setBank(account.institution?.trim() || account.name);
          setAccountId(account.id);
        }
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

  const colorOf = useMemo(() => categoryColors(transactions, ownerFirstName), [transactions, ownerFirstName]);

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
    const inPeriod = scoped.filter((tx) => {
      if (!year) return true;
      const key = monthKey(new Date(tx.date));
      return month ? key === `${year}-${month}` : key.startsWith(`${year}-`);
    });

    // Search matches the description, payee, category, account or amount.
    const needle = query.trim().toLowerCase();
    const marked = MARKS.find((m) => m.id === mark);
    const filtered = inPeriod.filter(
      (tx) =>
        (!marked || marked.test(tx)) &&
        (!album || tx.album?.id === album) &&
        (!needle ||
          [tx.description, tx.merchant, tx.category?.name, tx.account.name, tx.transferAccount?.name, tx.album?.name, Number(tx.amount).toFixed(2)]
            .some((field) => field?.toLowerCase().includes(needle)))
    );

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

    // "Where it went": purchases by category. Categories with their own colour
    // are named; the rest share one grey slice.
    const byCategory = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      if (tx.type !== "EXPENSE" || (scopeIds && !scopeIds.has(tx.account.id))) continue;
      const name = categoryOf(tx);
      byCategory.set(name, [...(byCategory.get(name) ?? []), tx]);
    }
    const spendCategories = [...byCategory]
      .map(([name, txs]) => ({ name, value: txs.reduce((s, tx) => s + Number(tx.amount), 0), count: txs.length, color: colorOf(name) }))
      .sort((a, b) => b.value - a.value);
    const spent = spendCategories.reduce((s, c) => s + c.value, 0);

    const listed = filtered.filter(
      (tx) =>
        (!category || (tx.type === "EXPENSE" && categoryOf(tx) === category)) && (!day || dayKey(tx.date) === day)
    );

    const balances = accounts.filter((a) => (accountId ? a.id === accountId : !bank || bankOf(a) === bank));
    return { banks, bankAccounts, years, monthsWithData, filtered, listed, moneyIn, moneyOut, balances, spendCategories, spent };
  }, [accounts, transactions, bank, accountId, year, month, query, category, day, colorOf, mark, album]);

  // The calendar shows one month: the one picked, else the latest with data.
  const calendarKey = useMemo(() => {
    if (year && month) return `${year}-${month}`;
    const latest = view.filtered.reduce((max, tx) => (tx.date > max ? tx.date : max), "");
    return latest ? monthKey(new Date(latest)) : monthKey(new Date());
  }, [year, month, view.filtered]);

  const shown = view.listed.slice(0, visible);
  const groups = useMemo(() => {
    const out: { key: string; txs: Transaction[] }[] = [];
    for (const tx of shown) {
      const key = dayKey(tx.date);
      const last = out[out.length - 1];
      if (last && last.key === key) last.txs.push(tx);
      else out.push({ key, txs: [tx] });
    }
    return out;
  }, [shown]);
  // A day's total covers all its rows, not just the ones shown so far.
  const dayTotals = useMemo(() => {
    const totals = new Map<string, Transaction[]>();
    for (const tx of view.listed) totals.set(dayKey(tx.date), [...(totals.get(dayKey(tx.date)) ?? []), tx]);
    return new Map([...totals].map(([k, txs]) => [k, netOf(txs)]));
  }, [view.listed]);

  const filtering = Boolean(bank || year || query || category || day || mark || album);
  const shortName = (name: string) =>
    bank && name.toLowerCase().startsWith(bank.toLowerCase()) ? name.slice(bank.length).replace(/^[\s-]+/, "") || name : name;

  function reset() {
    setVisible(PAGE_SIZE);
    setDay(null);
  }
  function pickBank(next: string | null) {
    setBank(next);
    setAccountId(null);
    reset();
  }
  function pickAccount(next: string | null) {
    setAccountId(next);
    reset();
  }
  function pickYear(next: string) {
    setYear(next);
    setMonth("");
    reset();
  }
  function pickMonth(next: string) {
    setMonth(next);
    reset();
  }
  function pickPeriod(key: string) {
    setYear(key.slice(0, 4));
    setMonth(key.slice(5, 7));
    reset();
  }
  function clearFilters() {
    pickBank(null);
    pickYear("");
    setQuery("");
    setCategory(null);
    setMark("");
    setAlbum("");
  }
  function toggleCalendar() {
    // The calendar works on one month; pin the filters to the one it shows.
    if (!showCalendar && !(year && month)) pickPeriod(calendarKey);
    if (showCalendar) setDay(null);
    setShowCalendar((v) => !v);
  }

  const periodLabel =
    year && month
      ? new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-MY", { month: "long", year: "numeric" })
      : year || "All time";
  const named = view.spendCategories.filter((c) => c.color);
  const rest = view.spendCategories.filter((c) => !c.color);
  const legendRows = legendOpen ? view.spendCategories : named.slice(0, LEGEND_TOP);
  const hiddenCount = view.spendCategories.length - legendRows.length;
  const hiddenShare = view.spent > 0 ? (view.spendCategories.filter((c) => !legendRows.includes(c)).reduce((s, c) => s + c.value, 0) / view.spent) * 100 : 0;
  const segments = [
    ...named.map((c) => ({ label: c.name, value: c.value, color: c.color! })),
    ...(rest.length ? [{ label: rest.length === 1 ? rest[0].name : `${rest.length} other categories`, value: rest.reduce((s, c) => s + c.value, 0), color: REST_SLOT_COLOR }] : []),
  ];

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />

        <div className="mb-8 mt-8 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Transactions</h1>
          <div className="flex items-center gap-3">
            <ExportMenu transactions={view.listed} />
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

            {/* Filters: search, bank chips, that bank's accounts, then year / month. */}
            <section className="mb-4 space-y-3" aria-label="Filters">
              <div className="flex items-center gap-2">
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">Search transactions</span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden>
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" />
                  </svg>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setVisible(PAGE_SIZE);
                    }}
                    placeholder="Search payee, category, account or amount"
                    className="w-full rounded-2xl border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60"
                  />
                </label>
                <button
                  type="button"
                  onClick={toggleCalendar}
                  aria-pressed={showCalendar}
                  title={showCalendar ? "Hide the calendar" : "Show a calendar of the month"}
                  className={`flex h-11 shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-sm transition ${
                    showCalendar ? "border-cyan-400 bg-cyan-400 font-semibold text-slate-950" : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
                  }`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden>
                    <rect x="3" y="5" width="18" height="16" rx="2" />
                    <path d="M16 3v4M8 3v4M3 10h18" />
                  </svg>
                  <span className="hidden sm:inline">Calendar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPicked(picked ? null : new Set())}
                  aria-pressed={picked !== null}
                  title={picked ? "Stop selecting" : "Select several to change at once"}
                  className={`flex h-11 shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-sm transition ${
                    picked ? "border-cyan-400 bg-cyan-400 font-semibold text-slate-950" : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
                  }`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
                    <rect x="3" y="3" width="18" height="18" rx="4" />
                    <path d="M8 12.5l3 3 5-6" />
                  </svg>
                  <span className="hidden sm:inline">Select</span>
                </button>
              </div>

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
                <select
                  value={mark}
                  onChange={(e) => {
                    setMark(e.target.value);
                    setVisible(PAGE_SIZE);
                  }}
                  className={selectClass}
                  aria-label="Marked as"
                >
                  <option value="">Any mark</option>
                  {MARKS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {albums.length > 0 && (
                  <select
                    value={album}
                    onChange={(e) => {
                      setAlbum(e.target.value);
                      setVisible(PAGE_SIZE);
                    }}
                    className={selectClass}
                    aria-label="Album"
                  >
                    <option value="">All albums</option>
                    {albums.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                )}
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

            {showCalendar && (
              <CalendarMonth
                monthKey={calendarKey}
                transactions={view.filtered}
                selected={day}
                onSelect={(next) => {
                  setDay(next);
                  setVisible(PAGE_SIZE);
                }}
                onMonth={pickPeriod}
              />
            )}

            {/* Where it went: purchases by category, then money in / out / net. */}
            {view.filtered.length > 0 && (
              <section className="mb-4 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6" aria-label="Where it went">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-semibold text-white">Where it went</h2>
                  <p className="text-xs text-slate-400">{periodLabel}</p>
                </div>
                {view.spent > 0 ? (
                  <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-8">
                    <Donut segments={segments} centerLabel="Spent" active={legendHover} />
                    <ul className="w-full min-w-0 flex-1 space-y-1">
                      {legendRows.map((c) => {
                        const active = category === c.name;
                        return (
                          <li key={c.name}>
                            <button
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setCategory(active ? null : c.name);
                                setVisible(PAGE_SIZE);
                              }}
                              onPointerEnter={() => setLegendHover(c.color ? c.name : rest.length === 1 ? rest[0].name : `${rest.length} other categories`)}
                              onPointerLeave={() => setLegendHover(null)}
                              className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm transition ${
                                active ? "bg-white/10" : "hover:bg-white/5"
                              }`}
                            >
                              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color ?? REST_SLOT_COLOR }} aria-hidden />
                              <span className="min-w-0 flex-1 truncate text-slate-200">{c.name}</span>
                              <span className="shrink-0 tabular-nums text-slate-400">{formatMoney(c.value, "MYR")}</span>
                              <span className="w-12 shrink-0 text-right tabular-nums text-slate-300">
                                {view.spent > 0 ? `${Math.round((c.value / view.spent) * 100)}%` : ""}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                      {(hiddenCount > 0 || legendOpen) && (
                        <li>
                          <button
                            type="button"
                            onClick={() => setLegendOpen((v) => !v)}
                            aria-expanded={legendOpen}
                            className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm text-slate-300 hover:bg-white/5"
                          >
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: REST_SLOT_COLOR }} aria-hidden />
                            <span className="flex-1">{legendOpen ? "Show fewer" : `${hiddenCount} more`}</span>
                            {!legendOpen && <span className="w-12 shrink-0 text-right tabular-nums">{Math.round(hiddenShare)}%</span>}
                          </button>
                        </li>
                      )}
                    </ul>
                  </div>
                ) : (
                  <p className="py-4 text-sm text-slate-400">No purchases here.</p>
                )}
                <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center">
                  <div>
                    <dt className="text-xs text-slate-400">In</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-emerald-400 sm:text-lg">{formatMoney(view.moneyIn, "MYR")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">Out</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-rose-400 sm:text-lg">{formatMoney(view.moneyOut, "MYR")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">Net</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-white sm:text-lg">{signed(view.moneyIn - view.moneyOut)}</dd>
                  </div>
                </dl>
              </section>
            )}

            {/* What's narrowing the list beyond the filters above. */}
            {(category || day) && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-400">Showing</span>
                {category && (
                  <button
                    type="button"
                    onClick={() => setCategory(null)}
                    className="rounded-full border border-cyan-400/50 bg-cyan-400/10 px-3 py-1 text-cyan-200 hover:bg-cyan-400/20"
                    aria-label={`Stop showing only ${category}`}
                  >
                    {category} purchases ×
                  </button>
                )}
                {day && (
                  <button
                    type="button"
                    onClick={() => setDay(null)}
                    className="rounded-full border border-cyan-400/50 bg-cyan-400/10 px-3 py-1 text-cyan-200 hover:bg-cyan-400/20"
                    aria-label="Show every day"
                  >
                    {dayHeading(day)} ×
                  </button>
                )}
              </div>
            )}

            {picked && view.listed.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-400">
                <button
                  type="button"
                  onClick={() => toggleRows(view.listed.map((tx) => tx.id), true)}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                >
                  Select all {view.listed.length.toLocaleString("en-MY")}
                </button>
                <button
                  type="button"
                  onClick={() => setPicked(new Set())}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                >
                  Select none
                </button>
                <span>Tick rows, or a day to pick all of it.</span>
              </div>
            )}

            <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/5">
              {transactions.length === 0 ? (
                <p className="p-8 text-center text-slate-400">
                  No transactions yet. Add your first one to get started.
                </p>
              ) : view.listed.length === 0 ? (
                <p className="p-8 text-center text-slate-400">No transactions match these filters.</p>
              ) : (
                <>
                  {/* Phones: one card per transaction, grouped by day. */}
                  <div className="md:hidden">
                    {groups.map((g) => (
                      <section key={g.key} aria-label={dayHeading(g.key)}>
                        <h3 className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-medium tracking-wide text-slate-400">
                          <DayTick show={picked !== null} txs={g.txs} picked={picked} onToggle={toggleRows}>
                            {dayHeading(g.key)}
                          </DayTick>
                          <DayNet value={dayTotals.get(g.key) ?? 0} />
                        </h3>
                        <ul className="divide-y divide-white/10">
                          {g.txs.map((tx) => (
                            <li key={tx.id} className="px-4 py-3.5">
                              <div className="flex items-start gap-3">
                                {picked && <span className="pt-2.5">{checkbox(tx)}</span>}
                                <RowIcon tx={tx} />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-3">
                                    {nameButton(tx, "min-w-0 truncate")}
                                    {amount(tx)}
                                  </div>
                                  <p className="truncate text-xs text-slate-400">
                                    {[tx.category?.name ?? TYPE_LABELS[tx.type], formatTime(tx.date), tx.account.name].filter(Boolean).join(" · ")}
                                    {tx.type === "TRANSFER" && tx.transferAccount ? ` → ${tx.transferAccount.name}` : ""}
                                  </p>
                                  {notes(tx)}
                                  <div className="mt-2 flex items-center gap-2">
                                    <span className="text-xs uppercase tracking-wide text-slate-500">{TYPE_LABELS[tx.type]}</span>
                                    {categoryControl(tx, "min-w-0 flex-1")}
                                    {face(tx)}
                                  </div>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>

                  {/* Larger screens: the full table, a heading row per day. */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/10 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          {picked && (
                            <th className="w-10 py-3 pl-6">
                              <span className="sr-only">Select</span>
                            </th>
                          )}
                          <th className="px-6 py-3 text-right font-medium">Amount</th>
                          <th className="px-6 py-3 font-medium">Description</th>
                          <th className="px-6 py-3 font-medium">Type</th>
                          <th className="px-6 py-3 font-medium">Account</th>
                          <th className="py-3 pr-6 font-medium">Felt</th>
                        </tr>
                      </thead>
                      {groups.map((g) => (
                        <tbody key={g.key} className="divide-y divide-white/10 border-b border-white/10">
                          <tr className="bg-white/[0.03]">
                            <th colSpan={picked ? 6 : 5} scope="colgroup" className="px-6 py-2 text-xs font-medium tracking-wide text-slate-400">
                              <span className="flex items-center justify-between">
                                <DayTick show={picked !== null} txs={g.txs} picked={picked} onToggle={toggleRows}>
                                  {dayHeading(g.key)}
                                </DayTick>
                                <DayNet value={dayTotals.get(g.key) ?? 0} />
                              </span>
                            </th>
                          </tr>
                          {g.txs.map((tx) => {
                            const secondary = tx.description && tx.merchant ? tx.merchant : null;
                            return (
                              <tr key={tx.id} className="align-top">
                                {picked && <td className="w-10 py-4 pl-6">{checkbox(tx)}</td>}
                                <td className="px-6 py-4 text-right">{amount(tx)}</td>
                                <td className="px-6 py-4">
                                  {nameButton(tx)}
                                  <p className="text-xs text-slate-400">
                                    {secondary ? `${secondary} · ` : ""}
                                    {formatDate(tx.date)}
                                  </p>
                                  {notes(tx)}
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
                                <td className="py-4 pr-6">{face(tx)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      ))}
                    </table>
                  </div>

                  {view.listed.length > shown.length && (
                    <div className="border-t border-white/10 p-4 text-center">
                      <button
                        type="button"
                        onClick={() => setVisible((v) => v + PAGE_SIZE)}
                        className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200 hover:bg-white/10"
                      >
                        Show {Math.min(PAGE_SIZE, view.listed.length - shown.length)} more
                        <span className="ml-1.5 text-slate-400">
                          ({(view.listed.length - shown.length).toLocaleString("en-MY")} left)
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {picked && picked.size > 0 && (
              <BulkBar
                selected={transactions.filter((tx) => picked.has(tx.id))}
                accounts={accounts}
                categories={categories}
                albums={albums}
                onChanged={(rows) => {
                  replaceRows(rows);
                  refreshBalances();
                }}
                onDeleted={(ids) => {
                  const gone = new Set(ids);
                  setTransactions((prev) => prev.filter((t) => !gone.has(t.id)));
                  setPicked(null);
                  refreshBalances();
                }}
                onClear={() => setPicked(null)}
              />
            )}

            {editing && (
              <TransactionEditor
                key={editing.id}
                tx={editing}
                accounts={accounts}
                categories={categories}
                albums={albums}
                shares={shares}
                onClose={() => setEditingId(null)}
                onSaved={(tx) => {
                  replaceRows([tx]);
                  setEditingId(null);
                  refreshBalances();
                }}
                onCreated={(tx) => {
                  setTransactions((prev) => [tx, ...prev].sort((a, b) => b.date.localeCompare(a.date)));
                  setEditingId(tx.id);
                  refreshBalances();
                }}
                onDeleted={(id) => {
                  setTransactions((prev) => prev.filter((t) => t.id !== id));
                  setEditingId(null);
                  refreshBalances();
                }}
                onSharesChanged={({ added = [], removed }) => {
                  setShares((prev) => [...added, ...prev.filter((o) => o.id !== removed)]);
                  setTransactions((prev) =>
                    prev.map((t) =>
                      t.id !== editing.id
                        ? t
                        : {
                            ...t,
                            owedShares: [
                              ...(t.owedShares ?? []).filter((o) => o.id !== removed),
                              ...added.map((o) => ({ ...o, amount: String(o.amount), paid: String(o.paid) })),
                            ],
                          }
                    )
                  );
                }}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}

// A day's heading, with a tick for all of its rows while selecting.
function DayTick({
  show,
  txs,
  picked,
  onToggle,
  children,
}: {
  show: boolean;
  txs: Transaction[];
  picked: Set<string> | null;
  onToggle: (ids: string[], on: boolean) => void;
  children: ReactNode;
}) {
  if (!show) return <span>{children}</span>;
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        checked={txs.every((tx) => picked?.has(tx.id))}
        onChange={(e) => onToggle(txs.map((tx) => tx.id), e.target.checked)}
        className="h-4 w-4 accent-cyan-400"
      />
      {children}
    </label>
  );
}

function DayNet({ value }: { value: number }) {
  if (Math.abs(value) < 0.005) return <span className="tabular-nums text-slate-500">RM 0.00</span>;
  return <span className={`tabular-nums ${value > 0 ? "text-emerald-400" : "text-rose-400"}`}>{signed(value)}</span>;
}

// A month as a calendar: each day shows what went out (and came in). Pick a
// day to list only its transactions.
function CalendarMonth({
  monthKey: key,
  transactions,
  selected,
  onSelect,
  onMonth,
}: {
  monthKey: string;
  transactions: Transaction[];
  selected: string | null;
  onSelect: (day: string | null) => void;
  onMonth: (key: string) => void;
}) {
  const [y, m] = key.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  // Weeks start on Monday.
  const lead = (first.getDay() + 6) % 7;
  const todayKey = dayKey(new Date());
  const shift = (delta: number) => onMonth(monthKey(new Date(y, m - 1 + delta, 1)));

  const byDay = new Map<string, { out: number; in: number; count: number }>();
  for (const tx of transactions) {
    const k = dayKey(tx.date);
    if (!k.startsWith(key)) continue;
    const entry = byDay.get(k) ?? { out: 0, in: 0, count: 0 };
    if (tx.type === "EXPENSE") entry.out += Number(tx.amount);
    if (tx.type === "INCOME") entry.in += Number(tx.amount);
    entry.count++;
    byDay.set(k, entry);
  }
  const maxOut = Math.max(...[...byDay.values()].map((d) => d.out), 0);
  const compact = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, "")}k` : v >= 100 ? Math.round(v).toString() : v.toFixed(v % 1 ? 2 : 0));

  return (
    <section className="mb-4 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6" aria-label="Calendar">
      <div className="mb-3 flex items-center justify-between gap-3">
        <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="rounded-full px-3 py-1 text-slate-300 hover:bg-white/10 hover:text-white">
          ‹
        </button>
        <h2 className="font-semibold">{first.toLocaleDateString("en-MY", { month: "long", year: "numeric" })}</h2>
        <button type="button" onClick={() => shift(1)} aria-label="Next month" className="rounded-full px-3 py-1 text-slate-300 hover:bg-white/10 hover:text-white">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] uppercase tracking-wide text-slate-500" aria-hidden>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const d = i + 1;
          const k = `${key}-${String(d).padStart(2, "0")}`;
          const entry = byDay.get(k);
          const isSelected = selected === k;
          // Shade by what went out that day, so heavy days stand out.
          const heat = entry && maxOut > 0 ? 0.08 + (entry.out / maxOut) * 0.3 : 0;
          return (
            <button
              key={k}
              type="button"
              disabled={!entry}
              onClick={() => onSelect(isSelected ? null : k)}
              aria-pressed={isSelected}
              aria-label={`${dayHeading(k)}: ${entry ? `out ${formatMoney(entry.out, "MYR")}, in ${formatMoney(entry.in, "MYR")}` : "nothing"}`}
              className={`flex min-h-14 flex-col items-center justify-start rounded-xl border px-0.5 py-1.5 text-xs transition sm:min-h-16 ${
                isSelected ? "border-cyan-400 ring-1 ring-cyan-400" : "border-transparent"
              } ${entry ? "hover:border-white/20" : "opacity-50"}`}
              style={heat ? { background: `rgba(230, 103, 103, ${heat})` } : undefined}
            >
              <span className={`font-medium ${k === todayKey ? "rounded-full bg-cyan-400 px-1.5 text-slate-950" : "text-slate-200"}`}>{d}</span>
              {entry && entry.out > 0 && <span className="mt-0.5 tabular-nums text-[10px] text-rose-300 sm:text-[11px]">-{compact(entry.out)}</span>}
              {entry && entry.in > 0 && <span className="tabular-nums text-[10px] text-emerald-300 sm:text-[11px]">+{compact(entry.in)}</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-400">Each day shows money out (red) and in (green), in RM. Darker days spent more. Pick a day to list only its transactions.</p>
    </section>
  );
}
