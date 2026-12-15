"use client";

import { useState } from "react";
import {
  bulkDeleteTransactions,
  bulkUpdateTransactions,
  type Account,
  type Album,
  type BulkChanges,
  type Category,
  type Feeling,
  type Transaction,
} from "@/lib/api";
import { toMoment } from "@/lib/finance";
import { today } from "@/lib/commitments";
import { formatRM } from "@/app/dashboard/charts";
import { CategoryOptions, ConfirmButton, FEELINGS, FormError, inputClass, messageOf, primaryClass, smallClass } from "@/app/components/ui";

type Field = "category" | "feeling" | "album" | "account" | "date" | "description";
const FIELDS: { id: Field; label: string }[] = [
  { id: "category", label: "Category" },
  { id: "feeling", label: "How it felt" },
  { id: "album", label: "Album" },
  { id: "account", label: "Account" },
  { id: "date", label: "Date" },
  { id: "description", label: "Description" },
];
const EMPTY = "none";

// The bar for the ticked transactions: one change for all of them, or delete.
export default function BulkBar({
  selected,
  accounts,
  categories,
  albums,
  onChanged,
  onDeleted,
  onClear,
}: {
  selected: Transaction[];
  accounts: Account[];
  categories: Category[];
  albums: Album[];
  onChanged: (txs: Transaction[]) => void;
  onDeleted: (ids: string[]) => void;
  onClear: () => void;
}) {
  const [field, setField] = useState<Field>("category");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const ids = selected.map((tx) => tx.id);
  const total = selected.reduce((s, tx) => s + (tx.type === "INCOME" ? 1 : tx.type === "EXPENSE" ? -1 : 0) * Number(tx.amount), 0);
  const transfers = selected.filter((tx) => tx.type === "TRANSFER").length;
  const skipsTransfers = field === "category" || field === "account" || field === "feeling";

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    const picked = value === EMPTY ? null : value;
    const set: BulkChanges =
      field === "category"
        ? { categoryId: picked }
        : field === "feeling"
          ? { feeling: picked as Feeling | null }
          : field === "album"
            ? { albumId: picked }
            : field === "account"
              ? { accountId: value }
              : field === "date"
                ? { date: toMoment(value) }
                : { description: value };
    run(async () => {
      const { transactions } = await bulkUpdateTransactions(ids, set);
      onChanged(transactions);
      setDone(`✓ Updated ${transactions.length}`);
    });
  }

  return (
    <section
      aria-label="Change the selected transactions"
      className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 mt-4 rounded-[1.75rem] border border-white/15 bg-slate-900 p-4 shadow-2xl md:bottom-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className="font-semibold text-white">{selected.length} selected</span>
          <span className="ml-2 tabular-nums text-slate-400">
            {total < 0 ? "-" : "+"}
            {formatRM(Math.abs(total))}
          </span>
        </p>
        <div className="flex gap-2">
          <ConfirmButton
            label="Delete"
            confirm={`Yes, delete ${selected.length}`}
            disabled={busy}
            onConfirm={() =>
              run(async () => {
                await bulkDeleteTransactions(ids);
                onDeleted(ids);
              })
            }
          />
          <button type="button" onClick={onClear} className={smallClass}>
            Done
          </button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[auto_1fr] gap-2 sm:grid-cols-[auto_1fr_auto]">
        <select
          aria-label="What to change"
          value={field}
          onChange={(e) => {
            setField(e.target.value as Field);
            setValue(e.target.value === "date" ? today() : "");
            setDone(null);
          }}
          className={`${inputClass} !w-auto`}
        >
          {FIELDS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        {field === "date" ? (
          <input aria-label="New date" type="date" value={value} onChange={(e) => setValue(e.target.value)} className={inputClass} />
        ) : field === "description" ? (
          <input aria-label="New description" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Same text on all of them" className={inputClass} />
        ) : (
          <select aria-label="New value" value={value} onChange={(e) => setValue(e.target.value)} className={inputClass}>
            <option value="" disabled>
              Choose...
            </option>
            {field === "category" && (
              <>
                <option value={EMPTY}>Uncategorized</option>
                <optgroup label="Spending">
                  <CategoryOptions categories={categories.filter((c) => c.type === "EXPENSE")} />
                </optgroup>
                <optgroup label="Income">
                  <CategoryOptions categories={categories.filter((c) => c.type === "INCOME")} />
                </optgroup>
              </>
            )}
            {field === "feeling" && (
              <>
                {FEELINGS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.face} {f.label}
                  </option>
                ))}
                <option value={EMPTY}>No feeling</option>
              </>
            )}
            {field === "album" && (
              <>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
                <option value={EMPTY}>No album</option>
              </>
            )}
            {field === "account" &&
              accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        )}
        <button type="button" onClick={apply} disabled={busy || value === ""} className={`${primaryClass} col-span-2 sm:col-span-1`}>
          {busy ? "Saving..." : "Apply"}
        </button>
      </div>
      <p className="mt-2 pr-12 text-xs text-slate-400" aria-live="polite">
        {done ??
          (transfers > 0 && skipsTransfers
            ? `${transfers} ${transfers === 1 ? "transfer" : "transfers"} won't change: transfers keep their own accounts and have no category.`
            : field === "category"
              ? "Only rows of the category's type change: spending categories on expenses, income ones on income."
              : "")}
      </p>
      <FormError>{error}</FormError>
    </section>
  );
}
