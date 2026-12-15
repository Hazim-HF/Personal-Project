"use client";

import { useState, type FormEvent } from "react";
import { fixBalance, updateAccount, type Account, type AccountType } from "@/lib/api";
import { toMoment } from "@/lib/finance";
import { today } from "@/lib/commitments";
import { formatMYR } from "@/lib/preferences";
import { ConfirmButton, Field, FormError, Modal, ghostClass, inputClass, messageOf, primaryClass } from "@/app/components/ui";
import { Segmented } from "@/app/tax/ui";

// Changes to one account: its details, card dates, real balance, or putting
// it away when it's no longer used.
export default function AccountEditor({
  account,
  types,
  onSaved,
  onClose,
}: {
  account: Account;
  types: { id: AccountType; label: string }[];
  // `ledger` when a transaction was added as well.
  onSaved: (account: Account, ledger?: boolean) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"details" | "balance">("details");
  return (
    <Modal title={account.name} subtitle="Edit account" onClose={onClose}>
      <Segmented
        label="What to change"
        options={[
          { id: "details", label: "Details" },
          { id: "balance", label: "Fix balance" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="mt-5">{tab === "details" ? <Details account={account} types={types} onSaved={onSaved} /> : <Balance account={account} onSaved={onSaved} />}</div>
    </Modal>
  );
}

function Details({ account, types, onSaved }: { account: Account; types: { id: AccountType; label: string }[]; onSaved: (a: Account) => void }) {
  const [name, setName] = useState(account.name);
  const [type, setType] = useState(account.type);
  const [institution, setInstitution] = useState(account.institution ?? "");
  const [notes, setNotes] = useState(account.notes ?? "");
  const [statementDay, setStatementDay] = useState(account.statementDay ? String(account.statementDay) : "");
  const [dueBy, setDueBy] = useState<"day" | "after">(account.dueAfterDays ? "after" : "day");
  const [due, setDue] = useState(String(account.dueAfterDays ?? account.dueDay ?? ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = type === "CREDIT_CARD";

  async function save(changes: Parameters<typeof updateAccount>[1]) {
    setSaving(true);
    setError(null);
    try {
      onSaved((await updateAccount(account.id, changes)).account);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    save({
      name,
      type,
      institution,
      notes,
      statementDay: card && statementDay ? statementDay : null,
      dueDay: card && dueBy === "day" && due ? due : null,
      dueAfterDays: card && dueBy === "after" && due ? due : null,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <input required value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Type">
          <select value={type} onChange={(e) => setType(e.target.value as AccountType)} className={inputClass}>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Bank or provider">
          <input value={institution} maxLength={120} onChange={(e) => setInstitution(e.target.value)} className={inputClass} />
        </Field>
      </div>

      {card && (
        <fieldset className="space-y-3 rounded-2xl border border-white/10 p-4">
          <legend className="px-2 text-sm text-slate-300">Card bill</legend>
          <Field label="Statement closes on day" hint="Day of the month, printed on your statement. Use 31 for the last day.">
            <input type="number" inputMode="numeric" min="1" max="31" step="1" placeholder="e.g. 12" value={statementDay} onChange={(e) => setStatementDay(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Payment due">
              <select value={dueBy} onChange={(e) => setDueBy(e.target.value as "day" | "after")} className={inputClass}>
                <option value="day">On a day of the month</option>
                <option value="after">Days after the statement</option>
              </select>
            </Field>
            <Field label={dueBy === "day" ? "Day of the month" : "Number of days"}>
              <input type="number" inputMode="numeric" min="1" max={dueBy === "day" ? 31 : 60} step="1" placeholder={dueBy === "day" ? "e.g. 2" : "e.g. 20"} value={due} onChange={(e) => setDue(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <p className="text-xs text-slate-400">With these set, the app works out what&apos;s due on the closed statement and what belongs to the next one.</p>
        </fieldset>
      )}

      <Field label="Notes (optional)">
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Branch, joint holder, annual fee waiver. Don't keep passwords or PINs here." className={inputClass} />
      </Field>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? "Saving..." : "Save changes"}
        </button>
        <ConfirmButton
          label="Archive"
          confirm="Yes, archive it"
          disabled={saving}
          className={ghostClass}
          onConfirm={() => save({ isArchived: true })}
        />
      </div>
      <p className="text-xs text-slate-400">Archiving hides the account and takes its balance out of your net worth. Its transactions stay, and you can bring it back any time.</p>
    </form>
  );
}

function Balance({ account, onSaved }: { account: Account; onSaved: (a: Account, ledger?: boolean) => void }) {
  const debt = account.type === "CREDIT_CARD" || account.type === "LOAN";
  // Debts are stored below zero but typed as what you owe.
  const shown = debt ? -Number(account.balance) : Number(account.balance);
  const [value, setValue] = useState(shown.toFixed(2));
  const [log, setLog] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const target = debt ? -Number(value) : Number(value);
  const diff = Math.round((target - Number(account.balance)) * 100) / 100;
  const ready = value !== "" && Number.isFinite(target) && diff !== 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fixBalance(account.id, { balance: target.toFixed(2), log, date: toMoment(today()) });
      onSaved(res.account, log);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={debt ? "What you really owe (RM)" : "What's really in it (RM)"} hint={`The app has ${formatMYR(shown)}`}>
        <input required type="number" inputMode="decimal" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} className={inputClass} />
      </Field>
      {ready && (
        <p className="rounded-2xl bg-white/5 px-4 py-3 text-sm text-slate-300" aria-live="polite">
          That&apos;s <span className="font-semibold tabular-nums text-white">{formatMYR(Math.abs(diff))}</span> {debt === diff > 0 ? "less" : "more"} {debt ? "owed " : ""}than the app has.
        </p>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm text-slate-300">How should the difference be recorded?</legend>
        {[
          { id: false, label: "Just correct the balance", hint: "Nothing shows up in your spending or income" },
          { id: true, label: diff >= 0 ? "As income I forgot to record" : "As spending I forgot to record", hint: "Adds a transaction called “Balance correction”, dated today" },
        ].map((o) => (
          <label key={String(o.id)} className={`flex cursor-pointer gap-3 rounded-2xl border p-3 ${log === o.id ? "border-cyan-400/60 bg-cyan-400/5" : "border-white/10 hover:bg-white/5"}`}>
            <input type="radio" name="log" checked={log === o.id} onChange={() => setLog(o.id)} className="mt-1 accent-cyan-400" />
            <span>
              <span className="block text-sm font-medium text-white">{o.label}</span>
              <span className="block text-xs text-slate-400">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <FormError>{error}</FormError>
      <button type="submit" disabled={saving || !ready} className={primaryClass}>
        {saving ? "Saving..." : "Fix balance"}
      </button>
    </form>
  );
}
