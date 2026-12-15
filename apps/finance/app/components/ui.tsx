"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getMe, type Category, type Feeling, type User } from "@/lib/api";
import AppNav from "@/app/components/AppNav";

// Pieces shared by the pages that add and edit things.

export const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60 disabled:opacity-50";
export const primaryClass =
  "rounded-full bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50";
export const ghostClass =
  "rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10 hover:text-white disabled:opacity-50";
export const smallClass =
  "rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/10 hover:text-white disabled:opacity-50";

export const messageOf = (err: unknown, fallback = "Something went wrong. Try again.") =>
  err instanceof ApiError ? err.message : fallback;

// Loads a page's data once, sending you to sign in when the session is over.
// `load` must be defined outside the component so it doesn't change.
export function usePageData<T>(load: (user: User) => Promise<T>) {
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    async function run() {
      try {
        const { user } = await getMe();
        const result = await load(user);
        if (current) setData(result);
      } catch (err) {
        if (!current) return;
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(messageOf(err, "Couldn't load this page. Check the API is running and try again."));
      }
    }
    run();
    return () => {
      current = false;
    };
  }, [load, router]);

  return { data, setData, error };
}

export function Page({
  title,
  subtitle,
  actions,
  children,
  loading,
  error,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  loading?: boolean;
  error?: string | null;
}) {
  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <AppNav />
        <div className="mb-6 mt-8 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{title}</h1>
            {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-400">{subtitle}</p>}
          </div>
          {!loading && !error && actions}
        </div>
        {error ? <p className="text-rose-400">{error}</p> : loading ? <p className="text-slate-400">Loading...</p> : children}
      </div>
    </main>
  );
}

export function Field({ label, hint, className = "", children }: { label: string; hint?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="text-sm text-rose-400">
      {children}
    </p>
  ) : null;
}

// A dialog that closes on Esc, the backdrop or its button, and hands focus back.
export function Modal({ title, subtitle, onClose, children, wide = false }: { title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[92vh] w-full flex-col rounded-t-[2rem] border border-white/10 bg-slate-900 shadow-2xl outline-none sm:rounded-[2rem] ${wide ? "max-w-3xl" : "max-w-xl"}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-lg font-semibold text-white">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-sm text-slate-300 hover:bg-white/10 hover:text-white">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}

// Deletes on a second press, so one stray tap can't.
export function ConfirmButton({
  label,
  confirm = "Yes, delete",
  onConfirm,
  disabled,
  className = smallClass,
}: {
  label: string;
  confirm?: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
      className={`${className} ${armed ? "!border-rose-400/60 !bg-rose-400/10 !text-rose-300" : ""}`}
    >
      {armed ? confirm : label}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center text-sm text-slate-400">{children}</div>;
}

export function Bar({ pct, full = false, label }: { pct: number; full?: boolean; label?: string }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-white/10" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className={`block h-full rounded-full ${full ? "bg-emerald-400" : "bg-cyan-400"}`} style={{ width: `${Math.min(Math.max(pct, 0), 100)}%` }} />
    </span>
  );
}

// ---------------------------------------------------------------------------
// How a purchase felt

export const FEELINGS: { id: Feeling; face: string; label: string; tone: string }[] = [
  { id: "GOOD", face: "🙂", label: "Worth it", tone: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300" },
  { id: "OKAY", face: "😐", label: "So-so", tone: "border-white/30 bg-white/10 text-slate-200" },
  { id: "REGRET", face: "🙁", label: "Regret it", tone: "border-rose-400/50 bg-rose-400/10 text-rose-300" },
];

export function FeelingPicker({ value, onChange, disabled }: { value: Feeling | null; onChange: (f: Feeling | null) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label="How it felt" className="flex flex-wrap gap-2">
      {FEELINGS.map((f) => (
        <button
          key={f.id}
          type="button"
          disabled={disabled}
          aria-pressed={value === f.id}
          onClick={() => onChange(value === f.id ? null : f.id)}
          className={`rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-50 ${value === f.id ? f.tone : "border-white/10 text-slate-300 hover:bg-white/10"}`}
        >
          <span aria-hidden>{f.face}</span> {f.label}
        </button>
      ))}
    </div>
  );
}

export function CategoryOptions({ categories }: { categories: Category[] }) {
  return categories.map((c) => (
    <option key={c.id} value={c.id}>
      {c.icon ? `${c.icon} ` : ""}
      {c.name}
    </option>
  ));
}
