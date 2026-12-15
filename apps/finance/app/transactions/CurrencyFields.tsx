"use client";

import { useState } from "react";
import { today } from "@/lib/commitments";
import { Field, inputClass, smallClass } from "@/app/components/ui";

// Paying in another currency: the amount on the receipt and the rate, turned
// into ringgit. Both are kept on the transaction, so a later rate changes nothing.

const CURRENCIES = ["SGD", "USD", "THB", "IDR", "JPY", "SAR", "EUR", "GBP", "AUD", "CNY", "HKD", "KRW", "TWD", "VND", "INR", "TRY", "PHP", "NZD", "CHF", "AED", "BND"];

export type Foreign = { currency: string; amount: string; rate: string };
export const toRinggit = (f: Foreign) => {
  const value = Number(f.amount) * Number(f.rate);
  return value > 0 ? value.toFixed(2) : "";
};

// The European Central Bank's rate on a day, from a free public service. Only
// the two currency codes and the date are sent.
async function fetchRate(currency: string, day: string) {
  const when = day && day < today() ? day : "latest";
  const res = await fetch(`https://api.frankfurter.dev/v1/${when}?base=${currency}&symbols=MYR`);
  if (!res.ok) return null;
  const body = (await res.json()) as { rates?: { MYR?: number } };
  return body.rates?.MYR ?? null;
}

export default function CurrencyFields({
  value,
  onChange,
  day,
}: {
  // null = paid in ringgit.
  value: Foreign | null;
  onChange: (next: Foreign | null) => void;
  day: string;
}) {
  const [status, setStatus] = useState<string | null>(null);

  if (!value) {
    return (
      <button type="button" onClick={() => onChange({ currency: "SGD", amount: "", rate: "" })} className={smallClass}>
        Paid in another currency
      </button>
    );
  }

  async function lookUp() {
    if (!value) return;
    setStatus("Getting the rate...");
    const rate = await fetchRate(value.currency, day).catch(() => null);
    if (rate) {
      onChange({ ...value, rate: String(rate) });
      setStatus("European Central Bank rate. Your card may charge a little more.");
    } else {
      setStatus(`No rate found for ${value.currency}. Type the one from your receipt or bank.`);
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Currency">
          <select
            value={value.currency}
            onChange={(e) => {
              onChange({ ...value, currency: e.target.value, rate: "" });
              setStatus(null);
            }}
            className={inputClass}
          >
            {(CURRENCIES.includes(value.currency) ? CURRENCIES : [value.currency, ...CURRENCIES]).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label={`Amount (${value.currency})`}>
          <input type="number" inputMode="decimal" min="0" step="any" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })} className={inputClass} />
        </Field>
        <Field label={`RM for 1 ${value.currency}`} className="col-span-2 sm:col-span-1">
          <input type="number" inputMode="decimal" min="0" step="any" value={value.rate} onChange={(e) => onChange({ ...value, rate: e.target.value })} className={inputClass} />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={lookUp} className={smallClass}>
          Get the rate
        </button>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setStatus(null);
          }}
          className={smallClass}
        >
          Back to RM only
        </button>
        {status && (
          <p className="text-xs text-slate-400" aria-live="polite">
            {status}
          </p>
        )}
      </div>
    </div>
  );
}
