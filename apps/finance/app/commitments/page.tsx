"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { getAccounts, getCategories, getMoney, getTransactions, savePlan, type PaymentPlan, type PlannedPayment, type User } from "@/lib/api";
import { monthKey } from "@/lib/finance";
import { detectBills, spendableTransactions, type Bill } from "@/lib/insights";
import {
  addPeriods,
  isInstalmentRow,
  isOpen,
  perMonth,
  planProgress,
  repeatLabel,
  shortDay,
  statementInstalments,
  today,
  upcoming,
} from "@/lib/commitments";
import { usePreferences } from "@/lib/preferences";
import { formatRM } from "@/app/dashboard/charts";
import TransactionsModal, { type Drilldown } from "@/app/dashboard/TransactionsModal";
import { Bar, FormError, Modal, Page, messageOf, smallClass, usePageData } from "@/app/components/ui";
import { Card, Figure } from "@/app/tax/ui";
import { PayForm, PlanForm, PlannedForm, UpcomingRow, type PlannedStart } from "./CommitmentForms";

// Money that's already spoken for: planned payments, instalments and loans.

const DAYS = 30;

async function load(user: User) {
  const [money, accounts, transactions, categories] = await Promise.all([getMoney(), getAccounts(), getTransactions({ all: true }), getCategories()]);
  return {
    planned: money.planned,
    plans: money.plans,
    accounts: accounts.accounts,
    transactions: transactions.transactions,
    categories: categories.categories,
    ownerFirstName: user.name.trim().split(/\s+/)[0]?.toUpperCase() ?? "",
  };
}

type Open =
  | { kind: "planned"; planned?: PlannedPayment; start?: PlannedStart }
  | { kind: "plan"; plan?: PaymentPlan; type: PaymentPlan["kind"] }
  | { kind: "pay"; planned?: PlannedPayment; plan?: PaymentPlan };

// The next time a bill found in your spending should come round.
function nextOf(bill: Bill) {
  const thisMonth = addPeriods(`${today().slice(0, 7)}-01`, 0, "MONTHLY", 1, bill.usualDay);
  return bill.paid.length || thisMonth < today() ? addPeriods(thisMonth, 1, "MONTHLY", 1, bill.usualDay) : thisMonth;
}

const alike = (a: string, b: string) => {
  const [x, y] = [a.toLowerCase().trim(), b.toLowerCase().trim()];
  return x.includes(y) || y.includes(x);
};

export default function CommitmentsPage() {
  const { data, setData, error } = usePageData(load);
  usePreferences();
  const [open, setOpen] = useState<Open | null>(null);
  const [drill, setDrill] = useState<Drilldown | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const v = useMemo(() => {
    if (!data) return null;
    const active = data.planned.filter(isOpen);
    const running = data.plans.filter((p) => !planProgress(p).done);
    const found = statementInstalments(data.transactions);
    const names = [...data.planned, ...data.plans].map((p) => p.name);
    const bills = detectBills(spendableTransactions(data.accounts, data.transactions, data.ownerFirstName), monthKey(new Date()), data.ownerFirstName).filter(
      (b) => !b.history.some(isInstalmentRow) && !names.some((n) => alike(n, b.label))
    );
    const inMonth = (p: PaymentPlan) => perMonth({ amount: planProgress(p).each, frequency: p.frequency, interval: 1 });
    const plannedTotal = active.filter((p) => p.kind !== "INCOME").reduce((s, p) => s + perMonth(p), 0);
    const debtTotal = running.reduce((s, p) => s + inMonth(p), 0) + found.reduce((s, i) => s + i.each, 0);
    const billsTotal = bills.reduce((s, b) => s + b.usualAmount, 0);
    return {
      active,
      stopped: data.planned.filter((p) => !isOpen(p)),
      running,
      finished: data.plans.filter((p) => planProgress(p).done),
      found,
      bills,
      plannedTotal,
      debtTotal,
      billsTotal,
      left: running.reduce((s, p) => s + planProgress(p).left, 0) + found.reduce((s, i) => s + i.left, 0),
      freeOn: [...running.map((p) => planProgress(p).lastDue!), ...found.map((i) => i.ends)].sort().pop() ?? null,
      coming: upcoming(data, DAYS),
    };
  }, [data]);

  const savedPlanned = (p: PlannedPayment) => {
    setData((d) => d && { ...d, planned: [...d.planned.filter((x) => x.id !== p.id), p].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)) });
    setOpen(null);
  };
  const savedPlan = (p: PaymentPlan) => {
    setData((d) => d && { ...d, plans: d.plans.some((x) => x.id === p.id) ? d.plans.map((x) => (x.id === p.id ? p : x)) : [...d.plans, p] });
    setOpen(null);
  };

  async function reopen(p: PaymentPlan) {
    setProblem(null);
    try {
      savedPlan((await savePlan(p.id, { closedAt: null })).plan);
    } catch (err) {
      setProblem(messageOf(err));
    }
  }

  const plansOf = (kind: PaymentPlan["kind"]) => (v?.running ?? []).filter((p) => p.kind === kind);

  return (
    <Page title="Planned & owing" subtitle="What you've already promised to pay: bills, instalments and loans." loading={!v} error={error}>
      {data && v && (
        <div className="space-y-6">
          <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-7">
            <p className="text-sm text-slate-400">Locked in each month</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{formatRM(v.plannedTotal + v.debtTotal + v.billsTotal)}</p>
            <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4 border-t border-white/10 pt-4 text-sm sm:grid-cols-4">
              <Figure label="Planned" value={formatRM(v.plannedTotal)} />
              <Figure label="Instalments & loans" value={formatRM(v.debtTotal)} />
              <Figure label="Found in statements" value={formatRM(v.billsTotal)} />
              <Figure label="Left to pay" value={formatRM(v.left)} />
            </div>
            {v.freeOn && <p className="mt-3 text-sm text-slate-400">The last instalment or loan payment is on {shortDay(v.freeOn, true)}.</p>}
          </section>

          <Card title={`Next ${DAYS} days`} right={<span className="text-sm tabular-nums text-slate-300">{formatRM(v.coming.filter((u) => !u.income).reduce((s, u) => s + u.amount, 0))}</span>}>
            {v.coming.length === 0 ? (
              <p className="text-sm text-slate-400">Nothing due. Add a planned payment, or set a due date on your credit cards from the Accounts page.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {v.coming.map((u) => {
                  const planned = data.planned.find((p) => p.id === u.key);
                  const plan = data.plans.find((p) => p.id === u.key);
                  return (
                    <UpcomingRow key={u.key} item={u}>
                      {planned || plan ? (
                        <button onClick={() => setOpen({ kind: "pay", planned, plan })} aria-label={`${u.income ? "Received" : "Paid"}: ${u.name}`} className={smallClass}>
                          {u.income ? "Received" : "Paid"}
                        </button>
                      ) : u.key.startsWith("card-") ? (
                        <Link href={`/transactions/new?to=${u.key.slice(5)}&amount=${u.amount.toFixed(2)}`} aria-label={`Record a payment to ${u.name}`} className={smallClass}>
                          Paid
                        </Link>
                      ) : null}
                    </UpcomingRow>
                  );
                })}
              </ul>
            )}
          </Card>
          <FormError>{problem}</FormError>

          <Card title="Planned payments" right={<AddButton label="Add a planned payment" onClick={() => setOpen({ kind: "planned" })} />} subtitle="Rent, subscriptions, salary and anything else that repeats">
            {data.planned.length === 0 ? (
              <p className="text-sm text-slate-400">None yet{v.bills.length > 0 && ". The ones below were found in your spending and can be added in one tap"}.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {[...v.active, ...v.stopped].map((p) => (
                  <li key={p.id} className={`flex items-center gap-3 py-3 ${isOpen(p) ? "" : "opacity-60"}`}>
                    <button onClick={() => setOpen({ kind: "planned", planned: p })} aria-label={`Edit ${p.name}`} className="min-w-0 flex-1 text-left hover:underline">
                      <span className="block truncate text-sm font-medium text-white">{p.name}</span>
                      <span className="block truncate text-xs text-slate-400">
                        {repeatLabel(p)} · {!p.isActive ? "paused" : isOpen(p) ? `next ${shortDay(p.nextDueDate)}` : "ended"} · {p.account.name}
                      </span>
                    </button>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${p.kind === "INCOME" ? "text-emerald-400" : "text-white"}`}>
                      {p.kind === "INCOME" && "+"}
                      {formatRM(p.amount)}
                    </span>
                    {isOpen(p) && (
                      <button onClick={() => setOpen({ kind: "pay", planned: p })} aria-label={`${p.kind === "INCOME" ? "Received" : "Paid"}: ${p.name}`} className={smallClass}>
                        {p.kind === "INCOME" ? "Received" : "Paid"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {v.bills.length > 0 && (
            <Card title="Found in your statements" subtitle="Paid about once a month at a steady amount. Add one to see it under what's coming up.">
              <ul className="divide-y divide-white/5">
                {v.bills.map((b) => (
                  <li key={b.label} className="flex items-center gap-3 py-3">
                    <button onClick={() => setDrill({ title: b.label, transactions: [...b.paid, ...b.history] })} aria-label={`Show payments to ${b.label}`} className="min-w-0 flex-1 text-left hover:underline">
                      <span className="block truncate text-sm font-medium text-white">{b.label}</span>
                      <span className="block truncate text-xs text-slate-400">
                        {b.category} · next around {shortDay(nextOf(b))}
                      </span>
                    </button>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-white">{formatRM(b.usualAmount)}</span>
                    <button
                      onClick={() => {
                        const last = b.history[0];
                        setOpen({
                          kind: "planned",
                          start: {
                            name: b.label,
                            amount: b.usualAmount,
                            nextDueDate: nextOf(b),
                            kind: b.category === "Subscriptions" ? "SUBSCRIPTION" : "BILL",
                            accountId: last?.account.id,
                            categoryId: last?.category?.id,
                          },
                        });
                      }}
                      aria-label={`Plan ${b.label}`}
                      className={smallClass}
                    >
                      Add
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card
            title="Instalments"
            right={<AddButton label="Add an instalment plan" onClick={() => setOpen({ kind: "plan", type: "INSTALMENT" })} />}
            subtitle="Card instalments on your statements show up by themselves. Add others, such as SPayLater or Atome."
          >
            {v.found.length + plansOf("INSTALMENT").length === 0 ? (
              <p className="text-sm text-slate-400">No instalments running.</p>
            ) : (
              <ul className="space-y-5">
                {v.found.map((i) => (
                  <li key={i.txs[0].id}>
                    <button onClick={() => setDrill({ title: i.name, transactions: i.txs })} className="w-full text-left" aria-label={`Show payments for ${i.name}`}>
                      <Progress
                        name={i.name}
                        detail={`On ${i.accountName} · ends ${shortDay(i.ends, true)}`}
                        each={i.each}
                        made={i.number}
                        of={i.of}
                        pct={(i.number / i.of) * 100}
                        left={i.left}
                      />
                    </button>
                  </li>
                ))}
                {plansOf("INSTALMENT").map((p) => (
                  <PlanItem key={p.id} plan={p} onEdit={() => setOpen({ kind: "plan", plan: p, type: p.kind })} onPay={() => setOpen({ kind: "pay", plan: p })} />
                ))}
              </ul>
            )}
          </Card>

          <Card title="Loans" right={<AddButton label="Add a loan" onClick={() => setOpen({ kind: "plan", type: "LOAN" })} />} subtitle="Car, home, study or personal, and when you'll be free of them">
            {plansOf("LOAN").length === 0 ? (
              <p className="text-sm text-slate-400">
                No loans here. To compare offers first, use the{" "}
                <Link href="/tools/loan" className="text-cyan-300 hover:underline">
                  loan calculator
                </Link>
                .
              </p>
            ) : (
              <ul className="space-y-5">
                {plansOf("LOAN").map((p) => (
                  <PlanItem key={p.id} plan={p} onEdit={() => setOpen({ kind: "plan", plan: p, type: p.kind })} onPay={() => setOpen({ kind: "pay", plan: p })} />
                ))}
              </ul>
            )}
          </Card>

          {v.finished.length > 0 && (
            <Card title="Paid off">
              <ul className="divide-y divide-white/5">
                {v.finished.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-3 text-sm">
                    <button onClick={() => setOpen({ kind: "plan", plan: p, type: p.kind })} className="min-w-0 flex-1 truncate text-left text-slate-200 hover:underline">
                      <span className="text-emerald-400">✓</span> {p.name}
                    </button>
                    <span className="shrink-0 tabular-nums text-slate-400">{formatRM(p.principal)}</span>
                    {p.closedAt && (
                      <button onClick={() => reopen(p)} className={smallClass}>
                        Reopen
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {open?.kind === "planned" && (
            <Modal title={open.planned ? open.planned.name : "Plan a payment"} onClose={() => setOpen(null)}>
              <PlannedForm
                planned={open.planned}
                start={open.start}
                accounts={data.accounts}
                categories={data.categories}
                onSaved={savedPlanned}
                onDeleted={(id) => {
                  setData((d) => d && { ...d, planned: d.planned.filter((p) => p.id !== id) });
                  setOpen(null);
                }}
              />
            </Modal>
          )}
          {open?.kind === "plan" && (
            <Modal title={open.plan ? open.plan.name : open.type === "LOAN" ? "Add a loan" : "Add an instalment plan"} onClose={() => setOpen(null)}>
              <PlanForm
                plan={open.plan}
                kind={open.type}
                accounts={data.accounts}
                categories={data.categories}
                onSaved={savedPlan}
                onDeleted={(id) => {
                  setData((d) => d && { ...d, plans: d.plans.filter((p) => p.id !== id) });
                  setOpen(null);
                }}
              />
            </Modal>
          )}
          {open?.kind === "pay" && (
            <Modal title={(open.planned ?? open.plan)!.name} onClose={() => setOpen(null)}>
              <PayForm planned={open.planned} plan={open.plan} accounts={data.accounts} onPlanned={savedPlanned} onPlan={savedPlan} />
            </Modal>
          )}
          {drill && <TransactionsModal drill={drill} onClose={() => setDrill(null)} />}
        </div>
      )}
    </Page>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={label} className={`${smallClass} shrink-0`}>
      + Add
    </button>
  );
}

function Progress({
  name,
  detail,
  each,
  made,
  of,
  pct,
  left,
  actions,
}: {
  name: ReactNode;
  detail: ReactNode;
  each: number;
  made: number;
  of: number;
  pct: number;
  left: number;
  actions?: ReactNode;
}) {
  return (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-white">{name}</span>
          <span className="block text-xs text-slate-400">{detail}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="text-right">
            <span className="block text-sm font-semibold tabular-nums text-white">{formatRM(each)}</span>
            <span className="block text-xs text-slate-400">each time</span>
          </span>
          {actions}
        </span>
      </span>
      <span className="mt-2 block">
        <Bar pct={pct} />
      </span>
      <span className="mt-1 flex justify-between gap-3 text-xs tabular-nums text-slate-400">
        <span>
          {made} of {of} paid
        </span>
        <span>{formatRM(left)} left</span>
      </span>
    </>
  );
}

function PlanItem({ plan, onEdit, onPay }: { plan: PaymentPlan; onEdit: () => void; onPay: () => void }) {
  const s = planProgress(plan);
  return (
    <li>
      <Progress
        name={
          <button onClick={onEdit} aria-label={`Edit ${plan.name}`} className="max-w-full truncate hover:underline">
            {plan.name}
          </button>
        }
        detail={
          <>
            {plan.kind === "LOAN" ? "Debt-free" : "Ends"} {shortDay(s.lastDue!, true)}
            {s.cost > 0.005 && ` · ${formatRM(s.cost)} ${plan.kind === "LOAN" ? `interest at ${plan.rate}% ${plan.rateType.toLowerCase()}` : "in fees"}`}
            {s.behind > 0 && (
              <span className="text-amber-300">
                {" "}
                · ! {s.behind} {s.behind === 1 ? "payment" : "payments"} not marked as paid
              </span>
            )}
          </>
        }
        each={s.each}
        made={plan.paidCount}
        of={plan.payments}
        pct={s.pct}
        left={s.left}
        actions={
          <button onClick={onPay} aria-label={`Paid: ${plan.name}`} className={smallClass}>
            Paid
          </button>
        }
      />
    </li>
  );
}
