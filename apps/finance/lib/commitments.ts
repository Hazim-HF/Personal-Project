import { type Account, type PaymentPlan, type PlannedPayment, type Transaction } from "@/lib/api";
import { balanceBefore } from "@/lib/insights";

// Payments you're tied to: planned ones that repeat, instalment plans, loans,
// and credit card bills. Days are "YYYY-MM-DD" strings throughout.

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");

export function dayOf(date: string | Date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const today = () => dayOf(new Date());

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export function shortDay(day: string, withYear = false) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-MY", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" as const } : {}) });
}

// "in 3 days", "today", "2 days late".
export function dueText(day: string, from = today()) {
  const n = daysBetween(from, day);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  return n > 0 ? `in ${n} days` : `${-n} ${n === -1 ? "day" : "days"} late`;
}

export type Frequency = PlannedPayment["frequency"];

// The day `n` periods after `day`. Months keep the day of the month, or end
// early in a short one; `anchor` is the day to go back to after February.
export function addPeriods(day: string, n: number, frequency: Frequency, interval = 1, anchor?: number) {
  const [y, m, d] = day.split("-").map(Number);
  const steps = n * interval;
  if (frequency === "MONTHLY" || frequency === "YEARLY") {
    const first = new Date(Date.UTC(y, m - 1 + steps * (frequency === "YEARLY" ? 12 : 1), 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(anchor ?? d, last))}`;
  }
  const size = { DAILY: 1, WEEKLY: 7, BIWEEKLY: 14 }[frequency];
  return new Date(Date.UTC(y, m - 1, d + steps * size)).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Planned payments

// Repeats people use, as the frequency and interval stored for each.
export const REPEATS: { id: string; label: string; frequency: Frequency; interval: number }[] = [
  { id: "DAILY-1", label: "Every day", frequency: "DAILY", interval: 1 },
  { id: "WEEKLY-1", label: "Every week", frequency: "WEEKLY", interval: 1 },
  { id: "BIWEEKLY-1", label: "Every 2 weeks", frequency: "BIWEEKLY", interval: 1 },
  { id: "MONTHLY-1", label: "Every month", frequency: "MONTHLY", interval: 1 },
  { id: "MONTHLY-3", label: "Every 3 months", frequency: "MONTHLY", interval: 3 },
  { id: "MONTHLY-6", label: "Every 6 months", frequency: "MONTHLY", interval: 6 },
  { id: "YEARLY-1", label: "Every year", frequency: "YEARLY", interval: 1 },
];
export const repeatId = (p: { frequency: Frequency; interval: number }) => `${p.frequency}-${p.interval}`;
export const repeatLabel = (p: { frequency: Frequency; interval: number }) =>
  REPEATS.find((r) => r.id === repeatId(p))?.label ?? `Every ${p.interval} × ${p.frequency.toLowerCase()}`;

const PER_YEAR: Record<Frequency, number> = { DAILY: 365, WEEKLY: 52, BIWEEKLY: 26, MONTHLY: 12, YEARLY: 1 };
export const perMonth = (p: { amount: number; frequency: Frequency; interval: number }) =>
  (p.amount * PER_YEAR[p.frequency]) / p.interval / 12;

// The date after the next one, keeping to the day it started on.
export function followingDate(p: PlannedPayment) {
  return addPeriods(p.nextDueDate, 1, p.frequency, p.interval, Math.max(Number(p.startDate.slice(8)), Number(p.nextDueDate.slice(8))));
}

// Still to be paid: switched on and not past its end date.
export const isOpen = (p: PlannedPayment) => p.isActive && (!p.endDate || p.nextDueDate <= p.endDate);

// ---------------------------------------------------------------------------
// Instalments and loans

export type PlanProgress = {
  each: number;
  total: number;
  // Interest for a loan, fees for an instalment plan.
  cost: number;
  paid: number;
  left: number;
  paymentsLeft: number;
  nextDue: string | null;
  lastDue: string | null;
  done: boolean;
  pct: number;
  // Payments whose date has passed without being marked as paid.
  behind: number;
};

type PlanFigures = Pick<
  PaymentPlan,
  "kind" | "principal" | "fee" | "rateType" | "rate" | "payments" | "frequency" | "firstDate" | "paidCount" | "extraPaid" | "closedAt"
>;

export function planProgress(p: PlanFigures, from = today()): PlanProgress {
  const perYear = PER_YEAR[p.frequency];
  const r = p.kind === "LOAN" ? p.rate / 100 / perYear : 0;
  const reducing = p.kind === "LOAN" && p.rateType === "REDUCING" && r > 0;

  // Flat: interest on the whole amount for the whole time. Reducing: on what's left.
  const each = reducing
    ? (p.principal * r) / (1 - (1 + r) ** -p.payments)
    : (p.principal * (1 + r * p.payments) + (p.kind === "LOAN" ? 0 : p.fee)) / p.payments;
  const total = each * p.payments;

  // What's still owed after the payments made, less anything paid on top.
  const scheduled = reducing
    ? p.principal * (1 + r) ** p.paidCount - (each * ((1 + r) ** p.paidCount - 1)) / r
    : total - each * p.paidCount;
  const left = p.closedAt ? 0 : Math.max(scheduled - p.extraPaid, 0);
  const done = left < 0.01;

  // Paying extra shortens the plan; the payment itself stays the same.
  let paymentsLeft = 0;
  if (!done) {
    paymentsLeft = reducing ? Math.ceil(-Math.log(1 - (left * r) / each) / Math.log(1 + r) - 1e-6) : Math.ceil(left / each - 1e-6);
  }
  const dateOf = (i: number) => addPeriods(p.firstDate, i, p.frequency);
  let due = 0;
  while (due < p.payments && dateOf(due) <= from) due++;
  return {
    each,
    total,
    cost: total - p.principal,
    paid: each * p.paidCount + p.extraPaid,
    left,
    paymentsLeft,
    nextDue: done ? null : dateOf(p.paidCount),
    lastDue: done ? null : dateOf(p.paidCount + paymentsLeft - 1),
    done,
    pct: done ? 100 : Math.min((1 - left / (reducing ? p.principal : total)) * 100, 100),
    behind: done ? 0 : Math.max(due - p.paidCount, 0),
  };
}

// Payments a plan should have made by now, to fill in for one that's running.
export function paymentsDue(firstDate: string, payments: number, frequency: PaymentPlan["frequency"]) {
  let n = 0;
  while (n < payments && addPeriods(firstDate, n, frequency) <= today()) n++;
  return n;
}

// ---------------------------------------------------------------------------
// Instalments found in card statements

const INSTALMENT_ROW = /^(.*?)\s*:?\s*\b(\d{1,2})\/(\d{1,2})\s*$/;

export type StatementInstalment = {
  name: string;
  accountName: string;
  number: number;
  of: number;
  each: number;
  left: number;
  lastSeen: string;
  nextDue: string;
  ends: string;
  txs: Transaction[];
};

// Banks print card instalments as "SHOP : 06/12". The latest one of each tells
// how far along it is, so these need no setting up.
export function statementInstalments(transactions: Transaction[]): StatementInstalment[] {
  const groups = new Map<string, { name: string; rows: { tx: Transaction; number: number; of: number }[] }>();
  for (const tx of transactions) {
    if (tx.type !== "EXPENSE") continue;
    const hit = INSTALMENT_ROW.exec(tx.merchant ?? tx.description ?? "");
    if (!hit) continue;
    const [number, of] = [Number(hit[2]), Number(hit[3])];
    if (of < 2 || number < 1 || number > of) continue;
    const key = `${hit[1]}|${of}|${Math.round(Number(tx.amount))}|${tx.account.id}`;
    const name = hit[1].replace(/^EP-/i, "").replace(/[-\s]+\d{1,2}$/, "").replace(/[-:\s]+$/, "").trim() || hit[1];
    const group = groups.get(key) ?? { name, rows: [] };
    group.rows.push({ tx, number, of });
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ name, rows }) => {
      const last = rows.reduce((a, b) => (b.number > a.number ? b : a));
      const each = Number(last.tx.amount);
      const seen = dayOf(last.tx.date);
      return {
        name,
        accountName: last.tx.account.name,
        number: last.number,
        of: last.of,
        each,
        left: (last.of - last.number) * each,
        lastSeen: seen,
        nextDue: addPeriods(seen, 1, "MONTHLY"),
        ends: addPeriods(seen, last.of - last.number, "MONTHLY"),
        txs: rows.map((r) => r.tx),
      };
    })
    // Finished, or not billed for two months (paid off early).
    .filter((g) => g.number < g.of && daysBetween(g.lastSeen, today()) <= 65)
    .sort((a, b) => a.ends.localeCompare(b.ends));
}

export const isInstalmentRow = (tx: Transaction) => INSTALMENT_ROW.test(tx.merchant ?? tx.description ?? "");

// ---------------------------------------------------------------------------
// Credit card bills

export type CardBill = {
  closedOn: string;
  nextClose: string;
  due: string | null;
  // Owed on the closed statement and not paid yet.
  payable: number;
  // Spent since it closed: next month's bill so far.
  since: number;
  owed: number;
};

// The card's bill from its statement day: what that statement asked for, less
// what's been paid since. Null without a statement day.
export function cardBill(account: Account, transactions: Transaction[], from = today()): CardBill | null {
  if (!account.statementDay) return null;
  const [y, m] = from.split("-").map(Number);
  const closeIn = (offset: number) => addPeriods(`${y}-${pad(m)}-01`, offset, "MONTHLY", 1, account.statementDay!);
  const closedOn = closeIn(0) <= from ? closeIn(0) : closeIn(-1);
  const nextClose = addPeriods(closedOn, 1, "MONTHLY", 1, account.statementDay);

  const after = transactions.filter((tx) => dayOf(tx.date) > closedOn);
  const onStatement = Math.max(-balanceBefore(account, after), 0);
  const paid = after.reduce((s, tx) => {
    const cameIn = (tx.type === "TRANSFER" && tx.transferAccount?.id === account.id) || (tx.type === "INCOME" && tx.account.id === account.id);
    return cameIn ? s + Number(tx.amount) : s;
  }, 0);
  const payable = Math.max(onStatement - paid, 0);
  const owed = Math.max(-Number(account.balance), 0);

  let due: string | null = null;
  if (account.dueAfterDays) due = addPeriods(closedOn, account.dueAfterDays, "DAILY");
  else if (account.dueDay) {
    const sameMonth = addPeriods(`${closedOn.slice(0, 7)}-01`, 0, "MONTHLY", 1, account.dueDay);
    due = sameMonth > closedOn ? sameMonth : addPeriods(`${closedOn.slice(0, 7)}-01`, 1, "MONTHLY", 1, account.dueDay);
  }
  return { closedOn, nextClose, due, payable: Math.min(payable, owed), since: Math.max(owed - payable, 0), owed };
}

// ---------------------------------------------------------------------------
// What's coming up

export type Upcoming = { key: string; day: string; name: string; detail: string; amount: number; income?: boolean };

// Everything due up to `days` from now (and anything late), soonest first.
export function upcoming(
  { planned, plans, accounts, transactions }: { planned: PlannedPayment[]; plans: PaymentPlan[]; accounts: Account[]; transactions: Transaction[] },
  days = 14
): Upcoming[] {
  const until = addPeriods(today(), days, "DAILY");
  const out: Upcoming[] = [];
  for (const p of planned) {
    if (!isOpen(p) || p.nextDueDate > until) continue;
    out.push({ key: p.id, day: p.nextDueDate, name: p.name, detail: p.account.name, amount: p.amount, income: p.kind === "INCOME" });
  }
  for (const plan of plans) {
    const s = planProgress(plan);
    if (!s.nextDue || s.nextDue > until) continue;
    out.push({
      key: plan.id,
      day: s.nextDue,
      name: plan.name,
      detail: `${plan.kind === "LOAN" ? "Loan" : "Instalment"} ${plan.paidCount + 1} of ${plan.payments}`,
      amount: Math.min(s.each, s.left),
    });
  }
  for (const i of statementInstalments(transactions)) {
    if (i.nextDue > until || i.nextDue < today()) continue;
    out.push({ key: `row-${i.txs[0].id}`, day: i.nextDue, name: i.name, detail: `Instalment ${i.number + 1} of ${i.of}, on ${i.accountName}`, amount: i.each });
  }
  for (const a of accounts) {
    const bill = a.type === "CREDIT_CARD" ? cardBill(a, transactions) : null;
    if (!bill?.due || bill.due > until || bill.payable < 0.01) continue;
    out.push({ key: `card-${a.id}`, day: bill.due, name: a.name, detail: "Card bill", amount: bill.payable });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || b.amount - a.amount);
}
