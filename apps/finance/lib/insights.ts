import { type Account, type Transaction } from "@/lib/api";
import { classifyExpense, displayPayee, isLockedSavings, isOwnTransfer, merchantName, monthKey } from "@/lib/finance";

// Analysis shared by the Monthly, Plan and Reports pages: which money counts
// as spendable, regular bills found from history, money lent out, and
// balances rebuilt for a past date.

export const keyOf = (tx: Transaction) => monthKey(new Date(tx.date));
export const sum = (txs: Transaction[]) => txs.reduce((s, tx) => s + Number(tx.amount), 0);
export const categoryOf = (tx: Transaction) => classifyExpense(tx).category ?? "Uncategorized";

export function shiftMonth(key: string, delta: number) {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}

export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
}

// Transactions in accounts you can spend from (KWSP and Tabung Haji left
// out), without moves between your own accounts.
export function spendableTransactions(accounts: Account[], transactions: Transaction[], ownerFirstName: string) {
  const included = new Set(accounts.filter((a) => !isLockedSavings(a)).map((a) => a.id));
  return transactions.filter((tx) => included.has(tx.account.id) && !isOwnTransfer(tx, ownerFirstName));
}

// An account's balance before the given transactions happened, rebuilt from
// today's balance by undoing them.
export function balanceBefore(account: Account, after: Transaction[]) {
  return after.reduce((bal, tx) => {
    const amt = Number(tx.amount);
    if (tx.account.id === account.id) bal -= tx.type === "INCOME" ? amt : -amt;
    if (tx.type === "TRANSFER" && tx.transferAccount?.id === account.id) bal -= amt;
    return bal;
  }, Number(account.balance));
}

// ---------------------------------------------------------------------------
// Bills

// Categories that vary from week to week, so they're never treated as bills.
const VARIABLE_CATEGORIES = new Set(["Food & Dining", "Groceries", "Transport", "Entertainment"]);

export type Bill = {
  label: string;
  latest: string;
  category: string;
  usualAmount: number;
  usualDay: number;
  // Accounts it was paid from, most recent first.
  accountName: string;
  paid: Transaction[];
  history: Transaction[];
};

// Payees paid about once a month, a steady amount, in at least 3 of the 6
// months before `month`, and still going (paid in one of the last 2).
// `spendable` should come from spendableTransactions.
export function detectBills(spendable: Transaction[], month: string, ownerFirstName: string): Bill[] {
  const windowKeys = [1, 2, 3, 4, 5, 6].map((d) => shiftMonth(month, -d));
  const recentKeys = windowKeys.slice(0, 2);
  const byPayee = new Map<string, Transaction[]>();
  for (const tx of spendable) {
    if (tx.type !== "EXPENSE") continue;
    const k = keyOf(tx);
    if (k !== month && !windowKeys.includes(k)) continue;
    const payee = merchantName(tx, ownerFirstName);
    byPayee.set(payee, [...(byPayee.get(payee) ?? []), tx]);
  }
  const bills: Bill[] = [];
  for (const [label, txs] of byPayee) {
    const history = txs.filter((tx) => keyOf(tx) !== month);
    const months = new Set(history.map(keyOf));
    if (months.size < 3 || !recentKeys.some((k) => months.has(k))) continue;
    if (history.length / months.size > 1.5) continue;
    const amounts = history.map((tx) => Number(tx.amount));
    const usualAmount = median(amounts);
    if (usualAmount < 10) continue;
    const steady = amounts.filter((a) => Math.abs(a - usualAmount) <= Math.max(0.25 * usualAmount, 5)).length;
    if (steady / amounts.length < 0.6) continue;
    const latestTx = [...history].sort((a, b) => b.date.localeCompare(a.date))[0];
    const category = categoryOf(latestTx);
    if (VARIABLE_CATEGORIES.has(category)) continue;
    bills.push({
      label,
      latest: displayPayee(latestTx),
      category,
      usualAmount,
      usualDay: median(history.map((tx) => new Date(tx.date).getDate())),
      accountName: latestTx.account.name,
      paid: txs.filter((tx) => keyOf(tx) === month),
      history,
    });
  }
  return bills.sort((a, b) => a.usualDay - b.usualDay || b.usualAmount - a.usualAmount);
}

// ---------------------------------------------------------------------------
// Money lent out

const LOAN_OUT = /loan to ([^)]+)\)/i;
const LOAN_BACK = /loan repayment from ([^)]+)\)/i;

export type Loan = { name: string; lent: number; repaid: number; txs: Transaction[]; lastDate: string };

// Money you've lent (marked "loan to …") less what's come back, up to the end
// of `uptoMonth` (or to date). Only loans still owed are returned.
export function findLoans(transactions: Transaction[], uptoMonth?: string): Loan[] {
  const loanMap = new Map<string, Loan>();
  for (const tx of transactions) {
    if (uptoMonth && keyOf(tx) > uptoMonth) continue;
    const out = tx.type === "EXPENSE" ? LOAN_OUT.exec(tx.description ?? "") : null;
    const back = tx.type === "INCOME" ? LOAN_BACK.exec(tx.description ?? "") : null;
    const name = (out ?? back)?.[1].trim();
    if (!name) continue;
    const loan = loanMap.get(name) ?? { name, lent: 0, repaid: 0, txs: [], lastDate: tx.date };
    if (out) loan.lent += Number(tx.amount);
    else loan.repaid += Number(tx.amount);
    loan.txs.push(tx);
    if (tx.date > loan.lastDate) loan.lastDate = tx.date;
    loanMap.set(name, loan);
  }
  return [...loanMap.values()]
    .filter((l) => l.lent - l.repaid > 0.005)
    .sort((a, b) => b.lent - b.repaid - (a.lent - a.repaid));
}

// ---------------------------------------------------------------------------
// Category colours

// Each category keeps one colour on every page and filter: the six biggest
// across all your spending get a slot each (the --cat-* palette, in order),
// the rest share a grey. Same rule as the dashboard's category chart.
export const CATEGORY_SLOT_COLORS = [1, 2, 3, 4, 5, 6].map((n) => `var(--cat-${n})`);
export const REST_SLOT_COLOR = "var(--cat-rest)";

export function categoryColors(transactions: Transaction[], ownerFirstName: string) {
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== "EXPENSE" || isOwnTransfer(tx, ownerFirstName)) continue;
    const name = categoryOf(tx);
    totals.set(name, (totals.get(name) ?? 0) + Number(tx.amount));
  }
  const ranked = [...totals].sort((a, b) => b[1] - a[1]).slice(0, CATEGORY_SLOT_COLORS.length);
  const slots = new Map(ranked.map(([name], i) => [name, CATEGORY_SLOT_COLORS[i]]));
  return (name: string) => slots.get(name) ?? null;
}
