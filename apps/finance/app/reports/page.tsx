"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getAccounts, getMe, getTransactions, type Account, type Transaction } from "@/lib/api";
import AppNav from "@/app/components/AppNav";
import { usePreferences } from "@/lib/preferences";
import TransactionsModal, { type Drilldown } from "@/app/dashboard/TransactionsModal";
import ReportsView from "./ReportsView";

// Income, spending and cash flow for a week, month, quarter or year, with
// the previous one alongside.
export default function ReportsPage() {
  // Redraws amounts when the hours-of-work switch is flipped.
  usePreferences();
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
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
        const [accountsRes, transactionsRes] = await Promise.all([getAccounts(), getTransactions({ all: true })]);
        setAccounts(accountsRes.accounts);
        setTransactions(transactionsRes.transactions);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load reports");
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

        <div className="mt-8">
          <h1 className="text-2xl font-semibold">Reports</h1>
          <p className="text-sm text-slate-400">Income, spending and cash flow, period by period</p>
        </div>

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}

        {!loading && !error && (
          <ReportsView
            accounts={accounts}
            transactions={transactions}
            ownerFirstName={ownerName.trim().split(/\s+/)[0]?.toUpperCase() ?? ""}
            onDrill={setDrill}
          />
        )}

        {drill && <TransactionsModal drill={drill} onClose={closeDrill} />}
      </div>
    </main>
  );
}
