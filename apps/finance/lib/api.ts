// NEXT_PUBLIC_API_URL is baked in when the site is built. If a deploy is ever
// built without it, the live site still uses the hosted API rather than
// localhost (nothing there on a visitor's device or on Vercel's servers):
// in the browser on a *.hazimfitri.com address, and on the server in
// Vercel's production deployment.
function apiUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  const live =
    typeof window === "undefined"
      ? process.env.VERCEL_ENV === "production"
      : /(^|\.)hazimfitri\.com$/.test(window.location.hostname);
  return live ? "https://api.hazimfitri.com" : "http://localhost:5000";
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiUrl()}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(body.message || "Something went wrong", res.status);
  }

  return body as T;
}

export type Role = "USER" | "ADMIN";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export type AccountType =
  | "CHECKING"
  | "SAVINGS"
  | "CASH"
  | "CREDIT_CARD"
  | "INVESTMENT"
  | "LOAN"
  | "OTHER";

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  currency: string;
  balance: string;
  isArchived?: boolean;
  notes?: string;
  // Credit cards: the day the statement closes, and when the bill is due:
  // a day of the month, or a number of days after the statement.
  statementDay?: number | null;
  dueDay?: number | null;
  dueAfterDays?: number | null;
};

export type CategoryType = "INCOME" | "EXPENSE";

export type Category = {
  id: string;
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
  // null for the built-in ones, which can't be changed.
  userId?: string | null;
};

export type Feeling = "GOOD" | "OKAY" | "REGRET";

export type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";

export type Transaction = {
  id: string;
  type: TransactionType;
  amount: string;
  currency: string;
  description: string | null;
  merchant: string | null;
  date: string;
  account: { id: string; name: string; type: AccountType; currency: string };
  transferAccount: { id: string; name: string; type: AccountType } | null;
  category: { id: string; name: string; type: CategoryType; icon: string | null; color: string | null } | null;
  // How the purchase felt afterwards.
  feeling?: Feeling | null;
  // What was paid in another currency; amount stays in the account's.
  originalAmount?: string | null;
  originalCurrency?: string | null;
  // Money coming back for an earlier purchase: off spending, not income.
  isPayback?: boolean;
  album?: { id: string; name: string; icon: string } | null;
  owedShares?: {
    id: string;
    kind: "SPLIT" | "CLAIM";
    direction: "IN" | "OUT";
    person: string;
    amount: string;
    paid: string;
    settledAt: string | null;
  }[];
};

export function getMe() {
  return apiFetch<{ user: User }>("/api/me");
}

export function login(email: string, password: string) {
  return apiFetch<{ user: User }>("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function register(name: string, email: string, password: string) {
  return apiFetch<{ user: User }>("/api/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
}

export function forgotPassword(email: string) {
  return apiFetch<{ message: string }>("/api/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(token: string, password: string) {
  return apiFetch<{ message: string }>("/api/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

export function logout() {
  return apiFetch<{ message: string }>("/api/logout", { method: "POST" });
}

export function getAccounts() {
  return apiFetch<{ accounts: Account[] }>("/api/accounts");
}

export type NewAccountInput = {
  name: string;
  type: AccountType;
  institution?: string;
  currency?: string;
  balance?: string;
};

export function createAccount(input: NewAccountInput) {
  return apiFetch<{ account: Account }>("/api/accounts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getArchivedAccounts() {
  return apiFetch<{ accounts: Account[] }>("/api/accounts?archived=1");
}

export type AccountChanges = {
  name?: string;
  type?: AccountType;
  institution?: string;
  notes?: string;
  isArchived?: boolean;
  statementDay?: string | number | null;
  dueDay?: string | number | null;
  dueAfterDays?: string | number | null;
};

export function updateAccount(id: string, input: AccountChanges) {
  return apiFetch<{ account: Account }>(`/api/accounts/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

// Sets the real balance. With `log`, the difference is recorded as money in
// or out; without, it's a plain correction.
export function fixBalance(id: string, input: { balance: string; log: boolean; date: string }) {
  return apiFetch<{ account: Account; difference: number }>(`/api/accounts/${id}/balance`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createCategory(input: { name: string; type: CategoryType; icon?: string }) {
  return apiFetch<{ category: Category }>("/api/categories", { method: "POST", body: JSON.stringify(input) });
}

export function updateCategory(id: string, input: { name?: string; icon?: string }) {
  return apiFetch<{ category: Category }>(`/api/categories/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteCategory(id: string) {
  return apiFetch<{ message: string }>(`/api/categories/${id}`, { method: "DELETE" });
}

export function getCategories() {
  return apiFetch<{ categories: Category[] }>("/api/categories");
}

export function getTransactions(options: { all?: boolean } = {}) {
  return apiFetch<{ transactions: Transaction[] }>(
    options.all ? "/api/transactions?limit=all" : "/api/transactions"
  );
}

export type NewTransactionInput = {
  accountId: string;
  categoryId?: string;
  transferAccountId?: string;
  type: TransactionType;
  amount: string;
  description?: string;
  merchant?: string;
  date: string;
  // A bank's charge on a transfer, saved as its own expense.
  fee?: string;
  feeling?: Feeling | null;
  isPayback?: boolean;
  albumId?: string | null;
  originalAmount?: string | null;
  originalCurrency?: string | null;
};

export type TransactionChanges = Partial<
  Omit<NewTransactionInput, "categoryId" | "transferAccountId" | "fee"> & {
    categoryId: string | null;
    transferAccountId: string | null;
  }
>;

export function updateTransaction(id: string, input: TransactionChanges) {
  return apiFetch<{ transaction: Transaction }>(`/api/transactions/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteTransaction(id: string) {
  return apiFetch<{ message: string }>(`/api/transactions/${id}`, { method: "DELETE" });
}

export type BulkChanges = {
  categoryId?: string | null;
  accountId?: string;
  date?: string;
  description?: string;
  feeling?: Feeling | null;
  albumId?: string | null;
};

// Changes many transactions at once, all or nothing.
export function bulkUpdateTransactions(ids: string[], set: BulkChanges) {
  return apiFetch<{ transactions: Transaction[] }>("/api/transactions/bulk", {
    method: "POST",
    body: JSON.stringify({ ids, set }),
  });
}

export function bulkDeleteTransactions(ids: string[]) {
  return apiFetch<{ deleted: number }>("/api/transactions/bulk", {
    method: "POST",
    body: JSON.stringify({ ids, delete: true }),
  });
}

export function createTransaction(input: NewTransactionInput) {
  return apiFetch<{ transaction: Transaction }>("/api/transactions", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type BudgetCategory = { id: string; name: string; icon: string | null; color: string | null };

export type Budget = {
  id: string;
  amount: number;
  // null = overall budget across all spending
  category: BudgetCategory | null;
};

export type BudgetWithSpending = Budget & { spent: number };

export type BudgetPeriod = "WEEKLY" | "MONTHLY" | "YEARLY";

export type BudgetMonth = {
  month: string;
  // First day, and the day after the last.
  range?: { start: string; end: string };
  budgets: BudgetWithSpending[];
  // Weekly and yearly budgets, against this week or year.
  otherBudgets?: (BudgetWithSpending & { period: BudgetPeriod; start: string; end: string })[];
  spending: { category: BudgetCategory | null; spent: number; count: number }[];
  totals: { spent: number; income: number };
};

// A savings goal. With an account, its progress is that account's balance;
// without one, currentAmount is what you've put aside, updated by hand.
export type SavingsGoal = {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  // Last day of the target month, or null for no deadline.
  targetDate: string | null;
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  account: { id: string; name: string; type: AccountType } | null;
};

export type SavingsGoalInput = {
  name: string;
  targetAmount: number;
  currentAmount?: number;
  // "YYYY-MM", or null for no deadline.
  targetDate: string | null;
  accountId: string | null;
};

export function getGoals() {
  return apiFetch<{ goals: SavingsGoal[] }>("/api/goals");
}

export function createGoal(input: SavingsGoalInput) {
  return apiFetch<{ goal: SavingsGoal }>("/api/goals", { method: "POST", body: JSON.stringify(input) });
}

export function updateGoal(id: string, input: Partial<SavingsGoalInput>) {
  return apiFetch<{ goal: SavingsGoal }>(`/api/goals/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteGoal(id: string) {
  return apiFetch<{ message: string }>(`/api/goals/${id}`, { method: "DELETE" });
}

// Money spent on something LHDN gives tax relief for. `relief` and `part` are
// keys from lib/taxRelief.ts; `year` is the year of assessment (the year of `date`).
export type TaxClaim = {
  id: string;
  year: number;
  relief: string;
  part: string | null;
  amount: number;
  date: string;
  description: string;
  receipt: boolean;
  transaction: {
    id: string;
    date: string;
    description: string | null;
    merchant: string | null;
    amount: number;
    account: { id: string; name: string };
  } | null;
};

export type TaxClaimInput = {
  relief: string;
  part: string | null;
  amount: number;
  // "YYYY-MM-DD"
  date: string;
  description: string;
  receipt: boolean;
  transactionId?: string | null;
};

export function getTaxClaims(year?: number) {
  const query = year === undefined ? "" : `?year=${year}`;
  return apiFetch<{ claims: TaxClaim[]; years: number[] }>(`/api/tax-claims${query}`);
}

export function createTaxClaim(input: TaxClaimInput) {
  return apiFetch<{ claim: TaxClaim }>("/api/tax-claims", { method: "POST", body: JSON.stringify(input) });
}

export function updateTaxClaim(id: string, input: Partial<TaxClaimInput>) {
  return apiFetch<{ claim: TaxClaim }>(`/api/tax-claims/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteTaxClaim(id: string) {
  return apiFetch<{ message: string }>(`/api/tax-claims/${id}`, { method: "DELETE" });
}

// startDay makes the month run from payday instead of the 1st.
export function getBudgets(month: string, startDay = 1) {
  return apiFetch<BudgetMonth>(`/api/budgets?month=${encodeURIComponent(month)}${startDay > 1 ? `&startDay=${startDay}` : ""}`);
}

export function createBudget(categoryId: string | null, amount: string, period: BudgetPeriod = "MONTHLY") {
  return apiFetch<{ budget: Budget }>("/api/budgets", {
    method: "POST",
    body: JSON.stringify({ categoryId, amount, period }),
  });
}

export function applyBudgets(budgets: { categoryId: string | null; amount: number }[]) {
  return apiFetch<{ budgets: Budget[] }>("/api/budgets", {
    method: "PUT",
    body: JSON.stringify({ budgets }),
  });
}

export function updateBudget(id: string, amount: string) {
  return apiFetch<{ budget: Budget }>(`/api/budgets/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ amount }),
  });
}

export function deleteBudget(id: string) {
  return apiFetch<{ message: string }>(`/api/budgets/${id}`, { method: "DELETE" });
}

export function updateTransactionCategory(id: string, categoryId: string | null) {
  return apiFetch<{ transaction: Transaction }>(`/api/transactions/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ categoryId }),
  });
}

// ---------------------------------------------------------------------------
// Pay, albums, things you own, shared bills, instalments and planned payments.
// Days are "YYYY-MM-DD" strings both ways.

// Take-home pay from a month on; older months keep the rate they had.
export type PayRate = {
  id: string;
  // "YYYY-MM"
  fromMonth: string;
  amount: number;
  period: "HOUR" | "MONTH" | "YEAR";
  hoursPerWeek: number;
  // Unpaid time the job takes (commute, getting ready), and what it costs.
  extraHoursPerWeek: number;
  extraCostsPerMonth: number;
};

export type Album = {
  id: string;
  name: string;
  icon: string;
  place: string;
  startDate: string | null;
  endDate: string | null;
  notes: string;
};

export type OwnedItem = {
  id: string;
  transactionId: string | null;
  name: string;
  icon: string;
  price: number;
  boughtAt: string;
  // The day you stopped using it.
  retiredAt: string | null;
  soldFor: number | null;
  notes: string;
};

// One person's share of a bill, or an expense claimed back.
export type OwedShare = {
  id: string;
  kind: "SPLIT" | "CLAIM";
  // IN = they owe you, OUT = you owe them.
  direction: "IN" | "OUT";
  person: string;
  title: string;
  amount: number;
  paid: number;
  date: string;
  settledAt: string | null;
  transaction: {
    id: string;
    date: string;
    description: string | null;
    merchant: string | null;
    amount: number;
    categoryId: string | null;
  } | null;
};

export type PaymentPlan = {
  id: string;
  kind: "INSTALMENT" | "LOAN";
  name: string;
  // The price, or the amount borrowed.
  principal: number;
  fee: number;
  rateType: "FLAT" | "REDUCING";
  // Percent a year.
  rate: number;
  payments: number;
  frequency: "WEEKLY" | "BIWEEKLY" | "MONTHLY";
  firstDate: string;
  paidCount: number;
  // Paid on top of the normal payments.
  extraPaid: number;
  closedAt: string | null;
  notes: string;
  account: { id: string; name: string } | null;
  category: { id: string; name: string; icon: string | null } | null;
};

export type PlannedPayment = {
  id: string;
  kind: "BILL" | "SUBSCRIPTION" | "INCOME";
  name: string;
  amount: number;
  frequency: "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  startDate: string;
  nextDueDate: string;
  endDate: string | null;
  isActive: boolean;
  account: { id: string; name: string };
  category: { id: string; name: string; icon: string | null } | null;
};

export type MoneyData = {
  payRates: PayRate[];
  monthStartDay: number;
  albums: Album[];
  items: OwnedItem[];
  shares: OwedShare[];
  plans: PaymentPlan[];
  planned: PlannedPayment[];
};

export function getMoney() {
  return apiFetch<MoneyData>("/api/money");
}

export function getPreferences() {
  return apiFetch<Pick<MoneyData, "payRates" | "monthStartDay">>("/api/money/preferences");
}

export function getBackup() {
  return apiFetch<Record<string, unknown>>("/api/money/backup");
}

export function saveMonthStartDay(monthStartDay: number) {
  return apiFetch<{ monthStartDay: number }>("/api/money/settings", { method: "PUT", body: JSON.stringify({ monthStartDay }) });
}

export function savePayRate(input: Omit<PayRate, "id">) {
  return apiFetch<{ payRate: PayRate }>("/api/money/pay-rates", { method: "PUT", body: JSON.stringify(input) });
}

// Creates with no id, changes with one.
const save = <T>(path: string, id: string | null, input: unknown) =>
  apiFetch<T>(`/api/money/${path}${id ? `/${id}` : ""}`, { method: id ? "PATCH" : "POST", body: JSON.stringify(input) });

export function deleteMoney(path: "pay-rates" | "albums" | "items" | "shares" | "plans" | "planned", id: string) {
  return apiFetch<{ message: string }>(`/api/money/${path}/${id}`, { method: "DELETE" });
}

export function saveAlbum(id: string | null, input: Partial<Omit<Album, "id">>) {
  return save<{ album: Album }>("albums", id, input);
}

export function saveItem(id: string | null, input: Partial<Omit<OwnedItem, "id" | "price" | "soldFor">> & { price?: string; soldFor?: string | null }) {
  return save<{ item: OwnedItem }>("items", id, input);
}

export type NewShares = {
  kind: OwedShare["kind"];
  direction: OwedShare["direction"];
  title: string;
  date: string;
  transactionId?: string | null;
  shares: { person: string; amount: number }[];
};

export function createShares(input: NewShares) {
  return save<{ shares: OwedShare[] }>("shares", null, input);
}

export function updateShare(id: string, input: { person?: string; title?: string; amount?: number; paid?: number }) {
  return save<{ share: OwedShare }>("shares", id, input);
}

export type Logged = { accountId: string; date: string };

// Marks shares as paid, in full or one of them by `amount`. `log` adds the
// money to an account; `paybackId` ties it to income already in the ledger.
export function payShares(input: { ids: string[]; amount?: number; log?: Logged; paybackId?: string }) {
  return apiFetch<{ shares: OwedShare[] }>("/api/money/shares/pay", { method: "POST", body: JSON.stringify(input) });
}

export type PlanInput = Omit<PaymentPlan, "id" | "account" | "category"> & { accountId: string | null; categoryId: string | null };

export function savePlan(id: string | null, input: Partial<PlanInput> & { log?: Logged & { amount: number } }) {
  return save<{ plan: PaymentPlan }>("plans", id, input);
}

export type PlannedInput = Omit<PlannedPayment, "id" | "account" | "category" | "startDate"> & { accountId: string; categoryId: string | null };

export function savePlanned(id: string | null, input: Partial<PlannedInput> & { log?: { date: string; amount?: number } }) {
  return save<{ planned: PlannedPayment }>("planned", id, input);
}

// ---------------------------------------------------------------------------
// Paper trading

export type PaperCurrency = "MYR" | "USD";

export type PaperPosition = {
  symbol: string;
  name: string | null;
  quantity: number;
  costBasis: number;
  avgCost: number;
  realizedPnl: number;
};

export type PaperTrade = {
  id: string;
  symbol: string;
  name: string | null;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  fee: number;
  note: string | null;
  tradedAt: string;
  // Profit/loss locked in by a sell (null for buys).
  realizedPnl: number | null;
};

export type PaperAccount = {
  id: string;
  currency: PaperCurrency;
  startingCash: number;
  cash: number;
  realizedPnl: number;
  totalFees: number;
  positions: PaperPosition[];
  trades: PaperTrade[];
};

export type Quote = {
  symbol: string;
  name: string;
  price: number;
  previousClose: number | null;
  change: number | null;
  changePct: number | null;
  currency: string;
  exchange: string;
  marketTime: string | null;
};

export type SymbolMatch = { symbol: string; name: string; exchange: string; currency: PaperCurrency };

export function getPaperPortfolio() {
  return apiFetch<{ accounts: PaperAccount[] }>("/api/paper");
}

export type NewPaperTrade = {
  symbol: string;
  name?: string;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  fee?: number;
  note?: string;
  tradedAt?: string;
};

export function createPaperTrade(input: NewPaperTrade) {
  return apiFetch<{ trade: PaperTrade }>("/api/paper/trades", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deletePaperTrade(id: string) {
  return apiFetch<{ message: string }>(`/api/paper/trades/${id}`, { method: "DELETE" });
}

export function updatePaperAccount(currency: PaperCurrency, startingCash: number, reset = false) {
  return apiFetch<{ message: string }>(`/api/paper/accounts/${currency}`, {
    method: "PUT",
    body: JSON.stringify({ startingCash, reset }),
  });
}

export function getQuotes(symbols: string[]) {
  return apiFetch<{ quotes: Record<string, Quote>; errors: string[] }>(
    `/api/paper/quotes?symbols=${encodeURIComponent(symbols.join(","))}`
  );
}

export function searchSymbols(q: string) {
  return apiFetch<{ results: SymbolMatch[]; unavailable?: boolean }>(
    `/api/paper/search?q=${encodeURIComponent(q)}`
  );
}
