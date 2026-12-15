import { type TaxClaim } from "@/lib/api";
import {
  bandOf,
  estimateTax,
  findRelief,
  partLabel,
  sumReliefs,
  taxOn,
  type EaClaims,
  type Relief,
  type ReliefTotal,
} from "@/lib/taxRelief";

// Working out the tax: income from the EA form (or an estimate), the tax
// step by step, what each relief saves, the dates that matter, and the
// figures to type into MyTax. Income figures stay in this browser only.

// ---- EA form -------------------------------------------------------------

export type EaSection = "income" | "paid" | "contributions";
export type EaLine = { key: string; label: string; section: EaSection; more?: boolean };

// Lines of the EA form (C.P.8A) the tax depends on, keyed by their number on
// the form. B2, arrears for earlier years, is left out: it's taxed in the year
// it was earned.
export const EA_LINES: EaLine[] = [
  { key: "B1a", label: "Gross salary, wages or leave pay, incl. overtime", section: "income" },
  { key: "B1b", label: "Fees, commission or bonus", section: "income" },
  { key: "B1c", label: "Tips, perquisites, awards or other allowances", section: "income" },
  { key: "B1d", label: "Income tax your employer paid for you", section: "income", more: true },
  { key: "B1e", label: "Employee share option (ESOS) benefit", section: "income", more: true },
  { key: "B1f", label: "Gratuity", section: "income", more: true },
  { key: "B3", label: "Benefits in kind", section: "income", more: true },
  { key: "B4", label: "Value of living accommodation", section: "income", more: true },
  { key: "B5", label: "Refund from an unapproved fund", section: "income", more: true },
  { key: "B6", label: "Compensation for loss of employment (taxable part)", section: "income", more: true },
  { key: "D1", label: "Monthly tax deductions (PCB)", section: "paid" },
  { key: "D2", label: "CP38 deductions", section: "paid", more: true },
  { key: "D3", label: "Zakat deducted from your salary", section: "paid" },
  { key: "E1", label: "EPF, your share", section: "contributions" },
  { key: "E2", label: "SOCSO and EIS, your share", section: "contributions" },
];

// "B1a" -> "B1(a)", as printed on the form.
export const eaCode = (key: string) => key.replace(/^([A-Z]\d)([a-z])$/, "$1($2)");

export type EaForm = Record<string, string>;
export type EaFigures = EaClaims & { income: number; pcb: number; cp38: number; filled: boolean };

const amount = (value: string | undefined) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function eaFigures(ea: EaForm): EaFigures {
  const income = EA_LINES.filter((l) => l.section === "income").reduce((s, l) => s + amount(ea[l.key]), 0);
  return {
    income,
    pcb: amount(ea.D1),
    cp38: amount(ea.D2),
    zakat: amount(ea.D3),
    epf: amount(ea.E1),
    socso: amount(ea.E2),
    filled: EA_LINES.some((l) => amount(ea[l.key]) > 0),
  };
}

export type IncomeSource = "estimate" | "ea";
export const eaKey = (year: number) => `finance:tax-ea:${year}`;
export const sourceKey = (year: number) => `finance:tax-source:${year}`;

export function readEa(year: number): EaForm {
  if (typeof window === "undefined") return {};
  try {
    const value: unknown = JSON.parse(localStorage.getItem(eaKey(year)) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(([k, v]) => typeof v === "string" && EA_LINES.some((l) => l.key === k)),
    ) as EaForm;
  } catch {
    return {};
  }
}

export function writeEa(year: number, ea: EaForm) {
  const kept = Object.fromEntries(Object.entries(ea).filter(([, v]) => v !== ""));
  if (Object.keys(kept).length) localStorage.setItem(eaKey(year), JSON.stringify(kept));
  else localStorage.removeItem(eaKey(year));
}

// The EA form once it has figures in it, unless the estimate was picked.
export function readSource(year: number): IncomeSource {
  if (typeof window === "undefined") return "estimate";
  const saved = localStorage.getItem(sourceKey(year));
  if (saved === "ea" || saved === "estimate") return saved;
  return eaFigures(readEa(year)).filled ? "ea" : "estimate";
}

// The EA figures that become claims, when the EA form is the income source.
export function readEaClaims(year: number): EaFigures | null {
  return readSource(year) === "ea" ? eaFigures(readEa(year)) : null;
}

// ---- Income from EPF contributions ----------------------------------------

// Employees under 60 pay 11% of their wages into EPF, so the employee share
// gives a fair guess at gross pay until the EA form arrives.
export const EPF_EMPLOYEE_RATE = 0.11;

export function incomeFromEpf(epf: { share: number; months: number }) {
  const soFar = epf.share / EPF_EMPLOYEE_RATE;
  const fullYear = epf.months >= 12 ? soFar : (soFar / epf.months) * 12;
  return { soFar, fullYear: Math.round(fullYear / 100) * 100, months: epf.months };
}

// ---- The tax, step by step ------------------------------------------------

export type TaxWorking = {
  income: number;
  donations: number;
  totalIncome: number;
  automatic: number;
  claimed: number;
  chargeable: number;
  // Tax on the first `lower`, then the rest at `rate`.
  lower: number;
  lowerTax: number;
  rate: number;
  restTax: number;
  tax: number;
  smallRebate: number;
  zakat: number;
  payable: number;
};

// RM 400 off the tax when chargeable income is RM 35,000 or less.
const SMALL_INCOME_REBATE = 400;
const SMALL_INCOME_LIMIT = 35_000;

export function workTax(income: number, totals: ReliefTotal[]): TaxWorking {
  const { reliefs, donations, zakat } = sumReliefs(totals);
  const automatic = totals.filter((t) => t.relief.automatic).reduce((s, t) => s + t.counted, 0);
  const totalIncome = Math.max(0, income - donations);
  const chargeable = Math.max(0, totalIncome - reliefs);
  const { lower, rate } = bandOf(chargeable);
  const lowerTax = taxOn(lower);
  const tax = taxOn(chargeable);
  const smallRebate = chargeable <= SMALL_INCOME_LIMIT ? Math.min(SMALL_INCOME_REBATE, tax) : 0;
  const zakatOff = Math.min(zakat, tax - smallRebate);
  return {
    income,
    donations,
    totalIncome,
    automatic,
    claimed: reliefs - automatic,
    chargeable,
    lower,
    lowerTax,
    rate,
    restTax: tax - lowerTax,
    tax,
    smallRebate,
    zakat: zakatOff,
    payable: tax - smallRebate - zakatOff,
  };
}

// How much more tax there'd be without each relief, on its own.
export function savingsByRelief(income: number, totals: ReliefTotal[]) {
  const { offIncome, zakat } = sumReliefs(totals);
  const automatic = totals.filter((t) => t.relief.automatic).reduce((s, t) => s + t.counted, 0);
  const base = estimateTax(income, offIncome, zakat, automatic).payable;
  return totals
    .filter((t) => !t.relief.automatic && t.counted > 0)
    .map((t) => {
      const without =
        t.relief.kind === "rebate"
          ? estimateTax(income, offIncome, zakat - t.counted, automatic)
          : estimateTax(income, offIncome - t.counted, zakat, automatic);
      return { total: t, saves: Math.max(0, without.payable - base) };
    })
    .sort((a, b) => b.saves - a.saves);
}

// ---- Dates ----------------------------------------------------------------

export type KeyDate = { date: Date; label: string; note: string };

export function keyDates(year: number): KeyDate[] {
  return [
    { date: new Date(year, 11, 31), label: `Last day to spend for YA ${year}`, note: `Anything paid after this counts for YA ${year + 1}.` },
    { date: new Date(year + 1, 2, 0), label: "EA form from your employer", note: "Employers must hand it out by the end of February." },
    { date: new Date(year + 1, 2, 1), label: "e-Filing opens on MyTax", note: "Usually from 1 March." },
    { date: new Date(year + 1, 3, 30), label: "Form BE due", note: "e-Filing is usually allowed until 15 May." },
    { date: new Date(year + 7, 11, 31), label: "Keep receipts until", note: "LHDN can ask for proof for seven years." },
  ];
}

// ---- MyTax figures --------------------------------------------------------

// Reliefs in the order the e-BE form lists them.
export const FILING_ORDER = [
  "SELF",
  "PARENTS",
  "DISABLED_EQUIPMENT",
  "DISABLED_SELF",
  "EDUCATION",
  "MEDICAL",
  "LIFESTYLE",
  "SPORTS",
  "TOURISM",
  "BREASTFEEDING",
  "CHILDCARE",
  "SSPN",
  "SPOUSE",
  "DISABLED_SPOUSE",
  "CHILD_UNDER_18",
  "CHILD_STUDYING",
  "CHILD_DISABLED",
  "CHILD_DISABLED_STUDYING",
  "LIFE_EPF",
  "PRS",
  "EDU_MED_INSURANCE",
  "SOCSO",
  "EV_GREEN",
  "HOME_LOAN",
];

export const filingRank = (key: string) => {
  const i = FILING_ORDER.indexOf(key);
  return i === -1 ? FILING_ORDER.length : i;
};

// What goes in a MyTax box: whole ringgit as is, sen to two places, no commas.
export const plainAmount = (n: number) => (Number.isInteger(Math.round(n * 100) / 100) ? String(Math.round(n)) : n.toFixed(2));

// ---- Records --------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");
const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Quoted when needed; a leading = + - @ is defused so a spreadsheet doesn't
// run it as a formula.
const cell = (value: string) => {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

// Every claim for the year, one row each, for the records.
export function claimsCsv(claims: TaxClaim[], reliefs: Relief[]) {
  const head = ["Date", "Relief", "Part", "Description", "Amount (RM)", "Receipt kept", "Account", "Bank record"];
  const rows = [...claims]
    .sort((a, b) => filingRank(a.relief) - filingRank(b.relief) || a.date.localeCompare(b.date))
    .map((c) => {
      const relief = findRelief(reliefs, c.relief);
      const tx = c.transaction;
      return [
        day(c.date),
        relief?.label ?? c.relief,
        partLabel(relief, c.part) ?? "",
        c.description,
        c.amount.toFixed(2),
        c.receipt ? "Yes" : "No",
        tx?.account.name ?? "",
        tx ? [tx.description, tx.merchant].filter(Boolean).join(" ") : "",
      ];
    });
  // The byte-order mark makes Excel read it as UTF-8.
  return "﻿" + [head, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}
