"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { bulkUpdateTransactions, deleteMoney, getMoney, getTransactions, saveAlbum, type Album, type Transaction, type User } from "@/lib/api";
import { displayPayee, isOwnTransfer } from "@/lib/finance";
import { categoryOf } from "@/lib/insights";
import { dayOf, daysBetween, shortDay } from "@/lib/commitments";
import { usePreferences } from "@/lib/preferences";
import { formatRM } from "@/app/dashboard/charts";
import { Bar, ConfirmButton, Empty, Field, FormError, Modal, Page, ghostClass, inputClass, messageOf, primaryClass, smallClass, usePageData } from "@/app/components/ui";
import { Card, Figure } from "@/app/tax/ui";

// Trips and events: their transactions totalled together, whatever the
// category or account.

async function load(user: User) {
  const [money, transactions] = await Promise.all([getMoney(), getTransactions({ all: true })]);
  return {
    albums: money.albums,
    transactions: transactions.transactions,
    ownerFirstName: user.name.trim().split(/\s+/)[0]?.toUpperCase() ?? "",
  };
}

// What an album cost: purchases less money that came back.
function costOf(txs: Transaction[]) {
  return txs.reduce((s, tx) => s + (tx.type === "EXPENSE" ? Number(tx.amount) : tx.isPayback ? -Number(tx.amount) : 0), 0);
}

function datesOf(a: Album) {
  if (!a.startDate) return "";
  if (!a.endDate || a.endDate === a.startDate) return shortDay(a.startDate, true);
  return `${shortDay(a.startDate)} – ${shortDay(a.endDate, true)}`;
}

export default function AlbumsPage() {
  const { data, setData, error } = usePageData(load);
  usePreferences();
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ album?: Album } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const byAlbum = useMemo(() => {
    const out = new Map<string, Transaction[]>();
    for (const tx of data?.transactions ?? []) if (tx.album) out.set(tx.album.id, [...(out.get(tx.album.id) ?? []), tx]);
    return out;
  }, [data]);

  const open = data?.albums.find((a) => a.id === openId) ?? null;
  const openTxs = useMemo(() => byAlbum.get(openId ?? "") ?? [], [byAlbum, openId]);
  const cost = costOf(openTxs);
  const days = open?.startDate && open.endDate ? daysBetween(open.startDate, open.endDate) + 1 : 0;

  const categories = useMemo(() => {
    const out = new Map<string, number>();
    for (const tx of openTxs) {
      const sign = tx.type === "EXPENSE" ? 1 : tx.isPayback ? -1 : 0;
      if (sign) out.set(categoryOf(tx), (out.get(categoryOf(tx)) ?? 0) + sign * Number(tx.amount));
    }
    return [...out].map(([name, value]) => ({ name, value })).filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
  }, [openTxs]);

  // Purchases on the album's days that aren't in any album yet.
  const inDates =
    open?.startDate && data
      ? data.transactions.filter(
          (tx) =>
            tx.type === "EXPENSE" &&
            !tx.album &&
            !isOwnTransfer(tx, data.ownerFirstName) &&
            dayOf(tx.date) >= open.startDate! &&
            dayOf(tx.date) <= (open.endDate ?? open.startDate!)
        )
      : [];

  async function move(txs: Transaction[], albumId: string | null) {
    setBusy(true);
    setProblem(null);
    try {
      const { transactions } = await bulkUpdateTransactions(txs.map((tx) => tx.id), { albumId });
      setData((d) => d && { ...d, transactions: d.transactions.map((t) => transactions.find((x) => x.id === t.id) ?? t) });
    } catch (err) {
      setProblem(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page
      title={open ? `${open.icon ? `${open.icon} ` : ""}${open.name}` : "Albums"}
      subtitle={open ? [datesOf(open), open.place].filter(Boolean).join(" · ") || undefined : "Group a trip, wedding or project, and see what the whole thing cost."}
      loading={!data}
      error={error}
      actions={
        open ? (
          <div className="flex gap-2">
            <button onClick={() => setOpenId(null)} className={ghostClass}>
              ← All albums
            </button>
            <button onClick={() => setForm({ album: open })} className={ghostClass}>
              Edit
            </button>
          </div>
        ) : (
          <button onClick={() => setForm({})} className={primaryClass}>
            + New album
          </button>
        )
      }
    >
      {data && !open && (
        <>
          {data.albums.length === 0 ? (
            <Empty>No albums yet. Make one for your last trip and add everything you bought on those days in one go.</Empty>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.albums.map((a) => {
                const txs = byAlbum.get(a.id) ?? [];
                return (
                  <li key={a.id}>
                    <button
                      onClick={() => setOpenId(a.id)}
                      className="flex w-full flex-col rounded-[1.75rem] border border-white/10 bg-white/5 p-5 text-left outline-none transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan-400"
                    >
                      <span aria-hidden className="text-3xl">
                        {a.icon || "🧳"}
                      </span>
                      <span className="mt-3 max-w-full truncate font-medium text-white">{a.name}</span>
                      <span className="max-w-full truncate text-xs text-slate-400">{[datesOf(a), a.place].filter(Boolean).join(" · ") || "No dates"}</span>
                      <span className="mt-3 text-xl font-semibold tabular-nums text-white">{formatRM(costOf(txs))}</span>
                      <span className="text-xs text-slate-400">
                        {txs.length} {txs.length === 1 ? "transaction" : "transactions"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {data && open && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-3 rounded-[2rem] border border-white/10 bg-white/5 p-5">
            <Figure label="It cost" value={formatRM(cost)} />
            <Figure label={days > 1 ? `Over ${days} days, a day` : "Transactions"} value={days > 1 ? formatRM(cost / days) : String(openTxs.length)} />
            <Figure label="Biggest" value={categories[0]?.name ?? "—"} />
          </div>
          {open.notes && <p className="whitespace-pre-wrap text-sm text-slate-300">{open.notes}</p>}

          {inDates.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/30 bg-cyan-400/5 px-4 py-3 text-sm">
              <p className="text-slate-200">
                {inDates.length} {inDates.length === 1 ? "purchase" : "purchases"} on these days, {formatRM(costOf(inDates))}, {inDates.length === 1 ? "isn't" : "aren't"} in an album.
              </p>
              <button disabled={busy} onClick={() => move(inDates, open.id)} className={smallClass}>
                {busy ? "Adding..." : inDates.length === 1 ? "Add it" : `Add all ${inDates.length}`}
              </button>
            </div>
          )}
          <FormError>{problem}</FormError>

          {categories.length > 0 && (
            <Card title="Where it went">
              <ul className="space-y-3">
                {categories.map((c) => (
                  <li key={c.name} className="text-sm">
                    <span className="mb-1 flex justify-between gap-3">
                      <span className="truncate text-slate-200">{c.name}</span>
                      <span className="shrink-0 tabular-nums text-slate-400">
                        <span className="font-medium text-white">{formatRM(c.value)}</span>
                        {cost > 0 && ` · ${Math.round((c.value / cost) * 100)}%`}
                      </span>
                    </span>
                    <Bar pct={(c.value / categories[0].value) * 100} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card
            title="Transactions"
            right={
              <Link href={`/transactions/new?album=${open.id}`} className="text-sm text-cyan-300 hover:underline">
                + Add one
              </Link>
            }
          >
            {openTxs.length === 0 ? (
              <p className="text-sm text-slate-400">
                Nothing in here yet. On the{" "}
                <Link href="/transactions" className="text-cyan-300 hover:underline">
                  Transactions page
                </Link>
                , press Select, tick rows and change their album.
              </p>
            ) : (
              <ul className="divide-y divide-white/5">
                {openTxs.map((tx) => (
                  <li key={tx.id} className="flex items-center gap-3 py-3 text-sm">
                    <Link href={`/transactions?edit=${tx.id}`} className="min-w-0 flex-1 hover:underline">
                      <span className="block truncate font-medium text-white">{displayPayee(tx) || categoryOf(tx)}</span>
                      <span className="block truncate text-xs text-slate-400">
                        {shortDay(dayOf(tx.date))} · {categoryOf(tx)} · {tx.account.name}
                      </span>
                    </Link>
                    <span className={`shrink-0 tabular-nums ${tx.type === "INCOME" ? "text-emerald-400" : "text-slate-200"}`}>
                      {tx.type === "INCOME" ? "+" : ""}
                      {formatRM(Number(tx.amount), tx.date)}
                    </span>
                    <button disabled={busy} aria-label={`Take ${displayPayee(tx)} out of the album`} title="Take out of the album" onClick={() => move([tx], null)} className="px-1 text-slate-400 hover:text-white">
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {form && (
        <Modal title={form.album ? "Edit album" : "New album"} onClose={() => setForm(null)}>
          <AlbumForm
            album={form.album}
            onSaved={(album) => {
              setData((d) => {
                if (!d) return d;
                const known = d.albums.some((a) => a.id === album.id);
                return {
                  ...d,
                  albums: known ? d.albums.map((a) => (a.id === album.id ? album : a)) : [album, ...d.albums],
                };
              });
              setOpenId(album.id);
              setForm(null);
            }}
            onDeleted={(id) => {
              setData((d) => d && { ...d, albums: d.albums.filter((a) => a.id !== id), transactions: d.transactions.map((t) => (t.album?.id === id ? { ...t, album: null } : t)) });
              setOpenId(null);
              setForm(null);
            }}
          />
        </Modal>
      )}
    </Page>
  );
}

function AlbumForm({ album, onSaved, onDeleted }: { album?: Album; onSaved: (a: Album) => void; onDeleted: (id: string) => void }) {
  const [name, setName] = useState(album?.name ?? "");
  const [icon, setIcon] = useState(album?.icon ?? "");
  const [place, setPlace] = useState(album?.place ?? "");
  const [startDate, setStartDate] = useState(album?.startDate ?? "");
  const [endDate, setEndDate] = useState(album?.endDate ?? "");
  const [notes, setNotes] = useState(album?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { album: saved } = await saveAlbum(album?.id ?? null, { name, icon, place, startDate: startDate || null, endDate: endDate || null, notes });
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
          <input required value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Langkawi trip" className={inputClass} />
        </Field>
        <Field label="Emoji">
          <input value={icon} maxLength={8} onChange={(e) => setIcon(e.target.value)} placeholder="🏝️" className={inputClass} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label="To">
          <input type="date" min={startDate || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <Field label="Place (optional)">
        <input value={place} maxLength={120} onChange={(e) => setPlace(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Notes (optional)">
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
      </Field>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? "Saving..." : album ? "Save changes" : "Create album"}
        </button>
        {album && (
          <ConfirmButton
            label="Delete album"
            confirm="Delete, keep its transactions"
            className={ghostClass}
            onConfirm={async () => {
              try {
                await deleteMoney("albums", album.id);
                onDeleted(album.id);
              } catch (err) {
                setError(messageOf(err));
              }
            }}
          />
        )}
      </div>
    </form>
  );
}
