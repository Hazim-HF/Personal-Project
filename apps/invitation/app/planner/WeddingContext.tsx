"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getMe, getWedding, type User, type Wedding } from "@/lib/api";

type WeddingContextValue = {
  user: User | null;
  wedding: Wedding | null;
  loading: boolean;
  error: string | null;
  // Apply a local change after a successful API call, without refetching.
  update: (fn: (w: Wedding) => Wedding) => void;
  setWedding: (w: Wedding | null) => void;
  reload: () => Promise<void>;
};

const WeddingContext = createContext<WeddingContextValue | null>(null);

// Loads the signed-in user and their wedding once for every planner tab.
export function WeddingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [wedding, setWedding] = useState<Wedding | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [me, res] = await Promise.all([getMe(), getWedding()]);
      setUser(me.user);
      setWedding(res.wedding);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login?next=/planner");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    reload();
  }, [reload]);

  const update = useCallback((fn: (w: Wedding) => Wedding) => setWedding((w) => (w ? fn(w) : w)), []);

  return (
    <WeddingContext.Provider value={{ user, wedding, loading, error, update, setWedding, reload }}>
      {children}
    </WeddingContext.Provider>
  );
}

export function useWedding() {
  const ctx = useContext(WeddingContext);
  if (!ctx) throw new Error("useWedding must be used inside WeddingProvider");
  return ctx;
}

// For pages that only render once a wedding exists (the layout guarantees it).
export function useReadyWedding() {
  const ctx = useWedding();
  if (!ctx.wedding) throw new Error("Wedding not loaded");
  return { ...ctx, wedding: ctx.wedding };
}
