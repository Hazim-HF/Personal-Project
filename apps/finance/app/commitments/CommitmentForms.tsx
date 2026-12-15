"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { deleteMoney, savePlan, savePlanned, type Account, type Category, type PaymentPlan, type PlannedPayment } from "@/lib/api";
import { toMoment } from "@/lib/finance";
import { REPEATS, followingDate, paymentsDue, planProgress, repeatId, shortDay, today, type Upcoming, dueText } from "@/lib/commitments";
import { formatMYR } from "@/lib/preferences";
import { formatRM } from "@/app/dashboard/charts";
import { CategoryOptions, ConfirmButton, Field, FormError, ghostClass, inputClass, messageOf, primaryClass, smallClass } from "@/app/components/ui";
import { Line, Segmented } from "@/app/tax/ui";

// Forms for planned payments, instalments and loans, and the row that shows
// one payment coming up.

const round = (v: number) => Math.round(v * 100) / 100;

export function UpcomingRow({ item, children }: { item: Upcoming; children?: ReactNode }) {
  const late = item.day < today();
  return (
    <li className="flex items-center gap-3 py-3">
      <span aria-hidden className={`w-12 shrink-0 rounded-xl border py-1.5 text-center text-xs leading-tight ${late ? "border-amber-300/40 text-amber-200" : "border-white/10 text-slate-300"}`}>
        {shortDay(item.day)
          .split(" ")
          .map((part, i) => (
            <span key={i} className={`block ${i === 0 ? "text-base font-semibold text-white" : ""}`}>
              {part}
            </span>
          ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-white">{item.name}</span>
        <span className={`block truncate text-xs ${late ? "text-amber-300" : "text-slate-400"}`}>
          {late && "! "}
          {dueText(item.day)} · {item.detail}
        </span>
      </span>
      <span className={`shrink-0 text-sm font-semibold tabular-nums ${item.income ? "text-emerald-400" : "text-white"}`}>
        {item.income && "+"}
        {formatRM(item.amount)}
      </span>
      {children}
    </li>
  );
}

function AccountOptions({ accounts }: { accounts: Account[] }) {
  return accounts.map((a) => (
    <option key={a.id} value={a.id}>
      {a.name}
    </option>
  ));
}

const payable = (accounts: Account[]) => accounts.filter((a) => a.type !== "LOAN" && a.type !== "INVESTMENT");

// What a new planned payment starts from, when it was found in your spending.
export type PlannedStart = { name: string; amount: number; nextDueDate: string; kind: PlannedPayment["kind"]; accountId?: string; categoryId?: string };

export function PlannedForm({
  planned,
  start,
  accounts,
  categories,
  onSaved,
  onDeleted,
}: {
  planned?: PlannedPayment;
  start?: PlannedStart;
  accounts: Account[];
  categories: Category[];
  onSaved: (p: PlannedPayment) => void;
  onDeleted: (id: string) => void;
}) {
  const [kind, setKind] = useState<PlannedPayment["kind"]>(planned?.kind ?? start?.kind ?? "BILL");
  const [name, setName] = useState(planned?.name ?? start?.name ?? "");
  const [amount, setAmount] = useState(planned ? String(planned.amount) : start ? String(start.amount) : "");
  const [accountId, setAccountId] = useState(planned?.account.id ?? start?.accountId ?? payable(accounts)[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(planned?.category?.id ?? start?.categoryId ?? "");
  const [repeat, setRepeat] = useState(planned ? repeatId(planned) : "MONTHLY-1");
  const [nextDueDate, setNextDueDate] = useState(planned?.nextDueDate ?? start?.nextDueDate ?? today());
  const [endDate, setEndDate] = useState(planned?.endDate ?? "");
  const [isActive, setIsActive] = useState(planned?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    // A repeat that isn't in the list keeps what it had.
    const every = REPEATS.find((r) => r.id === repeat) ?? planned!;
    try {
      const { planned: saved } = await savePlanned(planned?.id ?? null, {
        kind,
        name,
        amount: Number(amount),
        accountId,
        categoryId: categoryId || null,
        frequency: every.frequency,
        interval: every.interval,
        nextDueDate,
        endDate: endDate || null,
        isActive,
      });
      onSaved(saved);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Segmented
        label="What it is"
        options={[
          { id: "BILL", label: "Bill" },
          { id: "SUBSCRIPTION", label: "Subscription" },
          { id: "INCOME", label: "Income" },
        ]}
        value={kind}
        onChange={(next) => {
          if ((next === "INCOME") !== (kind === "INCOME")) setCategoryId("");
          setKind(next);
        }}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <input required value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={kind === "INCOME" ? "e.g. Salary" : "e.g. Rent"} className={inputClass} />
        </Field>
        <Field label="Amount (RM)">
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Repeats">
          <select value={repeat} onChange={(e) => setRepeat(e.target.value)} className={inputClass}>
            {REPEATS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
            {!REPEATS.some((r) => r.id === repeat) && <option value={repeat}>As it is now</option>}
          </select>
        </Field>
        <Field label="Next date">
          <input required type="date" value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Ends on (optional)">
          <input type="date" min={nextDueDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label={kind === "INCOME" ? "Paid into" : "Paid from"}>
          <select required value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            <AccountOptions accounts={payable(accounts)} />
          </select>
        </Field>
        <Field label="Category">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            <option value="">Uncategorized</option>
            <CategoryOptions categories={categories.filter((c) => c.type === (kind === "INCOME" ? "INCOME" : "EXPENSE"))} />
          </select>
        </Field>
      </div>
      {planned && (
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={!isActive} onChange={(e) => setIsActive(!e.target.checked)} className="h-4 w-4 accent-cyan-400" />
          Paused: keep it, but don&apos;t count it
        </label>
      )}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? "Saving..." : "Save"}
        </button>
        {planned && (
          <ConfirmButton
            label="Delete"
            className={ghostClass}
            disabled={saving}
            onConfirm={async () => {
              try {
                await deleteMoney("planned", planned.id);
                onDeleted(planned.id);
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

export function PlanForm({
  plan,
  kind,
  accounts,
  categories,
  onSaved,
  onDeleted,
}: {
  plan?: PaymentPlan;
  kind: PaymentPlan["kind"];
  accounts: Account[];
  categories: Category[];
  onSaved: (p: PaymentPlan) => void;
  onDeleted: (id: string) => void;
}) {
  const loan = kind === "LOAN";
  const [name, setName] = useState(plan?.name ?? "");
  const [principal, setPrincipal] = useState(plan ? String(plan.principal) : "");
  const [fee, setFee] = useState(plan?.fee ? String(plan.fee) : "");
  const [rateType, setRateType] = useState<PaymentPlan["rateType"]>(plan?.rateType ?? "FLAT");
  const [rate, setRate] = useState(plan?.rate ? String(plan.rate) : "");
  const [payments, setPayments] = useState(plan ? String(plan.payments) : loan ? "" : "3");
  const [frequency, setFrequency] = useState<PaymentPlan["frequency"]>(plan?.frequency ?? "MONTHLY");
  const [firstDate, setFirstDate] = useState(plan?.firstDate ?? today());
  const [paidCount, setPaidCount] = useState(plan ? String(plan.paidCount) : "");
  const [extraPaid, setExtraPaid] = useState(plan?.extraPaid ? String(plan.extraPaid) : "");
  const [accountId, setAccountId] = useState(plan?.account?.id ?? "");
  const [categoryId, setCategoryId] = useState(plan?.category?.id ?? "");
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const count = Math.min(Math.max(Math.round(Number(payments) || 0), 0), 600);
  const dueByNow = count && firstDate ? paymentsDue(firstDate, count, frequency) : 0;
  const figures = {
    kind,
    principal: Number(principal) || 0,
    fee: loan ? 0 : Number(fee) || 0,
    rateType,
    rate: loan ? Number(rate) || 0 : 0,
    payments: count,
    frequency,
    firstDate,
    // Left empty, it's the payments that should have been made by now.
    paidCount: paidCount === "" ? dueByNow : Math.min(Math.round(Number(paidCount)), count),
    extraPaid: Number(extraPaid) || 0,
    closedAt: plan?.closedAt ?? null,
  };
  const preview = figures.principal > 0 && count > 0 && firstDate ? planProgress(figures) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { plan: saved } = await savePlan(plan?.id ?? null, {
        ...figures,
        name,
        accountId: accountId || null,
        categoryId: categoryId || null,
        notes,
      });
      onSaved(saved);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <input required value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={loan ? "e.g. Car loan" : "e.g. Laptop on SPayLater"} className={inputClass} />
        </Field>
        <Field label={loan ? "Amount borrowed (RM)" : "Price (RM)"}>
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={principal} onChange={(e) => setPrincipal(e.target.value)} className={inputClass} />
        </Field>
        {loan ? (
          <Field label="Interest or profit rate (% a year)">
            <input required type="number" inputMode="decimal" min="0" max="100" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClass} />
          </Field>
        ) : (
          <Field label="Fees in total (RM, optional)">
            <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={fee} onChange={(e) => setFee(e.target.value)} className={inputClass} />
          </Field>
        )}
      </div>
      {loan && (
        <div>
          <Segmented
            label="How the rate works"
            options={[
              { id: "FLAT", label: "Flat rate" },
              { id: "REDUCING", label: "Reducing balance" },
            ]}
            value={rateType}
            onChange={setRateType}
          />
          <p className="mt-1 text-xs text-slate-400">
            {rateType === "FLAT" ? "Charged on the whole amount for the whole time, like most car and personal loans." : "Charged on what's still owed, like most home loans."}
          </p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Number of payments" hint={loan ? "9 years monthly is 108" : undefined}>
          <input required type="number" inputMode="numeric" min="1" max="600" step="1" value={payments} onChange={(e) => setPayments(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Paid">
          <select value={frequency} onChange={(e) => setFrequency(e.target.value as PaymentPlan["frequency"])} className={inputClass}>
            <option value="MONTHLY">Every month</option>
            <option value="BIWEEKLY">Every 2 weeks</option>
            <option value="WEEKLY">Every week</option>
          </select>
        </Field>
        <Field label="First payment on">
          <input required type="date" value={firstDate} onChange={(e) => setFirstDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Payments made so far" hint={paidCount === "" && dueByNow > 0 ? `${dueByNow} by now, going by the dates` : undefined}>
          <input type="number" inputMode="numeric" min="0" max={count || 600} step="1" placeholder={String(dueByNow)} value={paidCount} onChange={(e) => setPaidCount(e.target.value)} className={inputClass} />
        </Field>
        {(loan || plan) && (
          <Field label="Paid on top so far (RM, optional)">
            <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={extraPaid} onChange={(e) => setExtraPaid(e.target.value)} className={inputClass} />
          </Field>
        )}
        <Field label="Paid from (optional)">
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            <option value="">Not set</option>
            <AccountOptions accounts={payable(accounts)} />
          </select>
        </Field>
        <Field label="Category (optional)">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            <option value="">Uncategorized</option>
            <CategoryOptions categories={categories.filter((c) => c.type === "EXPENSE")} />
          </select>
        </Field>
      </div>
      <Field label="Notes (optional)">
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Agreement number, who to call" className={inputClass} />
      </Field>
      {preview && (
        <dl className="space-y-1.5 rounded-2xl bg-white/5 px-4 py-3 text-sm" aria-live="polite">
          <Line label="Each payment" value={formatMYR(preview.each)} strong />
          <Line label={loan ? "Interest or profit" : "Fees"} value={formatMYR(preview.cost)} muted />
          <Line label={loan && rateType === "REDUCING" ? "Still owed, without future interest" : "Still to pay"} value={formatMYR(preview.left)} muted />
          {preview.lastDue && <Line label="Last payment" value={shortDay(preview.lastDue, true)} muted />}
        </dl>
      )}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? "Saving..." : "Save"}
        </button>
        {plan && (
          <ConfirmButton
            label="Delete"
            className={ghostClass}
            disabled={saving}
            onConfirm={async () => {
              try {
                await deleteMoney("plans", plan.id);
                onDeleted(plan.id);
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

// Records one payment. Statement imports bring the transaction in by
// themselves, so adding it to an account is a choice and not the default.
export function PayForm({
  planned,
  plan,
  accounts,
  onPlanned,
  onPlan,
}: {
  planned?: PlannedPayment;
  plan?: PaymentPlan;
  accounts: Account[];
  onPlanned: (p: PlannedPayment) => void;
  onPlan: (p: PaymentPlan) => void;
}) {
  const progress = plan ? planProgress(plan) : null;
  const normal = planned ? planned.amount : round(Math.min(progress!.each, progress!.left));
  const [what, setWhat] = useState<"next" | "extra" | "off">("next");
  const [amount, setAmount] = useState(String(normal));
  const [log, setLog] = useState(false);
  const [accountId, setAccountId] = useState(planned?.account.id ?? plan?.account?.id ?? payable(accounts)[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const income = planned?.kind === "INCOME";

  function pick(next: typeof what) {
    setWhat(next);
    setAmount(next === "next" ? String(normal) : next === "off" ? String(round(progress!.left)) : "");
  }

  async function run(action: () => Promise<void>) {
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    run(async () => {
      if (planned) {
        const { planned: saved } = await savePlanned(planned.id, {
          nextDueDate: followingDate(planned),
          ...(log ? { log: { date: toMoment(date), amount: value } } : {}),
        });
        onPlanned(saved);
        return;
      }
      if (what === "extra" && value > progress!.left + 0.005) {
        setError(`Only ${formatMYR(progress!.left)} is left.`);
        setSaving(false);
        return;
      }
      const { plan: saved } = await savePlan(plan!.id, {
        ...(what === "next" ? { paidCount: plan!.paidCount + 1 } : what === "extra" ? { extraPaid: round(plan!.extraPaid + value) } : { closedAt: date }),
        ...(log ? { log: { accountId, amount: value, date: toMoment(date) } } : {}),
      });
      onPlan(saved);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {plan && (
        <Segmented
          label="What you paid"
          options={[
            { id: "next", label: "Next payment" },
            { id: "extra", label: "Extra" },
            { id: "off", label: "Pay it off" },
          ]}
          value={what}
          onChange={pick}
        />
      )}
      <p className="text-sm text-slate-300">
        {planned
          ? `Due ${shortDay(planned.nextDueDate, true)}. The next one moves to ${shortDay(followingDate(planned), true)}.`
          : what === "next"
            ? `Payment ${plan!.paidCount + 1} of ${plan!.payments}.`
            : what === "extra"
              ? "Comes off what you owe and ends it sooner. The payment itself stays the same."
              : "Closes it from that day. Your bank may quote a different figure to settle early, so type what you paid."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (RM)">
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} disabled={!log && what === "next"} />
        </Field>
        <Field label="Date">
          <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} disabled={!log && what !== "off"} />
        </Field>
      </div>
      <label className="flex cursor-pointer gap-3 rounded-2xl border border-white/10 p-3">
        <input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} className="mt-1 h-4 w-4 accent-cyan-400" />
        <span>
          <span className="block text-sm font-medium text-white">Add it to my transactions too</span>
          <span className="block text-xs text-slate-400">Leave this off if it will come in with a bank statement, or it would be counted twice.</span>
        </span>
      </label>
      {log && plan && (
        <Field label="Paid from">
          <select required value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            <AccountOptions accounts={payable(accounts)} />
          </select>
        </Field>
      )}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? "Saving..." : what === "off" ? "Mark as paid off" : income ? "Mark as received" : "Mark as paid"}
        </button>
        {planned && (
          <button
            type="button"
            disabled={saving}
            className={smallClass}
            onClick={() => run(async () => onPlanned((await savePlanned(planned.id, { nextDueDate: followingDate(planned) })).planned))}
          >
            Skip this one
          </button>
        )}
      </div>
    </form>
  );
}
