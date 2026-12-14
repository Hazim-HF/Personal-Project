"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AppNav from "@/app/components/AppNav";
import VisitForm from "@/app/components/VisitForm";
import { useVehicleData } from "@/app/components/useVehicleData";

// useSearchParams needs a Suspense boundary for the page to prerender.
export default function NewServiceRecordPage() {
  return (
    <Suspense>
      <NewVisit />
    </Suspense>
  );
}

function NewVisit() {
  const { vehicles, records, loading, error } = useVehicleData();
  // ?vehicleId= preselects the vehicle when coming from its records page.
  const initialVehicleId = useSearchParams().get("vehicleId") ?? undefined;

  const backHref = initialVehicleId ? `/vehicles/${initialVehicleId}` : "/vehicles";

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-8 text-white lg:px-8">
      <div className="mx-auto max-w-2xl">
        <AppNav />

        <Link href={backHref} className="mt-6 inline-block py-2 text-sm text-slate-400 transition hover:text-white">
          ← Back to records
        </Link>
        <h1 className="mb-8 mt-1 text-2xl font-semibold">Add Visit</h1>

        {loading && <p className="text-slate-400">Loading...</p>}
        {error && <p className="text-rose-400">{error}</p>}

        {!loading && !error && vehicles.length === 0 && (
          <p className="rounded-2xl border border-white/10 bg-white/5 p-6 text-slate-300">
            You need a vehicle before logging maintenance.{" "}
            <Link href="/vehicles/new" className="text-cyan-300 transition hover:text-cyan-200">
              Add a vehicle →
            </Link>
          </p>
        )}

        {!loading && !error && vehicles.length > 0 && (
          <VisitForm
            vehicles={vehicles}
            records={records}
            initialVehicleId={initialVehicleId}
          />
        )}
      </div>
    </main>
  );
}
