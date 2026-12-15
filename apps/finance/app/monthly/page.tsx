"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ApiError,
  getAccounts,
  getBudgets,
  getGoals,
  getMe,
  getTransactions,
  type Account,
  type Budget,
  type SavingsGoal,
  type Transaction,
} from "@/lib/api";
import { monthKey } from "@/lib/finance";
import AppNav from "@/app/components/AppNav";
import { usePreferences } from "@/lib/preferences";
import TransactionsModal, { type Drilldown } from "@/app/dashboard/TransactionsModal";
import MonthView from "./MonthView";

// One month at a glance, budget-planner style: headline tiles, spending vs
// budget, bills, cards & loans and savings goals. The Dashboard keeps the
// month-by-month trends.
export default function MonthlyPage() {
  // Redraws amounts when the hours-of-work switch is flipped.
  usePreferences();
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  // null = goals couldn't be loaded (e.g. an API from before goals existed).
  const [goals, setGoals] = useState<SavingsGoal[] | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [drill, setDrill] = useState<Drilldown | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const closeDrill = useCallback(() => setDrill(null), []);

  useEffect(() => {
    async function load() {
      try {
        const { user } = await getMe();
        setOwnerName(user.name);
        const [accountsRes, transactionsRes, budgetsRes, goalsRes] = await Promise.all([
          getAccounts(),
          getTransactions({ all: true }),
          // Budgets are standing monthly limits, so any month returns them all.
          // The page still works without them or the goals.
          getBudgets(monthKey(new Date())).catch(() => null),
          getGoals().catch(() => null),
        ]);
        setAccounts(accountsRes.accounts);
        setTransactions(transactionsRes.transactions);
        setBudgets(budgetsRes?.budgets ?? []);
        setGoals(goalsRes?.goals ?? null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load this month");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  const ownerFirstName = ownerName.trim().split(/\s+/)[0]?.toUpperCase() ?? "";

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <AppNav />

        <div className="mt-8">
          <p className="text-sm text-slate-400">Spending, bills, cards and savings goals for one month</p>
          <h1 className="text-2xl font-semibold">Monthly</h1>
        </div>

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}

        {!loading && !error && (
          <MonthView
            accounts={accounts}
            transactions={transactions}
            budgets={budgets}
            goals={goals}
            onGoalsChange={setGoals}
            ownerFirstName={ownerFirstName}
            onDrill={setDrill}
          />
        )}

        {drill && <TransactionsModal drill={drill} onClose={closeDrill} />}
      </div>
    </main>
  );
}
