"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { deleteMoney, getMoney, getTransactions, saveItem, type OwnedItem, type Transaction } from "@/lib/api";
import { displayPayee } from "@/lib/finance";
import { dayOf, daysBetween, shortDay, today } from "@/lib/commitments";
import { usePreferences } from "@/lib/preferences";
import { formatRM } from "@/app/dashboard/charts";
import { ConfirmButton, Empty, Field, FormError, Modal, Page, ghostClass, inputClass, messageOf, primaryClass, smallClass, usePageData } from "@/app/components/ui";
import { Figure } from "@/app/tax/ui";

// Things you own, and what each day with them has cost so far.

async function load() {
  const [money, transactions] = await Promise.all([getMoney(), getTransactions({ all: true })]);
  return { items: money.items, transactions: transactions.transactions };
}

// Days owned, the day it was bought included.
const daysOwned = (i: OwnedItem) => Math.max(daysBetween(i.boughtAt, i.retiredAt ?? today()) + 1, 1);
const netPrice = (i: OwnedItem) => Math.max(i.price - (i.soldFor ?? 0), 0);
const perDay = (i: OwnedItem) => netPrice(i) / daysOwned(i);

function age(days: number) {
  if (days < 60) return `${days} ${days === 1 ? "day" : "days"}`;
  if (days < 730) return `${Math.round(days / 30.44)} months`;
  return `${(days / 365.25).toFixed(1)} years`;
}

export default function ItemsPage() {
  const { data, setData, error } = usePageData(load);
  usePreferences();
  // An item to edit, or the purchase a new one starts from.
  const [form, setForm] = useState<{ item?: OwnedItem; from?: Transaction } | null>(null);

  // /items?from=<transaction id> starts an item from that purchase.
  useEffect(() => {
    if (!data) return;
    const id = new URLSearchParams(window.location.search).get("from");
    const from = id ? data.transactions.find((tx) => tx.id === id) : undefined;
    if (!from) return;
    window.history.replaceState(null, "", "/items");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens once, from the address
    setForm({ from });
  }, [data]);

  const { using, retired } = useMemo(() => {
    const sorted = [...(data?.items ?? [])].sort((a, b) => perDay(b) - perDay(a));
    return { using: sorted.filter((i) => !i.retiredAt), retired: sorted.filter((i) => i.retiredAt) };
  }, [data]);

  return (
    <Page
      title="Things you own"
      subtitle="What each day with something has cost you. The longer you keep it, the cheaper it gets."
      loading={!data}
      error={error}
      actions={
        <button onClick={() => setForm({})} className={primaryClass}>
          + Add item
        </button>
      }
    >
      {data && (
        <>
          {data.items.length === 0 ? (
            <Empty>Nothing here yet. Add a phone, a laptop or a pair of shoes to watch its cost per day fall.</Empty>
          ) : (
            <>
              <div className="mb-6 grid grid-cols-3 gap-3 rounded-[2rem] border border-white/10 bg-white/5 p-5">
                <Figure label="In use" value={String(using.length)} />
                <Figure label="Paid for them" value={formatRM(using.reduce((s, i) => s + i.price, 0))} />
                <Figure label="All of them, per day" value={formatRM(using.reduce((s, i) => s + perDay(i), 0))} />
              </div>
              <ItemGrid items={using} onPick={(item) => setForm({ item })} />
              {retired.length > 0 && (
                <section className="mt-8">
                  <h2 className="mb-3 font-semibold">No longer used</h2>
                  <ItemGrid items={retired} onPick={(item) => setForm({ item })} />
                </section>
              )}
            </>
          )}

          {form && (
            <Modal title={form.item ? form.item.name : "Add something you own"} onClose={() => setForm(null)}>
              <ItemForm
                item={form.item}
                from={form.from}
                onSaved={(item) => {
                  setData((d) => d && { ...d, items: [item, ...d.items.filter((i) => i.id !== item.id)] });
                  setForm(null);
                }}
                onDeleted={(id) => {
                  setData((d) => d && { ...d, items: d.items.filter((i) => i.id !== id) });
                  setForm(null);
                }}
              />
            </Modal>
          )}
        </>
      )}
    </Page>
  );
}

function ItemGrid({ items, onPick }: { items: OwnedItem[]; onPick: (item: OwnedItem) => void }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => (
        <li key={i.id}>
          <button
            onClick={() => onPick(i)}
            aria-label={`Edit ${i.name}`}
            className={`flex w-full flex-col rounded-[1.75rem] border border-white/10 bg-white/5 p-5 text-left outline-none transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan-400 ${i.retiredAt ? "opacity-70" : ""}`}
          >
            <span className="flex w-full items-center gap-3">
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-xl">
                {i.icon || i.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-white">{i.name}</span>
                <span className="block truncate text-xs text-slate-400">
                  {formatRM(i.price)} · {shortDay(i.boughtAt, true)}
                </span>
              </span>
            </span>
            <span className="mt-4 text-2xl font-semibold tabular-nums text-white">
              {formatRM(perDay(i))}
              <span className="text-sm font-normal text-slate-400"> a day</span>
            </span>
            <span className="mt-1 text-xs text-slate-400">
              {i.retiredAt ? `Used for ${age(daysOwned(i))}${i.soldFor ? `, sold for ${formatRM(i.soldFor)}` : ""}` : `${age(daysOwned(i))} so far`}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ItemForm({
  item,
  from,
  onSaved,
  onDeleted,
}: {
  item?: OwnedItem;
  from?: Transaction;
  onSaved: (item: OwnedItem) => void;
  onDeleted: (id: string) => void;
}) {
  const [name, setName] = useState(item?.name ?? (from ? displayPayee(from) : ""));
  const [icon, setIcon] = useState(item?.icon ?? "");
  const [price, setPrice] = useState(item ? String(item.price) : from ? String(Number(from.amount)) : "");
  const [boughtAt, setBoughtAt] = useState(item?.boughtAt ?? (from ? dayOf(from.date) : today()));
  const [retiredAt, setRetiredAt] = useState(item?.retiredAt ?? "");
  const [soldFor, setSoldFor] = useState(item?.soldFor ? String(item.soldFor) : "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { item: saved } = await saveItem(item?.id ?? null, {
        name,
        icon,
        price,
        boughtAt,
        retiredAt: retiredAt || null,
        soldFor: soldFor || null,
        notes,
        ...(item ? {} : { transactionId: from?.id ?? null }),
      });
      onSaved(saved);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-[1fr_5rem] gap-3">
        <Field label="Name">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Running shoes" className={inputClass} />
        </Field>
        <Field label="Emoji">
          <input value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={8} placeholder="👟" className={inputClass} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Price (RM)">
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Bought on">
          <input required type="date" max={today()} value={boughtAt} onChange={(e) => setBoughtAt(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Stopped using it (optional)" hint="Its day count stops here">
          <input type="date" min={boughtAt} value={retiredAt} onChange={(e) => setRetiredAt(e.target.value)} className={inputClass} />
        </Field>
        {retiredAt && (
          <Field label="Sold for (RM, optional)" hint="Taken off the price">
            <input type="number" inputMode="decimal" min="0" step="0.01" value={soldFor} onChange={(e) => setSoldFor(e.target.value)} className={inputClass} />
          </Field>
        )}
      </div>
      <Field label="Notes (optional)">
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Warranty, serial number, where the receipt is" className={inputClass} />
      </Field>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? "Saving..." : item ? "Save changes" : "Add item"}
        </button>
        {item && (
          <div className="flex gap-2">
            {!item.retiredAt && !retiredAt && (
              <button type="button" onClick={() => setRetiredAt(today())} className={smallClass}>
                I stopped using it
              </button>
            )}
            <ConfirmButton
              label="Delete"
              disabled={saving}
              onConfirm={async () => {
                try {
                  await deleteMoney("items", item.id);
                  onDeleted(item.id);
                } catch (err) {
                  setError(messageOf(err));
                }
              }}
              className={ghostClass}
            />
          </div>
        )}
      </div>
    </form>
  );
}
