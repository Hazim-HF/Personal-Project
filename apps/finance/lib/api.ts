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
};

export type CategoryType = "INCOME" | "EXPENSE";

export type Category = {
  id: string;
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
};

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
};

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

export type BudgetMonth = {
  month: string;
  budgets: BudgetWithSpending[];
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

export function getBudgets(month: string) {
  return apiFetch<BudgetMonth>(`/api/budgets?month=${encodeURIComponent(month)}`);
}

export function createBudget(categoryId: string | null, amount: string) {
  return apiFetch<{ budget: Budget }>("/api/budgets", {
    method: "POST",
    body: JSON.stringify({ categoryId, amount }),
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
