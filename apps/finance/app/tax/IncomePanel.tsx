"use client";

import { useState, type ReactNode } from "react";
import { formatMYR as formatRM } from "@/app/dashboard/charts";
import { findRelief, type Relief, type ReliefTotal, type Suggestion } from "@/lib/taxRelief";
import { EA_LINES, eaCode, type EaForm, type EaSection, type IncomeSource, type TaxWorking } from "@/lib/taxFiling";
import { Card, Line, Outcome, Segmented } from "./ui";

const SECTIONS: { id: EaSection; label: string }[] = [
  { id: "income", label: "B · Income from employment" },
  { id: "paid", label: "D · Taken from your pay" },
  { id: "contributions", label: "E · Your contributions" },
];

const inputClass =
  "rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400";

// The "Your tax" tab: where the income comes from (an estimate, or the EA
// form line by line), the tax worked out step by step, and what each relief
// saves.
export default function IncomePanel({
  year,
  source,
  onSource,
  income,
  onIncome,
  pcb,
  onPcb,
  ea,
  onEaLine,
  eaIncome,
  epfGuess,
  takeHome,
  eaSuggestions,
  reliefs,
  onSuggestion,
  working,
  paid,
  saved,
  savings,
}: {
  year: number;
  source: IncomeSource;
  onSource: (source: IncomeSource) => void;
  income: string;
  onIncome: (value: string) => void;
  pcb: string;
  onPcb: (value: string) => void;
  ea: EaForm;
  onEaLine: (key: string, value: string) => void;
  eaIncome: number;
  epfGuess: { fullYear: number; months: number } | null;
  takeHome: number;
  eaSuggestions: Suggestion[];
  reliefs: Relief[];
  onSuggestion: (s: Suggestion) => void;
  working: TaxWorking | null;
  paid: { pcb: number; cp38: number } | null;
  saved: number;
  savings: { total: ReliefTotal; saves: number }[];
}) {
  const [allLines, setAllLines] = useState(() => EA_LINES.some((l) => l.more && ea[l.key]));
  const lines = EA_LINES.filter((l) => allLines || !l.more);
  const guess = epfGuess && epfGuess.fullYear > 0 ? epfGuess : null;

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <Card
        title={`Your income for ${year}`}
        subtitle={
          source === "ea"
            ? "Type each figure from your EA form. Leave out lines that are blank on yours."
            : "A rough figure until your EA form arrives at the end of February."
        }
      >
        <Segmented
          label="Where the income comes from"
          options={[
            { id: "estimate", label: "Estimate" },
            { id: "ea", label: "EA form" },
          ]}
          value={source}
          onChange={onSource}
        />

        {source === "estimate" ? (
          <div className="mt-4 grid gap-3">
            <label className="block text-xs text-slate-400">
              Gross income for {year} (RM)
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="100"
                value={income}
                onChange={(e) => onIncome(e.target.value)}
                placeholder="Before EPF and tax"
                className={`mt-1 w-full ${inputClass}`}
              />
            </label>
            {guess && Math.round(Number(income)) !== guess.fullYear && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-400/20 bg-cyan-400/5 px-3 py-2 text-xs text-slate-300">
                <span>
                  Your EPF contributions ({guess.months} {guess.months === 1 ? "month" : "months"} so far) point to about{" "}
                  <span className="font-semibold tabular-nums text-white">{formatRM(guess.fullYear)}</span> for the year.
                </span>
                <button onClick={() => onIncome(String(guess.fullYear))} className="font-medium text-cyan-300 hover:text-cyan-200">
                  Use this
                </button>
              </div>
            )}
            <label className="block text-xs text-slate-400">
              Tax already deducted, PCB (RM) <span className="text-slate-500">(optional)</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="10"
                value={pcb}
                onChange={(e) => onPcb(e.target.value)}
                className={`mt-1 w-full ${inputClass}`}
              />
            </label>
            <p className="text-xs leading-relaxed text-slate-500">
              Your payslips show both. Your accounts only see take-home pay
              {takeHome > 0 && <>, {formatRM(takeHome)} so far</>}. These figures stay on this device.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {SECTIONS.map((section) => {
              const shown = lines.filter((l) => l.section === section.id);
              if (!shown.length) return null;
              return (
                <fieldset key={section.id}>
                  <legend className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-500">{section.label}</legend>
                  <div className="mt-2 space-y-2">
                    {shown.map((l) => (
                      <label key={l.key} className="flex items-center gap-3 text-sm">
                        <span className="w-11 shrink-0 rounded-lg bg-white/5 px-1.5 py-1 text-center font-mono text-xs text-slate-300">
                          {eaCode(l.key)}
                        </span>
                        <span className="min-w-0 flex-1 text-slate-300">{l.label}</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          value={ea[l.key] ?? ""}
                          onChange={(e) => onEaLine(l.key, e.target.value)}
                          aria-label={`${eaCode(l.key)} ${l.label}`}
                          className={`${inputClass} w-28 shrink-0 text-right tabular-nums sm:w-32`}
                        />
                      </label>
                    ))}
                  </div>
                  {section.id === "income" && (
                    <dl className="mt-2 border-t border-white/10 pt-2 text-sm">
                      <Line label="Employment income" value={formatRM(eaIncome)} strong />
                    </dl>
                  )}
                </fieldset>
              );
            })}
            <button onClick={() => setAllLines((v) => !v)} className="text-sm text-cyan-300 hover:text-cyan-200">
              {allLines ? "Fewer lines" : "Show every line (B1(d)–B6, D2)"}
            </button>

            {eaSuggestions.length > 0 && (
              <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-300">Claim from your EA form</p>
                <ul className="mt-1 divide-y divide-white/5">
                  {eaSuggestions.map((s) => (
                    <li key={s.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 text-slate-300">{findRelief(reliefs, s.relief)?.label ?? s.relief}</span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="tabular-nums text-white">{formatRM(s.amount)}</span>
                        <button
                          onClick={() => onSuggestion(s)}
                          className="rounded-full bg-cyan-400 px-3 py-1 text-xs font-medium text-slate-950 transition hover:bg-cyan-300"
                        >
                          {s.updates ? "Update" : "Add"}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs leading-relaxed text-slate-500">
              B2, arrears for earlier years, is taxed in the year it was earned, so it&apos;s left out. Section F (tax-free
              allowances) isn&apos;t taxed. These figures stay on this device.
            </p>
          </div>
        )}
      </Card>

      <div className="space-y-6">
        <Card title="How your tax is worked out">
          {working ? <Working year={year} working={working} paid={paid} /> : (
            <p className="text-sm text-slate-400">
              Enter your income {source === "ea" ? "from the EA form" : "for the year"} to see the tax worked out line by line.
            </p>
          )}
        </Card>

        {working && (
          <Card
            title="What each relief saves"
            subtitle={
              savings.length
                ? `Each on its own, at your tax rates. Together your claims save about ${formatRM(saved)}.`
                : "Add claims to see how much tax each one saves."
            }
          >
            {savings.length > 0 && <Savings savings={savings} />}
          </Card>
        )}
      </div>
    </div>
  );
}

function Working({ year, working: w, paid }: { year: number; working: TaxWorking; paid: { pcb: number; cp38: number } | null }) {
  const steps: { title: string; body: ReactNode }[] = [
    {
      title: "Income",
      body: (
        <>
          <Line label="Employment income" value={formatRM(w.income)} />
          {w.donations > 0 && <Line label="Less approved donations (up to 10%)" value={`− ${formatRM(w.donations)}`} />}
          <Line label="Total income" value={formatRM(w.totalIncome)} strong />
        </>
      ),
    },
    {
      title: "Reliefs",
      body: (
        <>
          <Line label="Self, automatic" value={`− ${formatRM(w.automatic)}`} />
          <Line label="Your claims" value={`− ${formatRM(w.claimed)}`} />
          <Line label="Chargeable income" value={formatRM(w.chargeable)} strong />
        </>
      ),
    },
    {
      title: "Tax",
      body: (
        <>
          {w.lower > 0 && <Line label={`On the first ${formatRM(w.lower)}`} value={formatRM(w.lowerTax)} muted />}
          <Line
            label={`On ${w.lower > 0 ? "the next" : "the first"} ${formatRM(w.chargeable - w.lower)} at ${Math.round(w.rate * 100)}%`}
            value={formatRM(w.restTax)}
            muted
          />
          <Line label="Tax" value={formatRM(w.tax)} strong />
        </>
      ),
    },
  ];
  if (w.smallRebate > 0 || w.zakat > 0) {
    steps.push({
      title: "Rebates",
      body: (
        <>
          {w.smallRebate > 0 && <Line label="Chargeable income RM 35,000 or less" value={`− ${formatRM(w.smallRebate)}`} />}
          {w.zakat > 0 && <Line label="Zakat and fitrah" value={`− ${formatRM(w.zakat)}`} />}
          <Line label={`Tax for ${year}`} value={formatRM(w.payable)} strong />
        </>
      ),
    });
  }
  if (paid) {
    steps.push({
      title: "Already paid",
      body: (
        <>
          <Line label="PCB" value={`− ${formatRM(paid.pcb)}`} />
          {paid.cp38 > 0 && <Line label="CP38" value={`− ${formatRM(paid.cp38)}`} />}
          <Outcome payable={w.payable} paid={paid.pcb + paid.cp38} />
        </>
      ),
    });
  }

  return (
    <>
      <ol className="space-y-4">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-3">
            <span
              aria-hidden
              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-slate-300"
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white">{step.title}</p>
              <dl className="mt-1 space-y-1 text-sm">{step.body}</dl>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-400">
        {w.rate > 0
          ? `You're in the ${Math.round(w.rate * 100)}% band, so each RM 100 more relief saves about RM ${Math.round(w.rate * 100)}.`
          : "Your chargeable income is in the 0% band, so more relief won't lower the tax."}
        {!paid && " Add the PCB you've paid to see a refund or balance."}
      </p>
    </>
  );
}

// One bar per relief, longest first, all one colour; the value is written out.
function Savings({ savings }: { savings: { total: ReliefTotal; saves: number }[] }) {
  const most = Math.max(...savings.map((s) => s.saves), 1);
  return (
    <ul className="space-y-3">
      {savings.map(({ total, saves }) => (
        <li key={total.relief.key}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-slate-300">{total.relief.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-white">{formatRM(saves)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <div className="h-full rounded-full bg-cyan-400" style={{ width: `${(saves / most) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
