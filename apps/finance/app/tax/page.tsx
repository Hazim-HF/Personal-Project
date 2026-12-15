"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getMe, getTaxClaims, getTransactions, type TaxClaim, type Transaction } from "@/lib/api";
import AppNav from "@/app/components/AppNav";
import TaxView from "./TaxView";

// Tax relief tracker: what's been spent on things LHDN gives relief for this
// year, how close each relief is to its limit, claimable spending spotted in
// the bank statements, and a rough tax estimate.
export default function TaxPage() {
  const router = useRouter();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [claims, setClaims] = useState<TaxClaim[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [initialYear, setInitialYear] = useState(() => new Date().getFullYear());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        await getMe();
        const [transactionsRes, claimsRes] = await Promise.all([getTransactions({ all: true }), getTaxClaims()]);
        setTransactions(transactionsRes.transactions);
        setClaims(claimsRes.claims);
        setYears(claimsRes.years);
        // /tax?year=2025 opens that year.
        const year = Number(new URLSearchParams(window.location.search).get("year"));
        if (Number.isInteger(year) && year >= 2000 && year <= 2100) setInitialYear(year);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load your tax claims");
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
          <TaxView
            transactions={transactions}
            claims={claims}
            years={years}
            initialYear={initialYear}
            onClaimsChange={setClaims}
          />
        )}
      </div>
    </main>
  );
}
