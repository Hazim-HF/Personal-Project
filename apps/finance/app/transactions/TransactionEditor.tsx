"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  createTransaction,
  deleteMoney,
  deleteTransaction,
  updateTransaction,
  type Account,
  type Album,
  type Category,
  type Feeling,
  type OwedShare,
  type Transaction,
  type TransactionType,
} from "@/lib/api";
import { displayPayee, toMoment } from "@/lib/finance";
import { dayOf } from "@/lib/commitments";
import { formatMYR } from "@/lib/preferences";
import { CategoryOptions, ConfirmButton, FeelingPicker, Field, FormError, Modal, ghostClass, inputClass, messageOf, primaryClass, smallClass } from "@/app/components/ui";
import { Segmented } from "@/app/tax/ui";
import { ClaimForm, SplitForm } from "@/app/owed/ShareForms";
import CurrencyFields, { toRinggit, type Foreign } from "./CurrencyFields";

const TYPES: { id: TransactionType; label: string }[] = [
  { id: "EXPENSE", label: "Expense" },
  { id: "INCOME", label: "Income" },
  { id: "TRANSFER", label: "Transfer" },
];

const timeOf = (date: string) => {
  const d = new Date(date);
  return d.getHours() || d.getMinutes() ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "";
};

const foreignOf = (tx: Transaction): Foreign | null =>
  tx.originalAmount && tx.originalCurrency
    ? {
        currency: tx.originalCurrency,
        amount: String(Number(tx.originalAmount)),
        rate: String(Math.round((Number(tx.amount) / Number(tx.originalAmount)) * 1e6) / 1e6),
      }
    : null;

// Everything about one transaction: change it, say how it felt, split it,
// claim it back, copy it or delete it. Account balances follow every change.
export default function TransactionEditor({
  tx,
  accounts,
  categories,
  albums,
  shares,
  onClose,
  onSaved,
  onCreated,
  onDeleted,
  onSharesChanged,
}: {
  tx: Transaction;
  accounts: Account[];
  categories: Category[];
  albums: Album[];
  // All split bills and claims, for the names used before.
  shares: OwedShare[];
  onClose: () => void;
  onSaved: (tx: Transaction) => void;
  onCreated: (tx: Transaction) => void;
  onDeleted: (id: string) => void;
  // This transaction's shares changed: added ones, or the id of one removed.
  onSharesChanged: (change: { added?: OwedShare[]; removed?: string }) => void;
}) {
  const [type, setType] = useState(tx.type);
  const [accountId, setAccountId] = useState(tx.account.id);
  const [transferAccountId, setTransferAccountId] = useState(tx.transferAccount?.id ?? "");
  const [categoryId, setCategoryId] = useState(tx.category?.id ?? "");
  const [amount, setAmount] = useState(Number(tx.amount).toFixed(2));
  const [foreign, setForeign] = useState<Foreign | null>(() => foreignOf(tx));
  const [merchant, setMerchant] = useState(tx.merchant ?? "");
  const [description, setDescription] = useState(tx.description ?? "");
  const [date, setDate] = useState(dayOf(tx.date));
  const [time, setTime] = useState(timeOf(tx.date));
  const [feeling, setFeeling] = useState<Feeling | null>(tx.feeling ?? null);
  const [albumId, setAlbumId] = useState(tx.album?.id ?? "");
  const [isPayback, setIsPayback] = useState(tx.isPayback ?? false);
  const [sharing, setSharing] = useState<"split" | "claim" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // An archived account isn't in the list, but this row still belongs to it.
  const accountChoices = [
    ...accounts,
    ...[tx.account, tx.transferAccount].filter((a): a is NonNullable<typeof a> => Boolean(a) && !accounts.some((x) => x.id === a!.id)),
  ];
  const categoryType = type === "INCOME" && !isPayback ? "INCOME" : "EXPENSE";
  const own = tx.owedShares ?? [];
  const payee = displayPayee(tx) || tx.category?.name || "Transaction";

  function changeType(next: TransactionType) {
    setType(next);
    if (next !== "INCOME") setIsPayback(false);
    // A category only fits its own type.
    if (categories.find((c) => c.id === categoryId)?.type !== next) setCategoryId("");
  }

  async function run(name: string, action: () => Promise<void>) {
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
      setBusy(null);
    }
  }

  const fields = () => ({
    type,
    accountId,
    transferAccountId: type === "TRANSFER" ? transferAccountId : null,
    categoryId: type === "TRANSFER" ? null : categoryId || null,
    amount,
    merchant,
    description,
    feeling: type === "TRANSFER" ? null : feeling,
    albumId: albumId || null,
    isPayback: type === "INCOME" && isPayback,
    originalAmount: foreign?.amount || null,
    originalCurrency: foreign?.amount ? foreign.currency : null,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    run("save", async () => {
      const { transaction } = await updateTransaction(tx.id, {
        ...fields(),
        // An untouched date is left out, so its exact time survives.
        ...(date !== dayOf(tx.date) || time !== timeOf(tx.date) ? { date: toMoment(date, time) } : {}),
      });
      onSaved(transaction);
    });
  }

  if (sharing) {
    const bill = { transactionId: tx.id, title: payee.slice(0, 200), date: dayOf(tx.date), total: Number(tx.amount) };
    const done = (added: OwedShare[]) => {
      onSharesChanged({ added });
      setSharing(null);
    };
    const people = [...new Set(shares.filter((s) => s.kind === (sharing === "split" ? "SPLIT" : "CLAIM")).map((s) => s.person))];
    return (
      <Modal title={sharing === "split" ? "Split with friends" : "Claim it back"} subtitle={`${payee} · ${formatMYR(Number(tx.amount))}`} onClose={() => setSharing(null)}>
        {sharing === "split" ? <SplitForm bill={bill} people={people} onSaved={done} /> : <ClaimForm bill={bill} people={people} onSaved={done} />}
      </Modal>
    );
  }

  return (
    <Modal title={payee} subtitle="Edit transaction" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Segmented label="Type" options={TYPES} value={type} onChange={changeType} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount (RM)">
            <input
              required
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label={type === "TRANSFER" ? "From account" : "Account"}>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
              {accountChoices.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          {type === "TRANSFER" ? (
            <Field label="To account">
              <select required value={transferAccountId} onChange={(e) => setTransferAccountId(e.target.value)} className={inputClass}>
                <option value="">Choose an account</option>
                {accountChoices
                  .filter((a) => a.id !== accountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
          ) : (
            <Field label="Category">
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
                <option value="">Uncategorized</option>
                <CategoryOptions categories={categories.filter((c) => c.type === categoryType)} />
              </select>
            </Field>
          )}
          <Field label="Album">
            <select value={albumId} onChange={(e) => setAlbumId(e.target.value)} className={inputClass}>
              <option value="">None</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icon ? `${a.icon} ` : ""}
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Time (optional)">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Payee" className="sm:col-span-2">
            <input value={merchant} maxLength={300} onChange={(e) => setMerchant(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Description" className="sm:col-span-2">
            <input value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </Field>
        </div>

        <CurrencyFields
          value={foreign}
          day={date}
          onChange={(next) => {
            setForeign(next);
            if (next && toRinggit(next)) setAmount(toRinggit(next));
          }}
        />

        {type === "INCOME" && (
          <label className="flex cursor-pointer gap-3 rounded-2xl border border-white/10 p-3">
            <input
              type="checkbox"
              checked={isPayback}
              onChange={(e) => {
                setIsPayback(e.target.checked);
                setCategoryId("");
              }}
              className="mt-1 h-4 w-4 accent-cyan-400"
            />
            <span>
              <span className="block text-sm font-medium text-white">This is money coming back, not income</span>
              <span className="block text-xs text-slate-400">A friend&apos;s share, a claim or a refund. It comes off your spending in the category you pick.</span>
            </span>
          </label>
        )}

        {type === "EXPENSE" && (
          <>
            <div>
              <p className="mb-2 text-sm text-slate-300">How did it feel?</p>
              <FeelingPicker value={feeling} onChange={setFeeling} />
            </div>

            <div>
              <p className="mb-2 text-sm text-slate-300">Money coming back</p>
              {own.length > 0 && (
                <ul className="mb-2 divide-y divide-white/5 rounded-2xl border border-white/10 px-3">
                  {own.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 truncate text-slate-200">
                        {s.person} <span className="text-slate-400">{s.kind === "CLAIM" ? "claim" : "share"}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className={`tabular-nums ${s.settledAt ? "text-slate-400" : "text-emerald-400"}`}>
                          {formatMYR(Number(s.amount))}
                          {s.settledAt ? " ✓ paid" : Number(s.paid) > 0 ? ` (${formatMYR(Number(s.paid))} paid)` : ""}
                        </span>
                        <ConfirmButton
                          label="Remove"
                          confirm="Yes, remove"
                          onConfirm={() =>
                            run("share", async () => {
                              await deleteMoney("shares", s.id);
                              onSharesChanged({ removed: s.id });
                              setBusy(null);
                            })
                          }
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setSharing("split")} className={smallClass}>
                  Split with friends
                </button>
                <button type="button" onClick={() => setSharing("claim")} className={smallClass}>
                  Claim it back
                </button>
                {own.length > 0 && (
                  <Link href="/owed" className={smallClass}>
                    See what&apos;s open
                  </Link>
                )}
              </div>
            </div>
          </>
        )}

        <FormError>{error}</FormError>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <button type="submit" disabled={busy !== null} className={primaryClass}>
            {busy === "save" ? "Saving..." : "Save changes"}
          </button>
          <div className="flex flex-wrap gap-2">
            {type === "EXPENSE" && (
              <Link href={`/items?from=${tx.id}`} className={ghostClass}>
                Track cost per day
              </Link>
            )}
            <button
              type="button"
              disabled={busy !== null}
              title="Adds a copy dated today"
              onClick={() =>
                run("copy", async () => {
                  const copy = fields();
                  const { transaction } = await createTransaction({
                    ...copy,
                    categoryId: copy.categoryId ?? undefined,
                    transferAccountId: copy.transferAccountId ?? undefined,
                    date: toMoment(dayOf(new Date())),
                  });
                  onCreated(transaction);
                })
              }
              className={ghostClass}
            >
              {busy === "copy" ? "Copying..." : "Copy to today"}
            </button>
            <ConfirmButton
              label="Delete"
              disabled={busy !== null}
              className={ghostClass}
              onConfirm={() =>
                run("delete", async () => {
                  await deleteTransaction(tx.id);
                  onDeleted(tx.id);
                })
              }
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
