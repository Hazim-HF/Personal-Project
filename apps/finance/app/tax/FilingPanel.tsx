"use client";

import { type ReactNode } from "react";
import { type TaxClaim } from "@/lib/api";
import { formatMYR as formatRM } from "@/app/dashboard/charts";
import { type Relief, type ReliefTotal } from "@/lib/taxRelief";
import { claimsCsv, filingRank, keyDates, plainAmount, type IncomeSource, type TaxWorking } from "@/lib/taxFiling";
import { Card, CopyButton } from "./ui";

type Row = { label: string; amount: number; sub?: boolean; strong?: boolean; note?: string };
type Section = { title: string; rows: Row[]; empty?: ReactNode };

const longDate = (d: Date) => d.toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });

// The "Filing" tab: the figures to type into MyTax in the order the e-BE
// form asks for them, checks before filing, the dates that matter and an
// export of every claim for the records.
export default function FilingPanel({
  year,
  reliefs,
  totals,
  claims,
  working,
  paid,
  source,
  eaFilled,
  noReceipt,
  overLimit,
  pending,
  onTab,
}: {
  year: number;
  reliefs: Relief[];
  totals: ReliefTotal[];
  claims: TaxClaim[];
  working: TaxWorking | null;
  paid: { pcb: number; cp38: number } | null;
  source: IncomeSource;
  eaFilled: boolean;
  noReceipt: number;
  overLimit: number;
  pending: number;
  onTab: (tab: "reliefs" | "tax") => void;
}) {
  const filed = totals
    .filter((t) => t.relief.kind === "relief" && t.counted > 0)
    .sort((a, b) => filingRank(a.relief.key) - filingRank(b.relief.key));
  const reliefTotal = filed.reduce((s, t) => s + t.counted, 0);
  const donations = totals.find((t) => t.relief.kind === "deduction")?.counted ?? 0;
  const zakat = working ? working.zakat : (totals.find((t) => t.relief.kind === "rebate")?.counted ?? 0);
  const fromEa = source === "ea" && eaFilled;

  const sections: Section[] = [
    {
      title: "Income",
      rows: [
        ...(working ? [{ label: "Statutory income from employment", amount: working.income, note: fromEa ? "EA form" : "Estimate" }] : []),
        ...(donations > 0 ? [{ label: "Approved donations and gifts", amount: donations }] : []),
      ],
      empty: (
        <button onClick={() => onTab("tax")} className="text-sm text-cyan-300 hover:text-cyan-200">
          Add your income on Your tax →
        </button>
      ),
    },
    {
      title: "Reliefs",
      rows: [
        ...filed.flatMap((t): Row[] => [
          { label: t.relief.label, amount: t.counted, note: t.relief.automatic ? "Automatic" : undefined },
          ...t.parts.filter((p) => p.counted > 0 && t.parts.length > 1).map((p) => ({ label: p.part.label, amount: p.counted, sub: true })),
        ]),
        { label: "Total relief", amount: reliefTotal, strong: true },
      ],
    },
    { title: "Rebates", rows: zakat > 0 ? [{ label: "Zakat and fitrah", amount: zakat }] : [] },
    {
      title: "Tax already paid",
      rows: paid
        ? [
            { label: "Monthly tax deductions (PCB)", amount: paid.pcb },
            ...(paid.cp38 > 0 ? [{ label: "CP38", amount: paid.cp38 }] : []),
          ]
        : [],
    },
  ];
  if (working) {
    const balance = paid ? paid.pcb + paid.cp38 - working.payable : null;
    sections.push({
      title: "What it comes to",
      rows: [
        { label: "Chargeable income", amount: working.chargeable },
        { label: `Tax for ${year}`, amount: working.payable, strong: balance === null },
        ...(balance !== null
          ? [{ label: balance >= 0 ? "Refund due to you" : "Balance to pay", amount: Math.abs(balance), strong: true }]
          : []),
      ],
    });
  }

  const allText = [
    `YA ${year} figures`,
    ...sections
      .filter((s) => s.rows.length)
      .flatMap((s) => ["", s.title.toUpperCase(), ...s.rows.map((r) => `${r.sub ? "  " : ""}${r.label}: ${plainAmount(r.amount)}`)]),
  ].join("\n");

  function download() {
    const blob = new Blob([claimsCsv(claims, reliefs)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tax-claims-ya${year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dates = keyDates(year);
  const next = dates.find((d) => d.date >= today);

  const checks: { ok: boolean; text: string; action?: ReactNode }[] = [
    fromEa
      ? { ok: true, text: "Income is from your EA form" }
      : {
          ok: false,
          text: working ? "Income is an estimate. Enter your EA form when it arrives." : "No income yet. Enter your EA form, or an estimate for now.",
          action: <TabLink onClick={() => onTab("tax")}>Enter EA form</TabLink>,
        },
    claims.length === 0
      ? { ok: false, text: "No claims yet; only the automatic relief counts" }
      : noReceipt > 0
        ? { ok: false, text: `${noReceipt} ${noReceipt === 1 ? "claim has" : "claims have"} no receipt marked as kept` }
        : { ok: true, text: "Every claim has a receipt" },
    pending > 0
      ? {
          ok: false,
          text: `${pending} ${pending === 1 ? "payment" : "payments"} in your spending still to look at`,
          action: <TabLink onClick={() => onTab("reliefs")}>Review</TabLink>,
        }
      : { ok: true, text: "Nothing left to review in your spending" },
    ...(overLimit > 0.005 ? [{ ok: false, text: `${formatRM(overLimit)} claimed over the limits won't count` }] : []),
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
      <div className="lg:col-span-2">
        <Card
          title="Your figures for MyTax"
          subtitle="Grouped the way the e-BE form asks: income, reliefs, rebates, then tax already paid. Copy each one into MyTax."
          right={<CopyButton text={allText} label="Copy all" what="figures" />}
        >
          <div className="space-y-5">
            {sections.map((section) => (
              <div key={section.title}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-500">{section.title}</h3>
                {section.rows.length ? (
                  <ul className="mt-1 divide-y divide-white/5">
                    {section.rows.map((row, i) => (
                      <li key={`${row.label}-${i}`} className={`flex items-center gap-3 py-2 text-sm ${row.sub ? "pl-4" : ""}`}>
                        <span className={`min-w-0 flex-1 ${row.strong ? "font-semibold text-white" : row.sub ? "text-slate-400" : "text-slate-300"}`}>
                          {row.sub && <span aria-hidden>└ </span>}
                          {row.label}
                          {row.note && <span className="ml-2 text-xs text-slate-500">{row.note}</span>}
                        </span>
                        <span className={`shrink-0 tabular-nums ${row.strong ? "font-semibold text-white" : "text-slate-200"}`}>
                          {formatRM(row.amount)}
                        </span>
                        <CopyButton text={plainAmount(row.amount)} what={row.label} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-1 py-2 text-sm text-slate-500">{section.empty ?? "Nothing for this year."}</div>
                )}
              </div>
            ))}
          </div>
          <p className="mt-5 border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-500">
            You file on MyTax yourself; this app never files for you or asks for your MyTax password. Figures are capped at
            each limit, the way LHDN counts them.
          </p>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Before you file">
          <ul className="space-y-2.5 text-sm">
            {checks.map((c) => (
              <li key={c.text} className="flex gap-2">
                <span aria-hidden className={`shrink-0 font-semibold ${c.ok ? "text-emerald-400" : "text-amber-300"}`}>
                  {c.ok ? "✓" : "!"}
                </span>
                <span className="min-w-0 flex-1 text-slate-300">
                  <span className="sr-only">{c.ok ? "Done: " : "To do: "}</span>
                  {c.text}
                  {c.action && <> {c.action}</>}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Key dates">
          <ol className="space-y-3">
            {dates.map((d) => {
              const past = d.date < today;
              const isNext = d === next;
              // Counting today, the way the days left to spend are counted above.
              const days = Math.round((d.date.getTime() - today.getTime()) / 86_400_000) + 1;
              return (
                <li key={d.label} className="flex gap-3 text-sm">
                  <span
                    aria-hidden
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isNext ? "bg-cyan-400" : past ? "bg-slate-600" : "bg-white/20"}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={past ? "text-slate-500" : "text-white"}>
                      {d.label}
                      {past && <span className="text-emerald-400"> ✓</span>}
                    </p>
                    <p className="text-xs text-slate-400">
                      <span className="tabular-nums">{longDate(d.date)}</span>
                      {isNext && (
                        <span className="font-medium text-cyan-300"> · {days === 1 ? "today" : `${days} days left`}</span>
                      )}
                      {" · "}
                      {d.note}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>

        <Card title="Records" subtitle="Every claim with its date, relief, amount and whether you kept the receipt.">
          <button
            onClick={download}
            disabled={!claims.length}
            className="rounded-full border border-cyan-400/40 px-4 py-1.5 text-sm text-cyan-300 transition hover:bg-cyan-400/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Download claims (CSV)
          </button>
          {!claims.length && <p className="mt-2 text-xs text-slate-500">Nothing to download until you add a claim.</p>}
        </Card>
      </div>
    </div>
  );
}

function TabLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="whitespace-nowrap text-cyan-300 hover:text-cyan-200">
      {children} →
    </button>
  );
}
