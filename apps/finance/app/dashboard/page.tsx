"use client";

import { useEffect, useState } from "react";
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
import DashboardView from "./DashboardView";

export default function DashboardPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  // null = goals couldn't be loaded (e.g. an API from before goals existed).
  const [goals, setGoals] = useState<SavingsGoal[] | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const { user } = await getMe();
        setOwnerName(user.name);
        const [accountsRes, transactionsRes, budgetsRes, goalsRes] = await Promise.all([
          getAccounts(),
          getTransactions({ all: true }),
          // Budgets are standing monthly limits, so any month returns them all.
          // The dashboard still works without them.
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
        setError(err instanceof ApiError ? err.message : "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <AppNav />

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}

        {!loading && !error && (
          <DashboardView
            accounts={accounts}
            transactions={transactions}
            budgets={budgets}
            goals={goals}
            onGoalsChange={setGoals}
            ownerName={ownerName}
          />
        )}
      </div>
    </main>
  );
}
