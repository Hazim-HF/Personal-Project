"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  createTransaction,
  getAccounts,
  getCategories,
  getMe,
  getMoney,
  type Account,
  type Album,
  type Category,
  type Feeling,
  type TransactionType,
} from "@/lib/api";
import { toMoment } from "@/lib/finance";
import { today } from "@/lib/commitments";
import AppNav from "@/app/components/AppNav";
import { FeelingPicker } from "@/app/components/ui";
import CurrencyFields, { toRinggit, type Foreign } from "../CurrencyFields";

export default function NewTransactionPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [accountId, setAccountId] = useState("");
  const [transferAccountId, setTransferAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [fee, setFee] = useState("");
  const [foreign, setForeign] = useState<Foreign | null>(null);
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumId, setAlbumId] = useState("");

  useEffect(() => {
    async function load() {
      try {
        await getMe();
        const [accountsRes, categoriesRes, money] = await Promise.all([
          getAccounts(),
          getCategories(),
          getMoney().catch(() => null),
        ]);
        setAccounts(accountsRes.accounts);
        setCategories(categoriesRes.categories);
        setAlbums(money?.albums ?? []);
        if (accountsRes.accounts.length > 0) {
          setAccountId(accountsRes.accounts[0].id);
        }

        // Links can fill in a card payment: ?to=<card>&amount=<owed>; or an ?album=<id>.
        const params = new URLSearchParams(window.location.search);
        const to = accountsRes.accounts.find((a) => a.id === params.get("to"));
        if (to) {
          setType("TRANSFER");
          setTransferAccountId(to.id);
          setAmount(params.get("amount") ?? "");
          const from = accountsRes.accounts.find((a) => a.id !== to.id && a.type !== "CREDIT_CARD" && a.type !== "LOAN");
          if (from) setAccountId(from.id);
        }
        setAlbumId(params.get("album") ?? "");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load form data");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  const visibleCategories = categories.filter((c) => c.type === (type === "INCOME" ? "INCOME" : "EXPENSE"));

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // "Save and split" opens the saved transaction, ready to share.
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const thenSplit = submitter?.value === "split";
    setError(null);
    setSubmitting(true);

    try {
      const { transaction } = await createTransaction({
        accountId,
        transferAccountId: type === "TRANSFER" ? transferAccountId : undefined,
        categoryId: categoryId || undefined,
        type,
        amount,
        description: description || undefined,
        date: toMoment(date, time),
        fee: type === "TRANSFER" && fee ? fee : undefined,
        feeling: type === "EXPENSE" ? feeling : null,
        albumId: albumId || null,
        originalAmount: foreign?.amount || null,
        originalCurrency: foreign?.amount ? foreign.currency : null,
      });
      router.push(thenSplit ? `/transactions?edit=${transaction.id}` : "/transactions");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add transaction");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />
      </div>

      <div className="mx-auto max-w-xl">
        <Link
          href="/transactions"
          className="mt-6 inline-block py-2 text-sm text-slate-400 transition hover:text-white"
        >
          ← Back to transactions
        </Link>
        <h1 className="mb-8 mt-1 text-2xl font-semibold">Add Transaction</h1>

        {loading && <p className="text-slate-400">Loading...</p>}

        {!loading && accounts.length === 0 && (
          <p className="rounded-2xl border border-white/10 bg-white/5 p-6 text-slate-300">
            You don&apos;t have any accounts yet. Please contact support - every new user should get a
            default Cash account automatically.
          </p>
        )}

        {!loading && accounts.length > 0 && (
          <form onSubmit={handleSubmit} className="space-y-5 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
            <div className="flex gap-2 rounded-full border border-white/10 bg-slate-900/70 p-1 text-sm">
              {(["EXPENSE", "INCOME", "TRANSFER"] as TransactionType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    setCategoryId("");
                  }}
                  className={`flex-1 rounded-full px-4 py-2 font-medium capitalize transition ${
                    type === t ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
                  }`}
                >
                  {t.toLowerCase()}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-300">Amount (MYR)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                placeholder="0.00"
              />
            </div>

            <CurrencyFields
              value={foreign}
              day={date}
              onChange={(next) => {
                setForeign(next);
                if (next) setAmount(toRinggit(next));
              }}
            />

            <div>
              <label className="mb-1 block text-sm text-slate-300">
                {type === "TRANSFER" ? "From account" : "Account"}
              </label>
              <select
                required
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>

            {type === "TRANSFER" && (
              <div>
                <label className="mb-1 block text-sm text-slate-300">To account</label>
                <select
                  required
                  value={transferAccountId}
                  onChange={(e) => setTransferAccountId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                >
                  <option value="">Select account</option>
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {type === "TRANSFER" && (
              <label className="block">
                <span className="mb-1 block text-sm text-slate-300">Transfer fee (optional)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                  placeholder="0.00"
                />
                <span className="mt-1 block text-xs text-slate-400">Saved as its own expense from the same account</span>
              </label>
            )}

            {type !== "TRANSFER" && (
              <div>
                <label className="mb-1 block text-sm text-slate-300">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                >
                  <option value="">No category</option>
                  {visibleCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.icon ? `${category.icon} ` : ""}
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-sm text-slate-300">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                placeholder="e.g. Lunch with team"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm text-slate-300">Date</span>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-300">Time (optional)</span>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                />
              </label>
            </div>

            {albums.length > 0 && (
              <label className="block">
                <span className="mb-1 block text-sm text-slate-300">Album (optional)</span>
                <select
                  value={albumId}
                  onChange={(e) => setAlbumId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50"
                >
                  <option value="">None</option>
                  {albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.icon ? `${a.icon} ` : ""}
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {type === "EXPENSE" && (
              <div>
                <p className="mb-2 text-sm text-slate-300">How did it feel? (optional)</p>
                <FeelingPicker value={feeling} onChange={setFeeling} />
              </div>
            )}

            {error && <p className="text-sm text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 px-6 py-3 font-semibold text-slate-950 shadow-xl shadow-cyan-500/20 transition hover:scale-[1.02] disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save Transaction"}
            </button>
            {type === "EXPENSE" && (
              <button
                type="submit"
                value="split"
                disabled={submitting}
                className="w-full rounded-2xl border border-white/10 px-6 py-3 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-60"
              >
                Save, then split or claim it
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
