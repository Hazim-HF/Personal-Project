"use client";

import { type ReactNode } from "react";
import { type Transaction } from "@/lib/api";
import { monthKey } from "@/lib/finance";
import { COLORS, formatRM } from "@/app/dashboard/charts";

// Pieces shared by the month view and its savings goals.

export const keyOf = (tx: Transaction) => monthKey(new Date(tx.date));

export function shiftMonth(key: string, delta: number) {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}

export function monthName(key: string, style: "long" | "short" = "long") {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-MY", { month: style, year: "numeric" });
}

// Progress against a target; past it the overflow shows in red when going over is bad.
export function Bar({ value, max, overIsBad = false, thick = false }: { value: number; max: number; overIsBad?: boolean; thick?: boolean }) {
  if (!(max > 0)) return null;
  const pct = Math.min((value / max) * 100, 100);
  const over = value > max;
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      aria-label={`${Math.round((value / max) * 100)}% of ${formatRM(max)}`}
      className={`mt-1 block overflow-hidden rounded-full bg-white/10 ${thick ? "h-2" : "h-1.5"}`}
    >
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.max(pct, value > 0 ? 2 : 0)}%`, background: over && overIsBad ? COLORS.negative : COLORS.series1 }}
      />
    </span>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-4 text-center text-sm text-slate-400">{children}</p>;
}
