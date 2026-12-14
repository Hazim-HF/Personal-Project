"use client";

import { useEffect, type ReactNode } from "react";
import AppNav from "@/app/components/AppNav";
import { TONE_CLASSES, type StatusOption } from "@/lib/career";

export function PageShell({
  title,
  subtitle,
  action,
  error,
  onDismissError,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  error?: string | null;
  onDismissError?: () => void;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-6 text-white sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <AppNav />
        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
          </div>
          {action}
        </div>
        {error && (
          <div className="mt-6 flex items-start justify-between gap-4 rounded-2xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-300">
            <span>{error}</span>
            {onDismissError && (
              <button onClick={onDismissError} className="shrink-0 text-rose-300/80 hover:text-rose-300">
                Dismiss
              </button>
            )}
          </div>
        )}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export function Loading() {
  return <p className="py-16 text-center text-sm text-slate-400">Loading…</p>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-white/10 bg-white/5 p-5 ${className}`}>{children}</section>;
}

export function PrimaryButton({ children, onClick, type = "button", disabled }: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:scale-[1.02] disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, danger, type = "button", disabled }: {
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full border px-4 py-2 text-sm transition disabled:opacity-60 ${
        danger
          ? "border-rose-300/30 text-rose-300 hover:bg-rose-300/10"
          : "border-white/10 text-slate-200 hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

export function Chip({ children, tone = "slate" }: { children: ReactNode; tone?: keyof typeof TONE_CLASSES }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  );
}

// A native select styled as a coloured pill: quick to change on a phone.
export function StatusSelect<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: StatusOption<T>[];
  onChange: (value: T) => void;
  label: string;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={`cursor-pointer appearance-none rounded-full border px-3 py-1 pr-7 text-xs font-medium outline-none transition focus:ring-2 focus:ring-emerald-300/40 ${TONE_CLASSES[current.tone]}`}
      style={{
        backgroundImage:
          "linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%)",
        backgroundPosition: "calc(100% - 13px) 55%, calc(100% - 9px) 55%",
        backgroundSize: "4px 4px",
        backgroundRepeat: "no-repeat",
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-slate-900 text-white">
          {o.label}
        </option>
      ))}
    </select>
  );
}

export const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/50";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

// Bottom sheet on phones, a centred dialog from sm up.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] border border-white/10 bg-slate-950 pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-[2rem]">
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-white/15 sm:hidden" />
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 pb-4 pt-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-full px-2 text-2xl leading-none text-slate-400 hover:text-white" aria-label="Close">
            ×
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${inputClass} sm:max-w-xs`}
    />
  );
}
