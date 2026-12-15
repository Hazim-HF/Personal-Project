"use client";

import { useMemo, useState } from "react";
import AppNav from "@/app/components/AppNav";
import { formatMYR as formatRM } from "@/app/dashboard/charts";

// Monthly payment and total cost of a loan. Malaysian car and personal loans
// usually quote a flat rate (interest on the full amount for the whole
// tenure); home loans charge on the balance left (reducing). The effective
// rate puts a flat rate on the same footing as a reducing one.

type Method = "flat" | "reducing";

// Payment that clears `principal` over `n` months at monthly rate `r`.
function annuity(principal: number, r: number, n: number) {
  return r === 0 ? principal / n : (principal * r) / (1 - (1 + r) ** -n);
}

// The yearly reducing rate that gives the same monthly payment (bisection).
function effectiveRate(principal: number, payment: number, n: number) {
  if (payment * n <= principal) return 0;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (annuity(principal, mid, n) > payment) hi = mid;
    else lo = mid;
  }
  return ((lo + hi) / 2) * 12;
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-white outline-none focus:border-cyan-400/50";

export default function LoanCalculatorPage() {
  const [amount, setAmount] = useState("50000");
  const [rate, setRate] = useState("3.5");
  const [years, setYears] = useState("9");
  const [method, setMethod] = useState<Method>("flat");

  const result = useMemo(() => {
    const p = Number(amount);
    const yearly = Number(rate) / 100;
    const n = Math.round(Number(years) * 12);
    if (!(p > 0) || !(yearly >= 0) || !(n > 0) || n > 600) return null;

    let monthly: number;
    let interest: number;
    // Interest and principal paid in each year, and what's left at its end.
    const schedule: { year: number; paid: number; interest: number; principal: number; left: number }[] = [];
    if (method === "flat") {
      interest = p * yearly * (n / 12);
      monthly = (p + interest) / n;
      // Flat-rate loans spread interest evenly across the months.
      for (let y = 0; y < Math.ceil(n / 12); y++) {
        const months = Math.min(12, n - y * 12);
        const yi = (interest / n) * months;
        const yp = (p / n) * months;
        schedule.push({ year: y + 1, paid: monthly * months, interest: yi, principal: yp, left: p - (p / n) * Math.min((y + 1) * 12, n) });
      }
    } else {
      const r = yearly / 12;
      monthly = annuity(p, r, n);
      interest = monthly * n - p;
      let balance = p;
      for (let y = 0; y < Math.ceil(n / 12); y++) {
        let yi = 0;
        let yp = 0;
        for (let m = 0; m < 12 && y * 12 + m < n; m++) {
          const i = balance * r;
          yi += i;
          yp += monthly - i;
          balance -= monthly - i;
        }
        schedule.push({ year: y + 1, paid: yi + yp, interest: yi, principal: yp, left: Math.max(balance, 0) });
      }
    }
    return { monthly, interest, total: p + interest, n, eir: method === "flat" ? effectiveRate(p, monthly, n) : yearly, schedule, p };
  }, [amount, rate, years, method]);

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />
        <div className="mt-8">
          <h1 className="text-2xl font-semibold">Loan calculator</h1>
          <p className="text-sm text-slate-400">What a loan costs each month and in total</p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,20rem)_1fr]">
          <form className="space-y-4 rounded-[2rem] border border-white/10 bg-white/5 p-5" onSubmit={(e) => e.preventDefault()}>
            <div role="radiogroup" aria-label="Interest type" className="grid grid-cols-2 rounded-full border border-white/10 p-1 text-sm">
              {(["flat", "reducing"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={method === m}
                  onClick={() => setMethod(m)}
                  className={`rounded-full px-3 py-1.5 font-medium transition ${method === m ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"}`}
                >
                  {m === "flat" ? "Flat rate" : "Reducing balance"}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">
              {method === "flat"
                ? "Car loans and most personal loans: interest on the full amount for the whole tenure."
                : "Home loans: interest only on what's still owed, so it shrinks as you pay."}
            </p>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-300">Loan amount (RM)</span>
              <input type="number" inputMode="decimal" min="0" step="100" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-300">Interest rate (% a year)</span>
              <input type="number" inputMode="decimal" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-300">Tenure (years)</span>
              <input type="number" inputMode="decimal" min="0.5" max="50" step="0.5" value={years} onChange={(e) => setYears(e.target.value)} className={inputClass} />
            </label>
          </form>

          <div className="min-w-0 space-y-6">
            {!result ? (
              <p className="rounded-[2rem] border border-white/10 bg-white/5 p-6 text-slate-400">Enter an amount, a rate and a tenure of up to 50 years.</p>
            ) : (
              <>
                <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6">
                  <p className="text-sm text-slate-400">Monthly payment</p>
                  <p className="text-4xl font-semibold tabular-nums">{formatRM(result.monthly)}</p>
                  <p className="mt-1 text-sm text-slate-400">for {result.n} months</p>
                  <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-slate-400">Total interest</dt>
                      <dd className="font-semibold tabular-nums text-rose-400">{formatRM(result.interest)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Total you repay</dt>
                      <dd className="font-semibold tabular-nums">{formatRM(result.total)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400" title="The reducing-balance rate with the same monthly payment">
                        Effective rate
                      </dt>
                      <dd className="font-semibold tabular-nums">{(result.eir * 100).toFixed(2)}% a year</dd>
                    </div>
                  </dl>
                  {/* Share of the total that is interest */}
                  <div className="mt-5">
                    <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Principal ${Math.round((result.p / result.total) * 100)}%, interest ${Math.round((result.interest / result.total) * 100)}%`}>
                      <span className="h-full rounded-l-full" style={{ width: `${(result.p / result.total) * 100}%`, background: "#3987e5" }} />
                      {result.interest > 0 && <span className="h-full rounded-r-full" style={{ width: `${(result.interest / result.total) * 100}%`, background: "#d95926" }} />}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-300">
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "#3987e5" }} aria-hidden />
                        Amount borrowed {Math.round((result.p / result.total) * 100)}%
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "#d95926" }} aria-hidden />
                        Interest {Math.round((result.interest / result.total) * 100)}%
                      </span>
                    </div>
                  </div>
                  {method === "flat" && result.eir > 0 && (
                    <p className="mt-4 text-sm text-slate-400">
                      A flat {Number(rate).toFixed(2)}% costs about the same as {(result.eir * 100).toFixed(2)}% on a reducing balance, so compare loans on the
                      effective rate.
                    </p>
                  )}
                </section>

                <section className="rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
                  <h2 className="font-semibold">Year by year</h2>
                  <div className="mt-3 max-h-96 overflow-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-slate-900 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="py-2 text-left font-medium">Year</th>
                          <th className="py-2 pl-3 text-right font-medium">Interest</th>
                          <th className="hidden py-2 pl-3 text-right font-medium sm:table-cell">Principal</th>
                          <th className="py-2 pl-3 text-right font-medium">Owed after</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {result.schedule.map((row) => (
                          <tr key={row.year}>
                            <td className="py-1.5 text-slate-200">{row.year}</td>
                            <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums text-slate-300">{formatRM(row.interest)}</td>
                            <td className="hidden whitespace-nowrap py-1.5 pl-3 text-right tabular-nums text-slate-300 sm:table-cell">{formatRM(row.principal)}</td>
                            <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums text-white">{formatRM(row.left)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
