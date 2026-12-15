"use client";

import { useEffect, useState, type ReactNode } from "react";
import { formatMYR as formatRM } from "@/app/dashboard/charts";

// Small pieces shared by the tax page's tabs.

export function Card({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">{title}</h2>
        {right}
      </div>
      {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Figure({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs text-slate-400">{label}</p>
      <p
        className={`mt-0.5 truncate font-semibold tabular-nums ${
          tone === "good" ? "text-emerald-400" : tone === "warn" ? "text-amber-300" : "text-white"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export function Line({ label, value, strong, muted }: { label: ReactNode; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-semibold text-white" : muted ? "text-slate-400" : "text-slate-300"}`}>
      <dt className="min-w-0">{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}

// Refund or balance once the tax already paid is known.
export function Outcome({ payable, paid }: { payable: number; paid: number }) {
  const diff = paid - payable;
  if (Math.abs(diff) < 1) {
    return <p className="mt-3 rounded-2xl bg-white/5 px-3 py-2 text-sm text-emerald-300">✓ What you&apos;ve paid about covers it</p>;
  }
  return diff > 0 ? (
    <p className="mt-3 rounded-2xl bg-emerald-400/10 px-3 py-2 text-sm text-emerald-300">
      ↓ Likely refund of about <span className="font-semibold tabular-nums">{formatRM(diff)}</span>
    </p>
  ) : (
    <p className="mt-3 rounded-2xl bg-amber-300/10 px-3 py-2 text-sm text-amber-200">
      ! Likely to pay about <span className="font-semibold tabular-nums">{formatRM(-diff)}</span> more
    </p>
  );
}

// A pill switch between a few options.
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-full border border-white/10 bg-white/5 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          aria-pressed={o.id === value}
          className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition sm:px-4 ${
            o.id === value ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Copies a figure, then says so for a moment.
export function CopyButton({ text, label = "Copy", what }: { text: string; label?: string; what: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1500);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`${label} ${what}`}
      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs transition ${
        state === "done"
          ? "border-emerald-400/40 text-emerald-300"
          : state === "failed"
            ? "border-amber-300/40 text-amber-200"
            : "border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
      }`}
    >
      {state === "done" ? "✓ Copied" : state === "failed" ? "! Can't copy" : label}
    </button>
  );
}
