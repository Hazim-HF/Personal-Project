"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ApiError,
  getAccounts,
  getBudgets,
  getGoals,
  getMe,
  getMoney,
  getTaxClaims,
  getTransactions,
  type Account,
  type BudgetWithSpending,
  type MoneyData,
  type SavingsGoal,
  type TaxClaim,
  type Transaction,
} from "@/lib/api";
import AppNav from "@/app/components/AppNav";
import { currentMonth, usePreferences } from "@/lib/preferences";
import TransactionsModal, { type Drilldown } from "@/app/dashboard/TransactionsModal";
import PlanView, { type PlanTab } from "./PlanView";

// What's coming up and what's owed: regular payments due each month,
// budgets, savings goals, card balances and money lent out.
export default function PlanPage() {
  // Redraws amounts when the hours-of-work switch is flipped.
  usePreferences();
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<BudgetWithSpending[]>([]);
  // When this month's budgets run out: the end of the month, or payday.
  const [budgetEnd, setBudgetEnd] = useState<string | null>(null);
  // null = goals couldn't be loaded.
  const [goals, setGoals] = useState<SavingsGoal[] | null>(null);
  // null = tax claims couldn't be loaded.
  const [taxClaims, setTaxClaims] = useState<TaxClaim[] | null>(null);
  // Planned payments, instalments and shared bills; null = couldn't be loaded.
  const [money, setMoney] = useState<MoneyData | null>(null);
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
        // The budget month can start on payday, so that setting comes first.
        const moneyRequest = getMoney().catch(() => null);
        const budgetRequest = moneyRequest
          .then((m) => getBudgets(currentMonth(m?.monthStartDay ?? 1), m?.monthStartDay ?? 1))
          .catch(() => null);
        const [accountsRes, transactionsRes, budgetsRes, goalsRes, taxRes, moneyRes] = await Promise.all([
          getAccounts(),
          getTransactions({ all: true }),
          budgetRequest,
          getGoals().catch(() => null),
          getTaxClaims(new Date().getFullYear()).catch(() => null),
          moneyRequest,
        ]);
        setMoney(moneyRes);
        setAccounts(accountsRes.accounts);
        setTransactions(transactionsRes.transactions);
        setBudgets(budgetsRes?.budgets ?? []);
        setBudgetEnd(budgetsRes?.range?.end ?? null);
        setGoals(goalsRes?.goals ?? null);
        setTaxClaims(taxRes?.claims ?? null);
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
            budgetEnd={budgetEnd}
            initialTab={initialTab}
            goals={goals}
            onGoalsChange={setGoals}
            taxClaims={taxClaims}
            money={money}
            ownerFirstName={ownerName.trim().split(/\s+/)[0]?.toUpperCase() ?? ""}
            onDrill={setDrill}
          />
        )}

        {drill && <TransactionsModal drill={drill} onClose={closeDrill} />}
      </div>
    </main>
  );
}
