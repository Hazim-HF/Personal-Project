"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import AppNav from "@/app/components/AppNav";
import CategoryChip from "@/app/components/CategoryChip";
import VisitSheet from "@/app/components/VisitSheet";
import { useVehicleData } from "@/app/components/useVehicleData";
import { PAYMENT_METHODS, categoryMeta, formatDate, formatMileage, formatMoney } from "@/lib/format";

// How many item chips a visit card shows before "+N more".
const CHIP_LIMIT = 4;

export default function VehicleRecordsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { vehicles, records, loading, error, reload } = useVehicleData();
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const vehicle = vehicles.find((v) => v.id === id);

  const vehicleRecords = useMemo(() => records.filter((r) => r.vehicleId === id), [records, id]);
  const total = vehicleRecords.reduce((sum, r) => sum + Number(r.cost), 0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vehicleRecords;
    return vehicleRecords.filter((r) =>
      [
        r.workshop,
        r.notes,
        formatDate(r.date),
        ...r.items.map((i) => i.name),
        ...r.items.map((i) => categoryMeta(i.category).label),
      ].some((text) => text?.toLowerCase().includes(q)),
    );
  }, [vehicleRecords, query]);

  const openRecord = records.find((r) => r.id === openId) ?? null;

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-8 text-white lg:px-8">
      <div className="mx-auto max-w-3xl">
        <AppNav />

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}

        {!loading && !error && !vehicle && (
          <p className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-6 text-slate-300">
            That vehicle isn&apos;t in your garage.{" "}
            <Link href="/vehicles" className="text-cyan-300 hover:text-cyan-200">
              Back to My Vehicles →
            </Link>
          </p>
        )}

        {!loading && !error && vehicle && (
          <>
            <Link href="/vehicles" className="mt-6 inline-block py-2 text-sm text-slate-400 transition hover:text-white">
              ← My Vehicles
            </Link>

            <div className="mt-1 flex flex-wrap items-center gap-3">
              <label className="relative">
                <span className="sr-only">Vehicle</span>
                <select
                  value={vehicle.id}
                  onChange={(e) => router.push(`/vehicles/${e.target.value}`)}
                  className="appearance-none rounded-full border border-white/10 bg-white/5 py-2.5 pl-5 pr-10 font-mono text-lg font-bold tracking-wider text-white outline-none focus:border-cyan-400/50"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id} className="bg-slate-900 font-sans text-base">
                      {v.plateNumber || v.name}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">⇅</span>
              </label>

              <div className="mr-auto">
                <p className="text-sm font-semibold">{vehicle.name}</p>
                <p className="text-xs text-slate-400">{formatMoney(total)} total</p>
              </div>

              <Link
                href={`/vehicles/${vehicle.id}/summary`}
                className="rounded-full border border-white/10 px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/10"
              >
                ✦ Summary
              </Link>
              <Link
                href={`/services/new?vehicleId=${vehicle.id}`}
                className="rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:scale-[1.02]"
              >
                + Add Visit
              </Link>
            </div>

            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search visits, parts, workshops..."
              className="mt-6 w-full rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-sm text-white outline-none placeholder:text-slate-400 focus:border-cyan-400/50"
            />

            {vehicleRecords.length === 0 ? (
              <p className="mt-6 rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center text-slate-400">
                No visits logged for this vehicle yet.
              </p>
            ) : filtered.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-400">Nothing matches &ldquo;{query}&rdquo;.</p>
            ) : (
              <ul className="mt-6 space-y-4">
                {filtered.map((record) => {
                  const shown = record.items.slice(0, CHIP_LIMIT);
                  const more = record.items.length - shown.length;
                  const payment = PAYMENT_METHODS.find((m) => m.value === record.paymentMethod);
                  return (
                    <li key={record.id}>
                      <button
                        onClick={() => setOpenId(record.id)}
                        className="block w-full overflow-hidden rounded-[2rem] border border-white/10 bg-white/5 text-left transition hover:border-white/25"
                      >
                        <div className="p-5 sm:p-6">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-lg font-semibold">{formatDate(record.date)}</p>
                              <p className="mt-1 text-sm text-slate-400">⏱ {formatMileage(record.mileage)}</p>
                              {record.workshop && <p className="mt-1 text-sm text-slate-400">📍 {record.workshop}</p>}
                            </div>
                            {payment && (
                              <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
                                By {payment.short}
                              </span>
                            )}
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2">
                            {shown.map((item) => (
                              <CategoryChip key={item.id} category={item.category} label={item.name} />
                            ))}
                            {more > 0 && (
                              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-slate-400">
                                +{more} more
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-white/10 bg-white/5 px-5 py-4 sm:px-6">
                          <span className="text-sm text-slate-400">
                            🧾 {record.items.length} {record.items.length === 1 ? "item" : "items"}
                          </span>
                          <span className="font-mono text-xl font-bold">{formatMoney(Number(record.cost))}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      {openRecord && (
        <VisitSheet
          record={openRecord}
          onClose={() => setOpenId(null)}
          onDeleted={() => {
            setOpenId(null);
            reload();
          }}
        />
      )}
    </main>
  );
}
