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
  type BudgetWithSpending,
  type SavingsGoal,
  type Transaction,
} from "@/lib/api";
import { monthKey } from "@/lib/finance";
import AppNav from "@/app/components/AppNav";
import TransactionsModal, { type Drilldown } from "@/app/dashboard/TransactionsModal";
import PlanView, { type PlanTab } from "./PlanView";

// What's coming up and what's owed: regular payments due each month,
// budgets, savings goals, card balances and money lent out.
export default function PlanPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<BudgetWithSpending[]>([]);
  // null = goals couldn't be loaded.
  const [goals, setGoals] = useState<SavingsGoal[] | null>(null);
  const [ownerName, setOwnerName] = useState("");
  // Links from the More page open a tab: /plan?tab=save or ?tab=owe.
  const [initialTab, setInitialTab] = useState<PlanTab>("spend");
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
          getBudgets(monthKey(new Date())).catch(() => null),
          getGoals().catch(() => null),
        ]);
        setAccounts(accountsRes.accounts);
        setTransactions(transactionsRes.transactions);
        setBudgets(budgetsRes?.budgets ?? []);
        setGoals(goalsRes?.goals ?? null);
        const tab = new URLSearchParams(window.location.search).get("tab");
        if (tab === "save" || tab === "owe") setInitialTab(tab);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load your plan");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}

        {!loading && !error && (
          <PlanView
            accounts={accounts}
            transactions={transactions}
            budgets={budgets}
            initialTab={initialTab}
            goals={goals}
            onGoalsChange={setGoals}
            ownerFirstName={ownerName.trim().split(/\s+/)[0]?.toUpperCase() ?? ""}
            onDrill={setDrill}
          />
        )}

        {drill && <TransactionsModal drill={drill} onClose={closeDrill} />}
      </div>
    </main>
  );
}
