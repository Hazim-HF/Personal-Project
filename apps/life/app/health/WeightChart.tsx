"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Weight } from "@/lib/api";
import { formatDay, parseDay, shortDay } from "@/lib/life";
import { formatKg, signedKg, toGoLabel } from "@/lib/health";

const HEIGHT = 240;
const M = { top: 16, right: 16, bottom: 28, left: 44 };

// Steps of 0.5, 1, 2 or 5 kg, whichever gives about four gridlines.
function ticksFor(lo: number, hi: number) {
  const step = [0.5, 1, 2, 5, 10].find((s) => (hi - lo) / s <= 5) ?? 10;
  const first = Math.floor(lo / step) * step;
  const last = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = first; v <= last + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);
  return ticks;
}

// Weight over time, one line, with the target as a dashed reference line.
// Hover or arrow keys move a crosshair from weigh-in to weigh-in.
export default function WeightChart({ weights, target }: { weights: Weight[]; target: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = weights.length;
  const values = weights.map((w) => w.weight);
  const ticks = ticksFor(Math.min(...values, target ?? Infinity) - 0.5, Math.max(...values, target ?? -Infinity) + 0.5);
  const yLo = ticks[0];
  const yHi = ticks[ticks.length - 1];
  const times = weights.map((w) => parseDay(w.day).getTime());
  const t0 = times[0];
  const t1 = times[n - 1];
  const plotW = width - M.left - M.right;
  const plotH = HEIGHT - M.top - M.bottom;
  const x = (t: number) => (t1 === t0 ? M.left + plotW / 2 : M.left + ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => M.top + (1 - (v - yLo) / (yHi - yLo)) * plotH;
  const points = weights.map((w, i) => ({ x: x(times[i]), y: y(w.weight) }));
  const path = points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  // Dots on every weigh-in while there's room; past that only the latest.
  const showDots = plotW / Math.max(n, 1) >= 10;
  // Dates along the bottom: first, last, and the middle when there's room.
  const xLabels = n === 1 ? [0] : width >= 480 && n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1];

  function nearest(clientX: number, rect: DOMRect) {
    const px = ((clientX - rect.left) / rect.width) * width;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(points[i].x - px) < Math.abs(points[best].x - px)) best = i;
    return best;
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const cur = active ?? n - 1;
    const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : cur + (e.key === "ArrowLeft" ? -1 : 1);
    setActive(Math.min(Math.max(next, 0), n - 1));
  }

  const a = active !== null ? weights[active] : null;
  const ap = active !== null ? points[active] : null;
  const prev = active !== null && active > 0 ? weights[active - 1] : null;

  return (
    <div ref={box} className="relative min-w-0 overflow-hidden">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        tabIndex={0}
        aria-label={`Weight from ${formatDay(weights[0].day)} to ${formatDay(weights[n - 1].day)}: ${formatKg(values[0])} to ${formatKg(values[n - 1])}${target !== null ? `, target ${formatKg(target)}` : ""}. Use the arrow keys to read each weigh-in.`}
        onPointerMove={(e: PointerEvent<SVGSVGElement>) => setActive(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((i) => i ?? n - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
        className="block touch-pan-y rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-amber-300/40"
      >
        {/* Gridlines and kg labels */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} className="stroke-white/10" strokeWidth={1} />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[11px] tabular-nums">
              {t}
            </text>
          </g>
        ))}

        {/* Dates */}
        {xLabels.map((i, k) => (
          <text
            key={i}
            x={points[i].x}
            y={HEIGHT - 8}
            textAnchor={n === 1 ? "middle" : k === 0 ? "start" : k === xLabels.length - 1 ? "end" : "middle"}
            className="fill-slate-400 text-[11px]"
          >
            {shortDay(weights[i].day)}
          </text>
        ))}

        {/* Target: dashed reference line, named at its end */}
        {target !== null && (
          <g>
            <line
              x1={M.left}
              x2={width - M.right}
              y1={y(target)}
              y2={y(target)}
              className="stroke-slate-400"
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
            <text x={width - M.right} y={y(target) - 6} textAnchor="end" className="fill-slate-300 text-[11px] font-medium">
              Target {formatKg(target)}
            </text>
          </g>
        )}

        {/* The weight line */}
        {n > 1 && (
          <path d={path} fill="none" stroke="var(--chart-line)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        )}
        {points.map((p, i) =>
          showDots || i === n - 1 ? (
            <circle key={i} cx={p.x} cy={p.y} r={4} fill="var(--chart-line)" className="stroke-slate-950" strokeWidth={2} />
          ) : null
        )}

        {/* Crosshair */}
        {ap && (
          <g pointerEvents="none">
            <line x1={ap.x} x2={ap.x} y1={M.top} y2={M.top + plotH} className="stroke-slate-400/60" strokeWidth={1} />
            <circle cx={ap.x} cy={ap.y} r={5} fill="var(--chart-line)" className="stroke-slate-950" strokeWidth={2} />
          </g>
        )}
      </svg>

      {a && ap && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 min-w-[8.5rem] rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs shadow-xl"
          style={{
            left: Math.min(Math.max(ap.x - 68, 0), width - 150),
            top: Math.max(ap.y - 78, 0),
          }}
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="inline-block h-0.5 w-3 rounded-full" style={{ background: "var(--chart-line)" }} />
            {formatKg(a.weight)}
          </p>
          <p className="mt-0.5 text-slate-400">{formatDay(a.day)}</p>
          {prev && <p className="text-slate-400">{signedKg(a.weight - prev.weight)} since last</p>}
          {target !== null && <p className="text-slate-400">{toGoLabel(a.weight, target)}</p>}
        </div>
      )}
    </div>
  );
}
