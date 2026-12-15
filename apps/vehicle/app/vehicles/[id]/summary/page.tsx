"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import AppNav from "@/app/components/AppNav";
import CategoryChip from "@/app/components/CategoryChip";
import { useVehicleData } from "@/app/components/useVehicleData";
import type { ServiceCategory } from "@/lib/api";
import { SERVICE_CATEGORIES, categoryMeta, formatDate, formatMileage, formatMoney, formatMonthYear } from "@/lib/format";

type Part = {
  name: string;
  category: ServiceCategory;
  total: number;
  count: number;
  lastDate: string;
  lastMileage: number | null;
  dates: string[]; // oldest first
};

// Past this many visits a timeline labels only its first and last dot.
const TIMELINE_LABELS = 6;

export default function ServiceSummaryPage() {
  const { id } = useParams<{ id: string }>();
  const { vehicles, records, loading, error } = useVehicleData();
  const vehicle = vehicles.find((v) => v.id === id);

  const vehicleRecords = useMemo(() => records.filter((r) => r.vehicleId === id), [records, id]);

  // Spend per calendar year, for the snapshot and its average.
  const yearTotals = useMemo(() => {
    const totals = new Map<number, number>();
    for (const r of vehicleRecords) {
      const year = new Date(r.date).getFullYear();
      totals.set(year, (totals.get(year) ?? 0) + Number(r.cost));
    }
    return totals;
  }, [vehicleRecords]);

  const years = useMemo(() => [...yearTotals.keys()].sort((a, b) => b - a), [yearTotals]);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const year = pickedYear ?? years[0] ?? new Date().getFullYear();

  const annual = yearTotals.get(year) ?? 0;
  const average = years.length > 0 ? [...yearTotals.values()].reduce((a, b) => a + b, 0) / years.length : 0;
  const diff = annual - average;

  const priciest = useMemo(() => {
    let best: { name: string; cost: number } | null = null;
    for (const r of vehicleRecords) {
      if (new Date(r.date).getFullYear() !== year) continue;
      for (const item of r.items) {
        const cost = Number(item.cost);
        if (!best || cost > best.cost) best = { name: item.name, cost };
      }
    }
    return best;
  }, [vehicleRecords, year]);

  // Every part across all visits, grouped by name regardless of case.
  const parts = useMemo(() => {
    const map = new Map<string, Part>();
    // Oldest first, so the last write of name / category is the latest.
    for (const r of [...vehicleRecords].reverse()) {
      for (const item of r.items) {
        const key = item.name.trim().toLowerCase();
        const part = map.get(key) ?? {
          name: item.name,
          category: item.category,
          total: 0,
          count: 0,
          lastDate: r.date,
          lastMileage: r.mileage,
          dates: [],
        };
        part.name = item.name;
        part.category = item.category;
        part.total += Number(item.cost);
        part.count += 1;
        part.lastDate = r.date;
        part.lastMileage = r.mileage;
        if (part.dates[part.dates.length - 1] !== r.date) part.dates.push(r.date);
        map.set(key, part);
      }
    }
    return [...map.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.total - a.total);
  }, [vehicleRecords]);

  const categoriesUsed = useMemo(
    () => SERVICE_CATEGORIES.filter((c) => parts.some((p) => p.category === c.value)),
    [parts],
  );
  // null means "all": new categories stay visible until the user narrows things.
  const [selected, setSelected] = useState<Set<ServiceCategory> | null>(null);
  const isOn = (c: ServiceCategory) => selected === null || selected.has(c);

  function toggle(category: ServiceCategory) {
    const next = new Set(selected ?? categoriesUsed.map((c) => c.value));
    if (next.has(category)) next.delete(category);
    else next.add(category);
    setSelected(next.size === categoriesUsed.length ? null : next);
  }

  const visibleParts = parts.filter((p) => isOn(p.category));

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-8 text-white lg:px-8">
      <div className="mx-auto max-w-3xl">
        <AppNav />

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}
        {!loading && !error && !vehicle && (
          <p className="mt-8 text-slate-400">
            That vehicle isn&apos;t in your garage.{" "}
            <Link href="/vehicles" className="text-cyan-300 hover:text-cyan-200">
              Back to My Vehicles →
            </Link>
          </p>
        )}

        {!loading && !error && vehicle && (
          <>
            <div className="mt-6 flex items-center gap-3">
              <Link
                href={`/vehicles/${vehicle.id}`}
                aria-label={`Back to ${vehicle.plateNumber || vehicle.name} records`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                ←
              </Link>
              <div className="min-w-0">
                <h1 className="text-xl font-semibold sm:text-2xl">Service Summary</h1>
                <p className="truncate text-sm text-slate-400">
                  {vehicle.plateNumber ? `${vehicle.plateNumber} · ` : ""}All parts, grouped by category
                </p>
              </div>
            </div>

            {vehicleRecords.length === 0 ? (
              <p className="mt-8 rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center text-slate-400">
                Log a visit for this vehicle to see its summary.
              </p>
            ) : (
              <>
                <div className="mt-8 flex items-center justify-between gap-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Yearly snapshot</p>
                  <select
                    value={year}
                    onChange={(e) => setPickedYear(Number(e.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2 text-sm text-white outline-none focus:border-cyan-400/50"
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Side by side even on phones, like a pair of stat tiles. */}
                <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                  <div className="min-w-0 rounded-[1.75rem] border border-white/10 bg-white/5 p-4 sm:p-5">
                    <p className="text-[0.65rem] font-semibold uppercase tracking-widest text-slate-400 sm:text-xs">
                      ∿ Annual summary
                    </p>
                    <p className="mt-2 break-words text-2xl font-bold sm:text-3xl">{formatMoney(annual)}</p>
                    {years.length > 1 && Math.abs(diff) >= 0.01 && (
                      <p
                        className={`mt-1 text-xs font-semibold sm:text-sm ${diff < 0 ? "text-amber-400" : "text-rose-400"}`}
                        title={`Average ${formatMoney(average)} a year over ${years.length} years`}
                      >
                        {formatMoney(Math.abs(diff))} {diff < 0 ? "below" : "above"} average
                      </p>
                    )}
                    {years.length <= 1 && <p className="mt-1 text-xs text-slate-400">First year on record</p>}
                  </div>
                  {/* Fixed colours: this tile stays deep red in light mode too. */}
                  <div className="min-w-0 rounded-[1.75rem] bg-[#7f1d1d] p-4 text-[#fef2f2] shadow-xl shadow-rose-950/30 sm:p-5">
                    <p className="text-[0.65rem] font-semibold uppercase tracking-widest text-[#fca5a5] sm:text-xs">
                      ⓘ Most expensive
                    </p>
                    {priciest ? (
                      <>
                        <p className="mt-2 truncate text-lg font-semibold sm:text-xl">{priciest.name}</p>
                        <p className="mt-1 text-xl font-bold text-[#fca5a5] sm:text-2xl">{formatMoney(priciest.cost)}</p>
                      </>
                    ) : (
                      <p className="mt-2 text-sm text-[#fca5a5]">No items in {year}.</p>
                    )}
                  </div>
                </div>

                <div className="mt-8 flex items-center justify-between text-sm">
                  <button onClick={() => setSelected(null)} className="py-1 font-medium text-cyan-300 hover:text-cyan-200">
                    Select all
                  </button>
                  <button onClick={() => setSelected(new Set())} className="py-1 text-slate-400 hover:text-white">
                    Deselect all
                  </button>
                </div>
                <div className="-mx-6 mt-2 flex gap-2 overflow-x-auto px-6 pb-2 lg:mx-0 lg:flex-wrap lg:px-0">
                  {categoriesUsed.map((c) => (
                    <button
                      key={c.value}
                      onClick={() => toggle(c.value)}
                      aria-pressed={isOn(c.value)}
                      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                        isOn(c.value) ? `${c.chip} border-2` : "border-2 border-white/10 text-slate-400 opacity-50"
                      }`}
                    >
                      {c.icon} {c.label}
                    </button>
                  ))}
                </div>

                {visibleParts.length === 0 ? (
                  <p className="mt-6 text-center text-sm text-slate-400">Pick a category to see its parts.</p>
                ) : (
                  <ul className="mt-4 space-y-4">
                    {visibleParts.map((part) => {
                      const meta = categoryMeta(part.category);
                      const labelAll = part.dates.length <= TIMELINE_LABELS;
                      return (
                        <li key={part.name.toLowerCase()} className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
                          <div className="flex items-center gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/5 text-xl">
                              {meta.icon}
                            </span>
                            <p className="min-w-0 flex-1 truncate text-lg font-semibold">{part.name}</p>
                            <CategoryChip category={part.category} size="xs" />
                          </div>

                          <div className="mt-5 grid grid-cols-2 divide-x divide-white/10">
                            <div className="pr-4">
                              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Last serviced</p>
                              <p className="mt-1 font-semibold">{formatDate(part.lastDate)}</p>
                              <p className="text-sm text-slate-400">{formatMileage(part.lastMileage)}</p>
                            </div>
                            <div className="pl-4">
                              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Total spent</p>
                              <p className="mt-1 font-semibold">{formatMoney(part.total)}</p>
                              <p className="text-sm text-slate-400">{part.count}× serviced</p>
                            </div>
                          </div>

                          <div className="mt-5 border-t border-white/10 pt-4">
                            <div className="relative flex justify-between">
                              {part.dates.length > 1 && (
                                <span className="absolute left-1.5 right-1.5 top-1.5 h-px bg-white/15" />
                              )}
                              {part.dates.map((date, i) => (
                                <div
                                  key={date}
                                  className={`relative flex flex-col ${
                                    i === 0 ? "items-start" : i === part.dates.length - 1 ? "items-end" : "items-center"
                                  }`}
                                >
                                  <span className={`h-3 w-3 rounded-full ${meta.dot}`} title={formatDate(date)} />
                                  {(labelAll || i === 0 || i === part.dates.length - 1) && (
                                    <span className="mt-2 whitespace-nowrap text-xs text-slate-400">
                                      {formatMonthYear(date)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
