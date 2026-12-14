"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import AppNav from "@/app/components/AppNav";
import VisitForm from "@/app/components/VisitForm";
import { useVehicleData } from "@/app/components/useVehicleData";

export default function EditServiceRecordPage() {
  const { id } = useParams<{ id: string }>();
  const { vehicles, records, loading, error } = useVehicleData();
  const record = records.find((r) => r.id === id);

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-8 text-white lg:px-8">
      <div className="mx-auto max-w-2xl">
        <AppNav />

        <Link
          href={record ? `/vehicles/${record.vehicleId}` : "/vehicles"}
          className="mt-6 inline-block py-2 text-sm text-slate-400 transition hover:text-white"
        >
          ← Back to records
        </Link>
        <h1 className="mb-8 mt-1 text-2xl font-semibold">Edit Visit</h1>

        {loading && <p className="text-slate-400">Loading...</p>}
        {error && <p className="text-rose-400">{error}</p>}
        {!loading && !error && !record && <p className="text-slate-400">That visit couldn&apos;t be found.</p>}

        {!loading && !error && record && <VisitForm vehicles={vehicles} records={records} existing={record} />}
      </div>
    </main>
  );
}
