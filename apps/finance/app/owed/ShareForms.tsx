"use client";

import { useId, useState, type FormEvent } from "react";
import { createShares, payShares, type Account, type OwedShare, type Transaction } from "@/lib/api";
import { displayPayee, toMoment } from "@/lib/finance";
import { dayOf, daysBetween, shortDay, today } from "@/lib/commitments";
import { SPLIT_METHODS, leftOn, signedLeft, splitBill, type SplitMethod } from "@/lib/shares";
import { formatMYR } from "@/lib/preferences";
import { Field, FormError, inputClass, messageOf, primaryClass, smallClass } from "@/app/components/ui";
import { Segmented } from "@/app/tax/ui";

// Forms for shared bills and claims, used on the Split & claims page and
// inside a transaction.

// The bill a split or claim belongs to, when it's already in the ledger.
export type Bill = { transactionId: string; title: string; date: string; total: number };

type Row = { person: string; value: string };

export function SplitForm({ bill, people, onSaved }: { bill?: Bill; people: string[]; onSaved: (shares: OwedShare[]) => void }) {
  const listId = useId();
  const [payer, setPayer] = useState<"me" | "them">("me");
  const [title, setTitle] = useState(bill?.title ?? "");
  const [date, setDate] = useState(bill?.date ?? today());
  const [total, setTotal] = useState(bill ? String(bill.total) : "");
  const [method, setMethod] = useState<SplitMethod>("EVEN");
  const [withMe, setWithMe] = useState(true);
  const [myParts, setMyParts] = useState("1");
  const [extra, setExtra] = useState("");
  const [rows, setRows] = useState<Row[]>([{ person: "", value: "" }]);
  const [theirName, setTheirName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = Number(total) || 0;
  const result = splitBill({
    total: amount,
    method,
    values: rows.map((r) => Number(r.value) || (method === "PARTS" && r.value === "" ? 1 : 0)),
    mine: method === "PARTS" ? Number(myParts) || 0 : withMe ? 1 : 0,
    extra: Number(extra) || 0,
  });
  const over = payer === "me" && result.yours < -0.005;
  const unit = SPLIT_METHODS.find((m) => m.id === method)!.unit;
  const change = (i: number, patch: Partial<Row>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const named = rows.map((r, i) => ({ person: r.person.trim(), amount: result.shares[i] })).filter((r) => r.person && r.amount > 0);
    if (payer === "me" && over) return setError("The shares add up to more than the bill.");
    if (payer === "me" && !named.length) return setError("Add at least one person with a share.");
    setSaving(true);
    try {
      const { shares } = await createShares({
        kind: "SPLIT",
        direction: payer === "me" ? "IN" : "OUT",
        title,
        date,
        transactionId: bill?.transactionId ?? null,
        shares: payer === "me" ? named : [{ person: theirName, amount }],
      });
      onSaved(shares);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <datalist id={listId}>
        {people.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {!bill && (
        <>
          <Segmented
            label="Who paid"
            options={[
              { id: "me", label: "I paid" },
              { id: "them", label: "Someone else paid" },
            ]}
            value={payer}
            onChange={setPayer}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="What for" className="sm:col-span-3">
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Dinner at Nasi Kandar Deen" className={inputClass} />
            </Field>
            <Field label={payer === "me" ? "Whole bill (RM)" : "Your share (RM)"}>
              <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={total} onChange={(e) => setTotal(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Date">
              <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            {payer === "them" && (
              <Field label="Who paid">
                <input required list={listId} value={theirName} onChange={(e) => setTheirName(e.target.value)} placeholder="Name" className={inputClass} />
              </Field>
            )}
          </div>
          {payer === "me" && (
            <p className="text-xs text-slate-400">Paid from one of your accounts? Split it from the transaction instead, so paybacks come off the right category.</p>
          )}
        </>
      )}

      {payer === "me" && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented label="How to split" options={SPLIT_METHODS} value={method} onChange={setMethod} />
            {method === "EVEN" && (
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" checked={withMe} onChange={(e) => setWithMe(e.target.checked)} className="h-4 w-4 accent-cyan-400" />
                I&apos;m part of it
              </label>
            )}
          </div>

          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <input aria-label={`Person ${i + 1}`} list={listId} value={r.person} onChange={(e) => change(i, { person: e.target.value })} placeholder="Name" className={`${inputClass} min-w-0 flex-1`} />
                {method !== "EVEN" && (
                  <input
                    aria-label={`${r.person || `Person ${i + 1}`}, ${unit}`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={r.value}
                    onChange={(e) => change(i, { value: e.target.value })}
                    placeholder={method === "PARTS" ? "1" : unit}
                    className={`${inputClass} !w-24`}
                  />
                )}
                <span className="w-24 shrink-0 text-right text-sm tabular-nums text-slate-200">{formatMYR(result.shares[i] ?? 0)}</span>
                <button type="button" aria-label={`Remove person ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((list) => list.filter((_, j) => j !== i))} className="px-1 text-slate-400 hover:text-white disabled:opacity-30">
                  ✕
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2 pt-1">
              <button type="button" onClick={() => setRows((list) => [...list, { person: "", value: "" }])} className={smallClass}>
                + Person
              </button>
              {method === "PARTS" && (
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  Your parts
                  <input type="number" min="0" step="any" value={myParts} onChange={(e) => setMyParts(e.target.value)} className={`${inputClass} !w-20`} />
                </label>
              )}
              {method === "AMOUNT" && (
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  Tax and service on top, %
                  <input type="number" min="0" max="100" step="any" placeholder="0" value={extra} onChange={(e) => setExtra(e.target.value)} className={`${inputClass} !w-20`} />
                </label>
              )}
            </div>
          </div>

          <p className={`flex justify-between rounded-2xl px-4 py-3 text-sm ${over ? "bg-rose-400/10 text-rose-300" : "bg-white/5 text-slate-300"}`} aria-live="polite">
            <span>{over ? "! Over the bill by" : `Your share of ${formatMYR(amount)}`}</span>
            <span className="font-semibold tabular-nums text-white">{formatMYR(Math.abs(result.yours))}</span>
          </p>
        </>
      )}

      <FormError>{error}</FormError>
      <button type="submit" disabled={saving || amount <= 0} className={primaryClass}>
        {saving ? "Saving..." : payer === "me" ? "Save split" : "Save what I owe"}
      </button>
    </form>
  );
}

export function ClaimForm({ bill, people, onSaved }: { bill?: Bill; people: string[]; onSaved: (shares: OwedShare[]) => void }) {
  const listId = useId();
  const [title, setTitle] = useState(bill?.title ?? "");
  const [date, setDate] = useState(bill?.date ?? today());
  const [amount, setAmount] = useState(bill ? String(bill.total) : "");
  const [person, setPerson] = useState(people[0] ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (bill && Number(amount) > bill.total) return setError("You can't claim more than you paid.");
    setSaving(true);
    try {
      const { shares } = await createShares({
        kind: "CLAIM",
        direction: "IN",
        title,
        date,
        transactionId: bill?.transactionId ?? null,
        shares: [{ person, amount: Number(amount) }],
      });
      onSaved(shares);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <datalist id={listId}>
        {[...new Set([...people, "Employer", "Insurer"])].map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <div className="grid gap-3 sm:grid-cols-2">
        {!bill && (
          <Field label="What for" className="sm:col-span-2">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Grab to client office" className={inputClass} />
          </Field>
        )}
        <Field label="Who pays you back">
          <input required list={listId} value={person} onChange={(e) => setPerson(e.target.value)} placeholder="e.g. Employer" className={inputClass} />
        </Field>
        <Field label="Amount you're claiming (RM)">
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Field>
        {!bill && (
          <Field label="Date paid">
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
        )}
      </div>
      <p className="text-xs text-slate-400">It counts as your spending until the money comes back.</p>
      <FormError>{error}</FormError>
      <button type="submit" disabled={saving} className={primaryClass}>
        {saving ? "Saving..." : "Save claim"}
      </button>
    </form>
  );
}

// Marks one share (all or part of it) or everything with one person as paid.
export function SettleForm({
  shares,
  accounts,
  transactions,
  onDone,
}: {
  shares: OwedShare[];
  accounts: Account[];
  transactions: Transaction[];
  // Balances or transactions may have changed too.
  onDone: (shares: OwedShare[], ledgerChanged: boolean) => void;
}) {
  const single = shares.length === 1 ? shares[0] : null;
  const net = shares.reduce((s, x) => s + signedLeft(x), 0);
  const [part, setPart] = useState(single ? String(leftOn(single)) : "");
  const [how, setHow] = useState<"mark" | "log" | "match">("mark");
  const [accountId, setAccountId] = useState(accounts.find((a) => a.type !== "INVESTMENT" && a.type !== "CREDIT_CARD")?.id ?? accounts[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [paybackId, setPaybackId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = single ? Number(part) || 0 : Math.abs(net);
  // Money that came in lately and could be this, closest amount first.
  const candidates = transactions
    .filter((tx) => tx.type === "INCOME" && !tx.isPayback && daysBetween(dayOf(tx.date), today()) <= 120)
    .sort((a, b) => Math.abs(Number(a.amount) - amount) - Math.abs(Number(b.amount) - amount) || b.date.localeCompare(a.date))
    .slice(0, 30);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { shares: next } = await payShares({
        ids: shares.map((s) => s.id),
        ...(single ? { amount } : {}),
        ...(how === "log" ? { log: { accountId, date: toMoment(date) } } : {}),
        ...(how === "match" ? { paybackId } : {}),
      });
      onDone(next, how !== "mark");
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  const options: { id: typeof how; label: string; hint: string }[] = [
    { id: "mark", label: "Just mark it paid", hint: "Nothing is added to your accounts" },
    {
      id: "log",
      label: net >= 0 ? "Add the money to an account" : "Take the money from an account",
      hint: net >= 0 ? "Comes off your spending, not counted as income" : "Counted as your spending",
    },
    ...(net > 0 ? [{ id: "match" as const, label: "It's already in my transactions", hint: "Marks that row as money coming back, not income" }] : []),
  ];

  return (
    <form onSubmit={submit} className="space-y-5">
      {single ? (
        <Field label={net >= 0 ? "Paid to you (RM)" : "You paid (RM)"} hint={`${formatMYR(leftOn(single))} is still owed. Enter less for a part payment.`}>
          <input required type="number" inputMode="decimal" min="0.01" max={leftOn(single)} step="0.01" value={part} onChange={(e) => setPart(e.target.value)} className={inputClass} />
        </Field>
      ) : (
        <p className="rounded-2xl bg-white/5 px-4 py-3 text-sm text-slate-300">
          {Math.abs(net) < 0.005 ? "It evens out, so no money changes hands." : net > 0 ? "They pay you " : "You pay them "}
          {Math.abs(net) >= 0.005 && <span className="font-semibold tabular-nums text-white">{formatMYR(Math.abs(net))}</span>}
          {Math.abs(net) >= 0.005 && ` for ${shares.length} bills.`}
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm text-slate-300">What happened with the money?</legend>
        {options.map((o) => (
          <label key={o.id} className={`flex cursor-pointer gap-3 rounded-2xl border p-3 ${how === o.id ? "border-cyan-400/60 bg-cyan-400/5" : "border-white/10 hover:bg-white/5"}`}>
            <input type="radio" name="how" checked={how === o.id} onChange={() => setHow(o.id)} className="mt-1 accent-cyan-400" />
            <span>
              <span className="block text-sm font-medium text-white">{o.label}</span>
              <span className="block text-xs text-slate-400">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {how === "log" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Account">
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
      )}
      {how === "match" && (
        <Field label="Which one?" hint="Money in from the last 4 months, closest amount first">
          <select required value={paybackId} onChange={(e) => setPaybackId(e.target.value)} className={inputClass}>
            <option value="">Choose a transaction</option>
            {candidates.map((tx) => (
              <option key={tx.id} value={tx.id}>
                {formatMYR(Number(tx.amount))} · {shortDay(dayOf(tx.date))} · {displayPayee(tx).slice(0, 40)}
              </option>
            ))}
          </select>
        </Field>
      )}

      <FormError>{error}</FormError>
      <button type="submit" disabled={saving} className={primaryClass}>
        {saving ? "Saving..." : "Mark as paid"}
      </button>
    </form>
  );
}
