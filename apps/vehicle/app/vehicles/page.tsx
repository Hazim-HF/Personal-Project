"use client";

import { useMemo } from "react";
import Link from "next/link";
import AppNav from "@/app/components/AppNav";
import { useVehicleData } from "@/app/components/useVehicleData";
import { formatDate, formatMileage, formatMoney, vehicleTypeIcon, vehicleTypeLabel } from "@/lib/format";
import type { VehicleType } from "@/lib/api";

// A different wash of colour per vehicle type, so a mixed garage reads at a glance.
const CARD_TINT: Record<VehicleType, string> = {
  CAR: "from-cyan-400/25 via-slate-900/80 to-violet-500/25",
  MOTORCYCLE: "from-fuchsia-400/25 via-slate-900/80 to-amber-400/20",
  TRUCK: "from-amber-400/25 via-slate-900/80 to-rose-400/20",
  VAN: "from-emerald-400/25 via-slate-900/80 to-cyan-400/20",
  OTHER: "from-violet-400/25 via-slate-900/80 to-slate-400/20",
};

export default function VehiclesPage() {
  const { vehicles, records, loading, error } = useVehicleData();

  const statsByVehicle = useMemo(() => {
    const map = new Map<string, { visits: number; spent: number; last: string | null }>();
    for (const r of records) {
      const stats = map.get(r.vehicleId) ?? { visits: 0, spent: 0, last: null };
      stats.visits += 1;
      stats.spent += Number(r.cost);
      if (!stats.last || r.date > stats.last) stats.last = r.date;
      map.set(r.vehicleId, stats);
    }
    return map;
  }, [records]);

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-8 text-white lg:px-8">
      <div className="mx-auto max-w-3xl">
        <AppNav />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">My Vehicles</h1>
            <p className="text-sm text-slate-400">Tap a vehicle to see its service records</p>
          </div>
          <Link
            href="/vehicles/new"
            className="rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:scale-[1.02]"
          >
            + Add
          </Link>
        </div>

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}

        {!loading && !error && vehicles.length === 0 && (
          <div className="mt-8 rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center">
            <p className="text-slate-400">No vehicles yet.</p>
            <Link
              href="/vehicles/new"
              className="mt-4 inline-block rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:scale-[1.02]"
            >
              Add your first vehicle
            </Link>
          </div>
        )}

        {!loading && !error && vehicles.length > 0 && (
          <ul className="mt-6 space-y-4">
            {vehicles.map((vehicle) => {
              const stats = statsByVehicle.get(vehicle.id);
              const visits = stats?.visits ?? vehicle._count?.serviceRecords ?? 0;
              const makeModel = [vehicle.make, vehicle.model].filter(Boolean).join(" ");
              return (
                <li key={vehicle.id}>
                  <Link
                    href={`/vehicles/${vehicle.id}`}
                    className={`group flex items-center gap-4 overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br p-5 transition hover:border-white/25 sm:gap-5 sm:p-6 ${CARD_TINT[vehicle.type]}`}
                  >
                    <div
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-3xl backdrop-blur sm:h-20 sm:w-20 sm:text-4xl"
                      aria-label={vehicleTypeLabel(vehicle.type)}
                    >
                      {vehicleTypeIcon(vehicle.type)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xl font-bold tracking-wider sm:text-2xl">
                        {vehicle.plateNumber || vehicleTypeLabel(vehicle.type)}
                      </p>
                      <p className="truncate font-semibold text-white">{vehicle.name}</p>
                      {(makeModel || vehicle.year) && (
                        <p className="truncate text-sm text-slate-300">
                          {[makeModel, vehicle.year].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-300">
                        <span>⏱ {formatMileage(vehicle.mileage)}</span>
                        <span>
                          🔧 {visits} {visits === 1 ? "visit" : "visits"}
                        </span>
                        {stats && stats.spent > 0 && <span>{formatMoney(stats.spent)}</span>}
                      </div>
                      {stats?.last && (
                        <p className="mt-1 text-xs text-slate-400">Last serviced {formatDate(stats.last)}</p>
                      )}
                    </div>

                    <span className="shrink-0 text-2xl text-slate-400 transition group-hover:translate-x-1 group-hover:text-white">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
