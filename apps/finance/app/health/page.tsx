"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getAccounts, getMe, getTransactions, type Account, type Transaction } from "@/lib/api";
import { isLockedSavings, isRefund, monthKey } from "@/lib/finance";
import { detectBills, keyOf, shiftMonth, spendableTransactions, sum } from "@/lib/insights";
import { usePreferences } from "@/lib/preferences";
import AppNav from "@/app/components/AppNav";

// A 0-100 score from five plain checks on your own numbers, each explained,
// so it says what to work on rather than just grading. Not financial advice.

type Factor = {
  id: string;
  title: string;
  weight: number;
  score: number; // 0-100
  value: string;
  detail: string;
  tip: string;
  href?: string;
};

// Straight line between (x0, 0) and (x1, 100), clamped.
const ramp = (x: number, x0: number, x1: number) => Math.round(Math.min(Math.max((x - x0) / (x1 - x0), 0), 1) * 100);

function band(score: number) {
  if (score >= 80) return { label: "Strong", tone: "text-emerald-400", mark: "✓", color: "#10b981" };
  if (score >= 60) return { label: "Good", tone: "text-cyan-300", mark: "✓", color: "#3987e5" };
  if (score >= 40) return { label: "Fair", tone: "text-amber-300", mark: "!", color: "#d97706" };
  return { label: "Needs work", tone: "text-rose-400", mark: "✕", color: "#e66767" };
}

export default function HealthPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [ownerName, setOwnerName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        setError(err instanceof ApiError ? err.message : "Failed to load your numbers");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [router]);

  const ownerFirstName = ownerName.trim().split(/\s+/)[0]?.toUpperCase() ?? "";

  const money = usePreferences().format;
  const h = useMemo(() => {
    if (!transactions.length) return null;
    const nowKey = monthKey(new Date());
    const firstKey = transactions.reduce((min, tx) => (keyOf(tx) < min ? keyOf(tx) : min), nowKey);
    const spendable = spendableTransactions(accounts, transactions, ownerFirstName);
    const monthTotals = (k: string) => {
      const txs = spendable.filter((tx) => keyOf(tx) === k);
      const spent =
        sum(txs.filter((tx) => tx.type === "EXPENSE")) - sum(txs.filter((tx) => tx.type === "INCOME" && isRefund(tx)));
      const income = sum(txs.filter((tx) => tx.type === "INCOME" && !isRefund(tx)));
      return { spent, income };
    };
    // Whole months only: the three (and six) before this one that have data.
    const last = (n: number) => Array.from({ length: n }, (_, i) => shiftMonth(nowKey, -(i + 1))).filter((k) => k >= firstKey);
    const three = last(3).map(monthTotals);
    const six = last(6).map(monthTotals);
    if (!three.length) return null;
    const avgIncome = three.reduce((s, m) => s + m.income, 0) / three.length;
    const avgSpent = three.reduce((s, m) => s + m.spent, 0) / three.length;

    const totalIncome = three.reduce((s, m) => s + m.income, 0);
    const savingsRate = totalIncome > 0 ? (totalIncome - three.reduce((s, m) => s + m.spent, 0)) / totalIncome : -1;

    const liquid = accounts
      .filter((a) => !isLockedSavings(a) && a.type !== "CREDIT_CARD" && a.type !== "LOAN")
      .reduce((s, a) => s + Number(a.balance), 0);
    const cushionMonths = avgSpent > 0 ? liquid / avgSpent : 0;

    const cardDebt = accounts
      .filter((a) => a.type === "CREDIT_CARD" || a.type === "LOAN")
      .reduce((s, a) => s + Math.max(-Number(a.balance), 0), 0);
    const debtShare = avgIncome > 0 ? cardDebt / avgIncome : cardDebt > 0 ? 9 : 0;

    const bills = detectBills(spendable, nowKey, ownerFirstName).reduce((s, b) => s + b.usualAmount, 0);
    const billShare = avgIncome > 0 ? bills / avgIncome : bills > 0 ? 1 : 0;

    const goodMonths = six.filter((m) => m.income >= m.spent).length;

    const factors: Factor[] = [
      {
        id: "savings",
        title: "Savings rate",
        weight: 25,
        score: ramp(savingsRate, 0, 0.2),
        value: `${Math.round(savingsRate * 100)}%`,
        detail: `Of the ${money(totalIncome)} that came in over the last ${three.length} months, this much was left after spending.`,
        tip: "20% or more scores full marks (the 20 of 50/30/20).",
        href: "/budgets",
      },
      {
        id: "cushion",
        title: "Emergency cushion",
        weight: 25,
        score: ramp(cushionMonths, 0.5, 6),
        value: `${cushionMonths.toFixed(1)} months`,
        detail: `${money(liquid)} in accounts you can reach (savings pots included, KWSP and Tabung Haji not) against ${money(avgSpent)} spent in a usual month.`,
        tip: "Six months of spending scores full marks; money set aside for a goal still counts here.",
        href: "/plan?tab=save",
      },
      {
        id: "debt",
        title: "Card balances",
        weight: 20,
        score: 100 - ramp(debtShare, 0.1, 1),
        value: money(cardDebt),
        detail: avgIncome > 0 ? `Owed on cards now, ${Math.round(debtShare * 100)}% of a usual month's income.` : "Owed on cards now.",
        tip: "Under 10% of a month's income scores full marks; paying each statement in full keeps it there.",
        href: "/plan?tab=owe",
      },
      {
        id: "bills",
        title: "Fixed bills",
        weight: 15,
        score: 100 - ramp(billShare, 0.3, 0.6),
        value: `${money(bills)}/mo`,
        detail: avgIncome > 0 ? `Regular payments take ${Math.round(billShare * 100)}% of a usual month's income.` : "Regular monthly payments.",
        tip: "Up to 30% of income scores full marks; more leaves little room when something changes.",
        href: "/plan",
      },
      {
        id: "steady",
        title: "Months in the black",
        weight: 15,
        score: six.length ? Math.round((goodMonths / six.length) * 100) : 0,
        value: `${goodMonths} of ${six.length}`,
        detail: `Months where what came in covered what went out, over the last ${six.length}.`,
        tip: "Every month in the black scores full marks.",
        href: "/reports",
      },
    ];
    const total = Math.round(factors.reduce((s, f) => s + f.score * f.weight, 0) / factors.reduce((s, f) => s + f.weight, 0));
    return { factors, total, months: three.length };
  }, [accounts, transactions, ownerFirstName, money]);

  const overall = h ? band(h.total) : null;
  const weakest = h ? [...h.factors].sort((a, b) => a.score - b.score)[0] : null;

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />
        <div className="mt-8">
          <h1 className="text-2xl font-semibold">Health score</h1>
          <p className="text-sm text-slate-400">Five checks on your own numbers, from your last few whole months</p>
        </div>

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}
        {!loading && !error && !h && <p className="mt-8 text-slate-400">Not enough history yet: the score needs at least one whole month of transactions.</p>}

        {h && overall && (
          <>
            <section className="mt-6 flex flex-col items-center gap-6 rounded-[2rem] border border-white/10 bg-white/5 p-6 sm:flex-row sm:p-8">
              <ScoreRing score={h.total} color={overall.color} />
              <div className="text-center sm:text-left">
                <p className={`text-xl font-semibold ${overall.tone}`}>
                  <span aria-hidden>{overall.mark} </span>
                  {overall.label}
                </p>
                <p className="mt-1 text-sm text-slate-300">
                  {h.total} out of 100, weighted across the checks below.
                  {weakest && weakest.score < 80 && (
                    <>
                      {" "}
                      The most room to improve is <span className="font-medium text-white">{weakest.title.toLowerCase()}</span>.
                    </>
                  )}
                </p>
                <p className="mt-2 text-xs text-slate-500">A guide from your own records, not financial advice.</p>
              </div>
            </section>

            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {h.factors.map((f) => {
                const b = band(f.score);
                return (
                  <li key={f.id} className="rounded-[2rem] border border-white/10 bg-white/5 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-semibold">{f.title}</h2>
                        <p className="text-2xl font-semibold tabular-nums">{f.value}</p>
                      </div>
                      <span className={`shrink-0 text-sm font-medium ${b.tone}`}>
                        <span aria-hidden>{b.mark} </span>
                        {b.label}
                      </span>
                    </div>
                    <span
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={f.score}
                      aria-label={`${f.title} score`}
                      className="mt-3 block h-2 overflow-hidden rounded-full bg-white/10"
                    >
                      <span className="block h-full rounded-full" style={{ width: `${Math.max(f.score, 2)}%`, background: b.color }} />
                    </span>
                    <p className="mt-1 text-right text-xs tabular-nums text-slate-500">
                      {f.score}/100 · counts {f.weight}%
                    </p>
                    <p className="mt-2 text-sm text-slate-300">{f.detail}</p>
                    <p className="mt-1 text-xs text-slate-400">{f.tip}</p>
                    {f.href && (
                      <Link href={f.href} className="mt-2 inline-block text-sm text-cyan-300 hover:underline">
                        See the details
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </main>
  );
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const size = 148;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Health score ${score} out of 100`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-white)" strokeOpacity={0.1} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(Math.max(score, 1) / 100) * circ} ${circ}`}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tabular-nums text-white">{score}</span>
        <span className="text-xs text-slate-400">of 100</span>
      </span>
    </div>
  );
}
