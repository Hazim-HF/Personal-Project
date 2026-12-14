"use client";

import type { ReactNode } from "react";
import type { Doa } from "@/lib/api";
import { Card, Chip } from "@/app/components/ui";

export function Star({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 ${on ? "text-amber-300" : "text-slate-400 hover:text-white"}`}
    >
      <svg viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className="h-5 w-5">
        <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
      </svg>
    </button>
  );
}

// One doa: Arabic, rumi, maksud and rujukan, each only if it's filled in.
export default function DoaCard({ doa, actions, compact }: { doa: Doa; actions?: ReactNode; compact?: boolean }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{doa.title}</h3>
          {doa.category && !compact && (
            <div className="mt-1.5">
              <Chip>{doa.category}</Chip>
            </div>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {doa.arabic && (
        <p dir="rtl" lang="ar" className="mt-4 whitespace-pre-line text-right font-arabic text-2xl leading-[2.2] text-white">
          {doa.arabic}
        </p>
      )}
      {doa.rumi && <p className="mt-3 whitespace-pre-line text-sm italic leading-relaxed text-slate-300">{doa.rumi}</p>}
      {doa.meaning && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-200">{doa.meaning}</p>}
      {doa.source && !compact && <p className="mt-3 text-xs text-slate-400">{doa.source}</p>}
    </Card>
  );
}
