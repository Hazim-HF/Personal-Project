"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  createAccount,
  getAccounts,
  getArchivedAccounts,
  getMe,
  getTransactions,
  updateAccount,
  type Account,
  type AccountType,
  type Transaction,
} from "@/lib/api";
import { displayPayee, isLockedSavings, monthKey } from "@/lib/finance";
import { cardBill, dueText, shortDay } from "@/lib/commitments";
import { hoursText, usePreferences } from "@/lib/preferences";
import AppNav from "@/app/components/AppNav";
import { messageOf, smallClass } from "@/app/components/ui";
import AccountEditor from "./AccountEditor";

const ACCOUNT_TYPES: AccountType[] = ["CHECKING", "SAVINGS", "CASH", "CREDIT_CARD", "INVESTMENT", "LOAN", "OTHER"];

// Money owed rather than held; subtracted from net worth.
const LIABILITY_TYPES: AccountType[] = ["CREDIT_CARD", "LOAN"];

// Card colours per bank (a plain gradient, no logos); anything else gets a
// neutral slate card. Text on the cards is always white.
const BANK_GRADIENTS: { match: RegExp; from: string; to: string }[] = [
  { match: /maybank/i, from: "#b98a00", to: "#5c4300" },
  { match: /rhb/i, from: "#1f5fbf", to: "#0b2a5c" },
  { match: /aeon/i, from: "#a0267e", to: "#4a0f3a" },
  { match: /muamalat/i, from: "#8a1538", to: "#3d0718" },
  { match: /touch ?'?n ?go|tng/i, from: "#1257c4", to: "#062b66" },
  { match: /kwsp|epf/i, from: "#1d4f8c", to: "#0a2142" },
  { match: /tabung haji/i, from: "#13804a", to: "#063d22" },
  { match: /cash/i, from: "#3f6f3a", to: "#1b331a" },
];

function gradientFor(account: Account) {
  const name = `${account.institution ?? ""} ${account.name}`;
  const hit = BANK_GRADIENTS.find((g) => g.match.test(name));
  const [from, to] = hit ? [hit.from, hit.to] : ["#334155", "#0f172a"];
  return `linear-gradient(135deg, ${from} 0%, ${to} 100%)`;
}

// A pot is a named sub-account ("AEON Bank - Emergency fund"), not the bank's
// main account.
const isPot = (a: Account) =>
  a.type === "SAVINGS" && !isLockedSavings(a) && / - /.test(a.name) && !/savings account|current account|master|main/i.test(a.name);

const GROUPS: { id: string; label: string; test: (a: Account) => boolean }[] = [
  { id: "pots", label: "Savings pots", test: isPot },
  { id: "spend", label: "Everyday", test: (a) => ["CHECKING", "CASH", "OTHER", "SAVINGS"].includes(a.type) && !isLockedSavings(a) },
  { id: "cards", label: "Cards & loans", test: (a) => LIABILITY_TYPES.includes(a.type) },
  { id: "locked", label: "Retirement & Tabung Haji", test: (a) => isLockedSavings(a) },
];

const RENDER_ORDER = ["spend", "pots", "cards", "locked"];

// `date` picks the pay rate when amounts are shown in hours of work.
function formatMoney(amount: number, currency: string, date?: string) {
  const hours = currency === "MYR" ? hoursText(amount, date) : null;
  return hours ?? new Intl.NumberFormat("en-MY", { style: "currency", currency }).format(amount);
}

function formatType(type: AccountType) {
  return type.replace("_", " ");
}

function shortDate(date: string) {
  return new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50";

const HIDE_KEY = "finance:hide-balances";

export default function AccountsPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [archived, setArchived] = useState<Account[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  usePreferences();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("SAVINGS");
  const [institution, setInstitution] = useState("");
  const [balance, setBalance] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHidden(localStorage.getItem(HIDE_KEY) === "1");

    async function load() {
      try {
        await getMe();
        const [res, txRes, archivedRes] = await Promise.all([
          getAccounts(),
          getTransactions({ all: true }).catch(() => null),
          getArchivedAccounts().catch(() => null),
        ]);
        setAccounts(res.accounts);
        setArchived(archivedRes?.accounts ?? []);
        setTransactions(txRes?.transactions ?? []);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load accounts");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  function toggleHidden() {
    setHidden((v) => {
      localStorage.setItem(HIDE_KEY, v ? "0" : "1");
      return !v;
    });
  }

  const primaryCurrency = accounts[0]?.currency ?? "MYR";
  const money = (value: number, currency = primaryCurrency, date?: string) => (hidden ? "RM ••••" : formatMoney(value, currency, date));

  const totals = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    accounts.forEach((a) => {
      const value = Number(a.balance);
      if (LIABILITY_TYPES.includes(a.type)) liabilities += Math.abs(value);
      else assets += value;
    });
    return { assets, liabilities, net: assets - liabilities };
  }, [accounts]);

  // This month's money in and out of each account, transfers included, plus
  // its latest transactions.
  const activity = useMemo(() => {
    const nowKey = monthKey(new Date());
    const out = new Map<string, { in: number; out: number; recent: Transaction[]; count: number }>();
    const entry = (id: string) => {
      const e = out.get(id) ?? { in: 0, out: 0, recent: [], count: 0 };
      out.set(id, e);
      return e;
    };
    const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
    for (const tx of sorted) {
      const amt = Number(tx.amount);
      const thisMonth = monthKey(new Date(tx.date)) === nowKey;
      const from = entry(tx.account.id);
      from.count++;
      if (from.recent.length < 5) from.recent.push(tx);
      if (thisMonth) {
        if (tx.type === "INCOME") from.in += amt;
        else from.out += amt;
      }
      if (tx.type === "TRANSFER" && tx.transferAccount) {
        const to = entry(tx.transferAccount.id);
        to.count++;
        if (to.recent.length < 5) to.recent.push(tx);
        if (thisMonth) to.in += amt;
      }
    }
    return out;
  }, [transactions]);

  const selected = accounts.find((a) => a.id === selectedId) ?? null;
  const editing = accounts.find((a) => a.id === editingId) ?? null;

  // An edit can also archive the account, or add a transaction to it.
  function saved(account: Account, ledger?: boolean) {
    setEditingId(null);
    if (account.isArchived) {
      setAccounts((prev) => prev.filter((a) => a.id !== account.id));
      setArchived((prev) => [...prev, account]);
      setSelectedId(null);
    } else {
      setAccounts((prev) => prev.map((a) => (a.id === account.id ? account : a)));
    }
    if (ledger) {
      getTransactions({ all: true })
        .then((res) => setTransactions(res.transactions))
        .catch(() => {});
    }
  }

  async function bringBack(id: string) {
    setArchiveError(null);
    try {
      const { account } = await updateAccount(id, { isArchived: false });
      setArchived((prev) => prev.filter((a) => a.id !== id));
      setAccounts((prev) => [...prev, account]);
    } catch (err) {
      setArchiveError(messageOf(err));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      const { account } = await createAccount({
        name,
        type,
        institution: institution || undefined,
        balance: balance || undefined,
      });
      setAccounts((prev) => [...prev, account]);
      setName("");
      setInstitution("");
      setBalance("");
      setShowForm(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Failed to create account");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />

        <div className="mb-8 mt-8 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Accounts</h1>
          <div className="flex items-center gap-2">
            {/* Hides every amount on the page, for checking balances in public. */}
            <button
              type="button"
              onClick={toggleHidden}
              aria-pressed={hidden}
              className="flex items-center gap-2 rounded-full border border-white/10 px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/10"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden>
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {hidden && <path d="M4 4l16 16" />}
              </svg>
              {hidden ? "Show balances" : "Hide balances"}
            </button>
            <button
              onClick={() => setShowForm((v) => !v)}
              className="rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:scale-[1.02]"
            >
              {showForm ? "Cancel" : "+ Add Account"}
            </button>
          </div>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mb-8 grid gap-4 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6 sm:grid-cols-2"
          >
            <div>
              <label className="mb-1 block text-sm text-slate-300">Name</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-300">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className={inputClass}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {formatType(t)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-300">Institution (optional)</label>
              <input value={institution} onChange={(e) => setInstitution(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-300">Opening balance</label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className={inputClass}
              />
            </div>

            {formError && <p className="text-sm text-rose-400 sm:col-span-2">{formError}</p>}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 px-6 py-3 font-semibold text-slate-950 shadow-xl shadow-cyan-500/20 transition hover:scale-[1.02] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Create Account"}
              </button>
            </div>
          </form>
        )}

        {loading && <p className="text-slate-400">Loading...</p>}
        {error && <p className="text-rose-400">{error}</p>}

        {!loading && !error && (
          <>
            <div className="mb-8 grid gap-4 sm:grid-cols-3">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                <p className="text-xs uppercase tracking-wide text-slate-400">Assets</p>
                <p className="mt-2 text-2xl font-semibold text-emerald-400">{money(totals.assets)}</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                <p className="text-xs uppercase tracking-wide text-slate-400">Liabilities</p>
                <p className="mt-2 text-2xl font-semibold text-rose-400">{money(totals.liabilities)}</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                <p className="text-xs uppercase tracking-wide text-slate-400">Net Worth</p>
                <p className="mt-2 text-2xl font-semibold">{money(totals.net)}</p>
              </div>
            </div>

            {accounts.length === 0 ? (
              <div className="rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center text-slate-400">
                No accounts yet. Add your first one to get started.
              </div>
            ) : (
              <div className="space-y-8">
                {RENDER_ORDER.map((id) => {
                  const group = GROUPS.find((g) => g.id === id)!;
                  // Each account sits in the first group that claims it.
                  const list = accounts.filter((a) => group.test(a) && !GROUPS.slice(0, GROUPS.indexOf(group)).some((g) => g.test(a)));
                  if (!list.length) return null;
                  const groupTotal = list.reduce((s, a) => s + Number(a.balance), 0);
                  return (
                    <section key={group.id} aria-label={group.label}>
                      <div className="mb-3 flex items-baseline justify-between gap-3">
                        <h2 className="font-semibold">{group.label}</h2>
                        <p className="text-sm tabular-nums text-slate-400">{money(groupTotal)}</p>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {list.map((account) => (
                          <AccountCard
                            key={account.id}
                            account={account}
                            activity={activity.get(account.id)}
                            money={money}
                            selected={selectedId === account.id}
                            onSelect={() => setSelectedId(selectedId === account.id ? null : account.id)}
                          />
                        ))}
                      </div>
                      {selected && list.includes(selected) && (
                        <RecentActivity
                          account={selected}
                          txs={activity.get(selected.id)?.recent ?? []}
                          allTxs={transactions}
                          money={money}
                          onEdit={() => setEditingId(selected.id)}
                        />
                      )}
                    </section>
                  );
                })}
              </div>
            )}

            {archived.length > 0 && (
              <section className="mt-8" aria-label="Archived accounts">
                <h2 className="mb-3 font-semibold">Archived</h2>
                <ul className="divide-y divide-white/10 rounded-[2rem] border border-white/10 bg-white/5 px-4 sm:px-6">
                  {archived.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span className="min-w-0 truncate text-slate-300">{a.name}</span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="tabular-nums text-slate-400">{money(Number(a.balance), a.currency)}</span>
                        <button type="button" onClick={() => bringBack(a.id)} aria-label={`Bring back ${a.name}`} className={smallClass}>
                          Bring back
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                {archiveError && <p className="mt-2 text-sm text-rose-400">{archiveError}</p>}
              </section>
            )}

            {editing && (
              <AccountEditor
                key={editing.id}
                account={editing}
                types={ACCOUNT_TYPES.map((t) => ({ id: t, label: formatType(t) }))}
                onSaved={saved}
                onClose={() => setEditingId(null)}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}

function AccountCard({
  account,
  activity,
  money,
  selected,
  onSelect,
}: {
  account: Account;
  activity?: { in: number; out: number; count: number };
  money: (value: number, currency?: string) => string;
  selected: boolean;
  onSelect: () => void;
}) {
  const liability = LIABILITY_TYPES.includes(account.type);
  const value = Number(account.balance);
  const bank = account.institution?.trim() || formatType(account.type);
  const shortName =
    account.institution && account.name.toLowerCase().startsWith(account.institution.toLowerCase())
      ? account.name.slice(account.institution.length).replace(/^[\s-]+/, "") || account.name
      : account.name;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-expanded={selected}
      className={`relative flex min-h-48 flex-col justify-between overflow-hidden rounded-[1.75rem] p-5 text-left shadow-xl shadow-black/20 outline-none transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-cyan-400 ${
        selected ? "ring-2 ring-cyan-400" : ""
      }`}
      style={{ background: gradientFor(account), color: "#fff" }}
    >
      {/* Brushed sheen */}
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0)_40%)]" />
      <span className="relative flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold" style={{ color: "#fff" }}>{bank}</span>
          <span className="block truncate text-xs" style={{ color: "rgba(255,255,255,0.75)" }} title={account.name}>
            {shortName}
          </span>
        </span>
        <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide" style={{ background: "rgba(0,0,0,0.25)", color: "#fff" }}>
          {formatType(account.type)}
        </span>
      </span>

      <span className="relative mt-4 block">
        <span className="block text-xs" style={{ color: "rgba(255,255,255,0.75)" }}>{liability ? "Owed" : "Balance"}</span>
        <span className="block text-3xl font-semibold tabular-nums tracking-tight" style={{ color: "#fff" }}>
          {money(liability ? Math.abs(value) : value, account.currency)}
        </span>
      </span>

      <span className="relative mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-xs" style={{ borderColor: "rgba(255,255,255,0.2)" }}>
        <span>
          <span className="block" style={{ color: "rgba(255,255,255,0.7)" }}>In this month</span>
          <span className="block font-semibold tabular-nums" style={{ color: "#fff" }}>{money(activity?.in ?? 0, account.currency)}</span>
        </span>
        <span className="border-l pl-3" style={{ borderColor: "rgba(255,255,255,0.2)" }}>
          <span className="block" style={{ color: "rgba(255,255,255,0.7)" }}>Out this month</span>
          <span className="block font-semibold tabular-nums" style={{ color: "#fff" }}>{money(activity?.out ?? 0, account.currency)}</span>
        </span>
      </span>
    </button>
  );
}

function RecentActivity({
  account,
  txs,
  allTxs,
  money,
  onEdit,
}: {
  account: Account;
  txs: Transaction[];
  // Every transaction, to work out a card's statement.
  allTxs: Transaction[];
  money: (value: number, currency?: string, date?: string) => string;
  onEdit: () => void;
}) {
  const bill = account.type === "CREDIT_CARD" ? cardBill(account, allTxs) : null;
  return (
    <div className="mt-4 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="min-w-0 truncate font-semibold">{account.name}</h3>
        <div className="flex shrink-0 items-center gap-3">
          <button type="button" onClick={onEdit} className={smallClass}>
            Edit or fix balance
          </button>
          <Link href={`/transactions?account=${account.id}`} className="text-sm text-cyan-300 hover:underline">
            See all
          </Link>
        </div>
      </div>
      {bill && (
        <div className="my-4 rounded-2xl border border-white/10 p-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-slate-400">Left on the {shortDay(bill.closedOn)} statement</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-white">{money(bill.payable)}</p>
              {bill.payable > 0.005 && bill.due ? (
                <p className="text-xs text-amber-300">
                  ! Due {shortDay(bill.due)}, {dueText(bill.due)}
                </p>
              ) : bill.payable <= 0.005 ? (
                <p className="text-xs text-emerald-400">✓ Paid</p>
              ) : null}
            </div>
            <div>
              <p className="text-xs text-slate-400">Spent since then</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-white">{money(bill.since)}</p>
              <p className="text-xs text-slate-400">On the bill closing {shortDay(bill.nextClose)}</p>
            </div>
          </div>
          {bill.payable > 0.005 && (
            <Link href={`/transactions/new?to=${account.id}&amount=${bill.payable.toFixed(2)}`} className="mt-3 inline-block text-sm text-cyan-300 hover:underline">
              Record a payment →
            </Link>
          )}
        </div>
      )}
      {account.type === "CREDIT_CARD" && !bill && (
        <p className="my-3 text-sm text-slate-400">Add the statement day with Edit to see what&apos;s due and when.</p>
      )}
      {account.notes && <p className="my-3 whitespace-pre-wrap text-sm text-slate-300">{account.notes}</p>}
      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">Recent</p>
      {txs.length === 0 ? (
        <p className="py-4 text-sm text-slate-400">No transactions yet.</p>
      ) : (
        <ul className="divide-y divide-white/10">
          {txs.map((tx) => {
            const incoming = tx.type === "INCOME" || (tx.type === "TRANSFER" && tx.transferAccount?.id === account.id);
            const label =
              tx.type === "TRANSFER"
                ? `${tx.account.name} → ${tx.transferAccount?.name ?? ""}`
                : displayPayee(tx) || tx.category?.name || tx.type;
            return (
              <li key={tx.id} className="flex items-center gap-3 py-3">
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-300"
                >
                  {tx.category?.icon || (tx.type === "TRANSFER" ? "⇄" : incoming ? "↓" : "•")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">{label}</span>
                  <span className="block truncate text-xs text-slate-400">
                    {tx.category?.name ?? (tx.type === "TRANSFER" ? "Transfer" : "Uncategorized")} · {shortDate(tx.date)}
                  </span>
                </span>
                <span className={`shrink-0 text-sm font-semibold tabular-nums ${incoming ? "text-emerald-400" : tx.type === "TRANSFER" ? "text-slate-200" : "text-rose-400"}`}>
                  {incoming ? "+" : "-"}
                  {money(Number(tx.amount), tx.currency, tx.date)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
