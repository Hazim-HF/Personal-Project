"use client";

import { useState } from "react";
import { formatRM } from "@/app/dashboard/charts";

export type DonutSegment = { label: string; value: number; color: string };

// A ring of shares with the total in the middle. Pointing at a segment (or
// its legend row, through `active`) puts that segment's name and amount in
// the middle instead. The legend beside it carries every name and amount,
// so nothing depends on colour alone.
export default function Donut({
  segments,
  centerLabel,
  size = 176,
  active = null,
  onActive,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  size?: number;
  active?: string | null;
  onActive?: (label: string | null) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const shown = hover ?? active;
  const total = segments.reduce((s, x) => s + x.value, 0);
  const stroke = Math.round(size * 0.13);
  const r = size / 2 - stroke / 2 - 2;
  const c = size / 2;
  // 2px gap between segments, measured along the ring.
  const gap = segments.length > 1 ? 2 / r : 0;

  const visible = segments.filter((s) => s.value > 0);
  // Where each segment starts, going clockwise from 12 o'clock.
  const starts = visible.map((_, i) => -Math.PI / 2 + (visible.slice(0, i).reduce((t, s) => t + s.value, 0) / total) * Math.PI * 2);
  const arcs = visible
    .map((s, i) => {
      const sweep = (s.value / total) * Math.PI * 2;
      const start = starts[i] + gap / 2;
      const end = starts[i] + Math.max(sweep - gap / 2, gap / 2 + 0.001);
      const large = end - start > Math.PI ? 1 : 0;
      const p = (a: number) => `${c + r * Math.cos(a)},${c + r * Math.sin(a)}`;
      // A full circle needs two arcs.
      const d =
        sweep >= Math.PI * 2 - 0.0001
          ? `M${p(-Math.PI / 2)} A${r},${r} 0 1 1 ${p(Math.PI / 2)} A${r},${r} 0 1 1 ${p(-Math.PI / 2)}`
          : `M${p(start)} A${r},${r} 0 ${large} 1 ${p(end)}`;
      return { ...s, d };
    });

  const focus = shown ? segments.find((s) => s.label === shown) : null;
  const set = (label: string | null) => {
    setHover(label);
    onActive?.(label);
  };

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${centerLabel} ${formatRM(total)}`}>
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--color-white)" strokeOpacity={0.06} strokeWidth={stroke} />
        {arcs.map((a) => (
          <path
            key={a.label}
            d={a.d}
            fill="none"
            stroke={a.color}
            strokeWidth={focus && focus.label === a.label ? stroke + 4 : stroke}
            opacity={focus && focus.label !== a.label ? 0.35 : 1}
            className="cursor-pointer transition-[opacity,stroke-width]"
            onPointerEnter={() => set(a.label)}
            onPointerLeave={() => set(null)}
          >
            <title>{`${a.label}: ${formatRM(a.value)} (${((a.value / total) * 100).toFixed(1)}%)`}</title>
          </path>
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="max-w-full truncate text-xs text-slate-400">{focus ? focus.label : centerLabel}</span>
        <span className="text-lg font-semibold tabular-nums text-white">{formatRM(focus ? focus.value : total)}</span>
        {focus && total > 0 && (
          <span className="text-xs tabular-nums text-slate-400">{((focus.value / total) * 100).toFixed(0)}%</span>
        )}
      </div>
    </div>
  );
}
