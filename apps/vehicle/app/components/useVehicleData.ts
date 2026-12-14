"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getMe, getServiceRecords, getVehicles, type ServiceRecord, type Vehicle } from "@/lib/api";

// Loads the signed-in user's vehicles and every service record, sending them
// to /login if the session has gone. `reload` refetches after a change.
export function useVehicleData() {
  const router = useRouter();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    async function load() {
      try {
        await getMe();
        const [vehiclesRes, recordsRes] = await Promise.all([getVehicles(), getServiceRecords()]);
        setVehicles(vehiclesRes.vehicles);
        setRecords(recordsRes.serviceRecords);
        setError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load your vehicles");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router, reloadKey]);

  return { vehicles, records, loading, error, reload: () => setReloadKey((k) => k + 1) };
}
