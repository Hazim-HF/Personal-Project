"use client";

import { useMemo, useState, type FormEvent } from "react";
import { deleteMoney, getAccounts, getPreferences, getTransactions, savePayRate, type PayRate, type User } from "@/lib/api";
import { monthKey, monthLabel } from "@/lib/finance";
import { categoryOf, keyOf, shiftMonth, spendableTransactions, sum } from "@/lib/insights";
import {
  formatHours,
  formatMYR,
  hourlyOn,
  monthlyPay,
  plainHourly,
  setHours,
  setPayRates,
  trueHourly,
  usePreferences,
} from "@/lib/preferences";
import { Bar, ConfirmButton, Field, FormError, Page, ghostClass, inputClass, messageOf, primaryClass, smallClass, usePageData } from "@/app/components/ui";
import { Card, Figure, Segmented } from "@/app/tax/ui";

// Prices in hours of work: what an hour really earns you, and what things
// cost at that rate.

const PERIODS: { id: PayRate["period"]; label: string }[] = [
  { id: "MONTH", label: "Monthly" },
  { id: "HOUR", label: "Hourly" },
  { id: "YEAR", label: "Yearly" },
];
const PERIOD_WORD = { MONTH: "a month", HOUR: "an hour", YEAR: "a year" };
const EXAMPLES = [15, 100, 500, 2000];
const TOP = 8;

async function load(user: User) {
  const [prefs, accounts, transactions] = await Promise.all([getPreferences(), getAccounts(), getTransactions({ all: true })]);
  return {
    rates: prefs.payRates,
    accounts: accounts.accounts,
    transactions: transactions.transactions,
    ownerFirstName: user.name.trim().split(/\s+/)[0]?.toUpperCase() ?? "",
  };
}

export default function HoursPage() {
  const { data, setData, error } = usePageData(load);
  const { hours: showingHours } = usePreferences();
  const [editing, setEditing] = useState<PayRate | "new" | null>(null);
  const [price, setPrice] = useState("");
  const [span, setSpan] = useState<"this" | "last">("this");
  const [removeError, setRemoveError] = useState<string | null>(null);

  const rates = useMemo(() => [...(data?.rates ?? [])].sort((a, b) => b.fromMonth.localeCompare(a.fromMonth)), [data]);
  const current = rates.find((r) => r.fromMonth <= monthKey(new Date())) ?? rates[rates.length - 1] ?? null;
  const rate = hourlyOn(rates);

  function replaceRates(next: PayRate[]) {
    setData((d) => d && { ...d, rates: next });
    setPayRates(next);
  }

  // The month's spending, each purchase at the rate of its own month.
  const month = span === "this" ? monthKey(new Date()) : shiftMonth(monthKey(new Date()), -1);
  const spent = useMemo(() => {
    if (!data || !data.rates.length) return null;
    const txs = spendableTransactions(data.accounts, data.transactions, data.ownerFirstName).filter(
      (tx) => tx.type === "EXPENSE" && keyOf(tx) === month
    );
    const perHour = hourlyOn(data.rates, `${month}-15`);
    if (perHour <= 0) return null;
    const groups = new Map<string, number>();
    for (const tx of txs) groups.set(categoryOf(tx), (groups.get(categoryOf(tx)) ?? 0) + Number(tx.amount));
    const rows = [...groups].map(([name, value]) => ({ name, value, hours: value / perHour })).sort((a, b) => b.value - a.value);
    return { rows, total: sum(txs), hours: sum(txs) / perHour };
  }, [data, month]);

  const worked = current ? (current.hoursPerWeek + current.extraHoursPerWeek) * (52 / 12) : 0;
  const typed = Number(price);

  return (
    <Page
      title="Work hours"
      subtitle="See what things cost in hours of your life instead of ringgit, worked out from what you take home."
      loading={!data}
      error={error}
      actions={
        rates.length > 0 && (
          <button onClick={() => setEditing("new")} className={ghostClass}>
            My pay changed
          </button>
        )
      }
    >
      {data && rates.length === 0 && (
        <Card title="Your pay" subtitle="Use what reaches your account after EPF, SOCSO and tax. It's only used for this and stays in your own database.">
          <RateForm existing={[]} onSaved={replaceRates} />
        </Card>
      )}

      {data && current && (
        <div className="space-y-6">
          <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-7">
            <p className="text-sm text-slate-400">An hour of your life brings in</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{formatMYR(rate)}</p>
            <p className="mt-2 text-sm text-slate-400">
              {current.extraHoursPerWeek > 0 || current.extraCostsPerMonth > 0
                ? `${formatMYR(plainHourly(current))} on paper, before the unpaid time and costs around the job`
                : "Add your commute and other unpaid time for a truer figure"}
            </p>
            <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 border-t border-white/10 pt-4">
              <span className="min-w-0">
                <span className="block font-medium text-white">Show amounts in hours</span>
                <span className="block text-sm text-slate-400">Across the dashboard, plan, reports and transactions. The clock at the top flips it too.</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={showingHours}
                onChange={(e) => setHours(e.target.checked)}
                className="h-6 w-6 shrink-0 accent-cyan-400"
              />
            </label>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="What would it cost you?">
              <Field label="Price (RM)">
                <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="e.g. 249" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
              </Field>
              {typed > 0 && rate > 0 ? (
                <p className="mt-4 text-sm text-slate-300" aria-live="polite">
                  <span className="text-3xl font-semibold tabular-nums text-white">{formatHours(typed / rate)}</span> of work
                  <span className="mt-1 block text-slate-400">
                    {worked > 0 && `${((typed / rate / worked) * 100).toFixed(typed / rate / worked < 0.1 ? 1 : 0)}% of a month of it`}
                  </span>
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-white/5 text-sm">
                  {EXAMPLES.map((v) => (
                    <li key={v} className="flex justify-between gap-3 py-2">
                      <span className="text-slate-400">RM {v.toLocaleString("en-MY")}</span>
                      <span className="font-medium tabular-nums text-white">{rate > 0 ? formatHours(v / rate) : "—"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              title="What you worked for"
              right={
                <Segmented
                  label="Month"
                  options={[
                    { id: "this", label: "This month" },
                    { id: "last", label: "Last month" },
                  ]}
                  value={span}
                  onChange={setSpan}
                />
              }
            >
              {!spent || spent.rows.length === 0 ? (
                <p className="py-4 text-sm text-slate-400">No purchases in this month yet.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Figure label="Purchases" value={formatHours(spent.hours)} />
                    <Figure label="Share of a month's work" value={worked > 0 ? `${Math.round((spent.hours / worked) * 100)}%` : "—"} tone={spent.hours > worked ? "warn" : undefined} />
                  </div>
                  <ul className="mt-4 space-y-3">
                    {spent.rows.slice(0, TOP).map((r) => (
                      <li key={r.name} className="text-sm">
                        <span className="mb-1 flex justify-between gap-3">
                          <span className="truncate text-slate-200">{r.name}</span>
                          <span className="shrink-0 tabular-nums text-slate-400">
                            <span className="font-medium text-white">{formatHours(r.hours)}</span> · {formatMYR(r.value)}
                          </span>
                        </span>
                        <Bar pct={(r.value / spent.rows[0].value) * 100} />
                      </li>
                    ))}
                  </ul>
                  {spent.rows.length > TOP && <p className="mt-3 text-xs text-slate-400">and {spent.rows.length - TOP} smaller categories</p>}
                </>
              )}
            </Card>
          </div>

          <Card title="Your pay over time" subtitle="Each transaction uses the pay of its own month. Totals and budgets use today's.">
            <ul className="divide-y divide-white/5">
              {rates.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-white">
                      {formatMYR(trueHourly(r))} an hour
                      {r.id === current.id && <span className="ml-2 rounded-full bg-cyan-400/15 px-2 py-0.5 text-xs text-cyan-300">Now</span>}
                    </p>
                    <p className="text-xs text-slate-400">
                      From {monthLabel(r.fromMonth)} · {formatMYR(r.amount)} {PERIOD_WORD[r.period]} · {r.hoursPerWeek} h a week
                      {r.extraHoursPerWeek > 0 && ` + ${r.extraHoursPerWeek} h unpaid`}
                      {r.extraCostsPerMonth > 0 && ` · ${formatMYR(r.extraCostsPerMonth)} costs a month`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setEditing(r)} className={smallClass}>
                      Edit
                    </button>
                    <ConfirmButton
                      label="Remove"
                      confirm="Yes, remove"
                      onConfirm={async () => {
                        setRemoveError(null);
                        try {
                          await deleteMoney("pay-rates", r.id);
                          replaceRates(data.rates.filter((x) => x.id !== r.id));
                        } catch (err) {
                          setRemoveError(messageOf(err));
                        }
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <FormError>{removeError}</FormError>
            {editing && (
              <div className="mt-4 border-t border-white/10 pt-5">
                <h3 className="mb-4 font-semibold">{editing === "new" ? "New pay" : `Pay from ${monthLabel(editing.fromMonth)}`}</h3>
                <RateForm
                  key={editing === "new" ? "new" : editing.id}
                  existing={data.rates}
                  rate={editing === "new" ? { ...current, fromMonth: monthKey(new Date()) } : editing}
                  locked={editing !== "new"}
                  onSaved={(next) => {
                    replaceRates(next);
                    setEditing(null);
                  }}
                  onCancel={() => setEditing(null)}
                />
              </div>
            )}
          </Card>
        </div>
      )}
    </Page>
  );
}

function RateForm({
  existing,
  rate,
  locked = false,
  onSaved,
  onCancel,
}: {
  existing: PayRate[];
  // Figures to start from.
  rate?: PayRate;
  // Editing a saved one: its month stays.
  locked?: boolean;
  onSaved: (rates: PayRate[]) => void;
  onCancel?: () => void;
}) {
  const [period, setPeriod] = useState<PayRate["period"]>(rate?.period ?? "MONTH");
  const [amount, setAmount] = useState(rate ? String(rate.amount) : "");
  const [fromMonth, setFromMonth] = useState(rate?.fromMonth ?? monthKey(new Date()));
  const [week, setWeek] = useState(String(rate?.hoursPerWeek ?? 40));
  const [extra, setExtra] = useState(rate?.extraHoursPerWeek ? String(rate.extraHoursPerWeek) : "");
  const [costs, setCosts] = useState(rate?.extraCostsPerMonth ? String(rate.extraCostsPerMonth) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const figures = {
    amount: Number(amount) || 0,
    period,
    hoursPerWeek: Number(week) || 0,
    extraHoursPerWeek: Number(extra) || 0,
    extraCostsPerMonth: Number(costs) || 0,
  };
  const ready = figures.amount > 0 && figures.hoursPerWeek > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { payRate } = await savePayRate({ fromMonth, ...figures });
      onSaved([...existing.filter((r) => r.fromMonth !== payRate.fromMonth), payRate]);
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Segmented label="How you're paid" options={PERIODS} value={period} onChange={setPeriod} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={`Take-home pay ${PERIOD_WORD[period]} (RM)`}>
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Hours you work a week">
          <input required type="number" inputMode="decimal" min="0.5" max="168" step="0.5" value={week} onChange={(e) => setWeek(e.target.value)} className={inputClass} />
        </Field>
        <Field label="From month" hint={locked ? undefined : "Earlier months keep the pay they had"}>
          <input required type="month" value={fromMonth} disabled={locked} onChange={(e) => setFromMonth(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <fieldset className="grid gap-4 rounded-2xl border border-white/10 p-4 sm:grid-cols-2">
        <legend className="px-2 text-sm text-slate-300">Commute and more (optional)</legend>
        <Field label="Unpaid hours a week" hint="Travelling, getting ready, overtime you aren't paid for">
          <input type="number" inputMode="decimal" min="0" max="100" step="0.5" placeholder="0" value={extra} onChange={(e) => setExtra(e.target.value)} className={inputClass} />
        </Field>
        <Field label="What the job costs you a month (RM)" hint="Petrol, tolls, parking, work clothes">
          <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={costs} onChange={(e) => setCosts(e.target.value)} className={inputClass} />
        </Field>
      </fieldset>
      {ready && (
        <p className="text-sm text-slate-300" aria-live="polite">
          That&apos;s <span className="font-semibold tabular-nums text-white">{formatMYR(trueHourly(figures))}</span> for each hour
          {period !== "MONTH" && <> ({formatMYR(monthlyPay(figures))} a month)</>}.
        </p>
      )}
      <FormError>{error}</FormError>
      <div className="flex gap-3">
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? "Saving..." : "Save pay"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={ghostClass}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
