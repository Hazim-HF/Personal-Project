"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, deleteServiceRecord, type ServiceRecord } from "@/lib/api";
import { formatDate, formatLongDate, formatMileage, formatMoney, paymentLabel } from "@/lib/format";
import CategoryChip from "@/app/components/CategoryChip";

// Bottom sheet (a centred dialog from sm up) with every item on one visit.
export default function VisitSheet({
  record,
  onClose,
  onDeleted,
}: {
  record: ServiceRecord;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      await deleteServiceRecord(record.id);
      onDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete record");
      setDeleting(false);
    }
  }

  const payment = paymentLabel(record.paymentMethod);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] border border-white/10 bg-slate-950 pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-[2rem]">
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-white/15 sm:hidden" />

        <div className="border-b border-white/10 px-6 pb-5 pt-4">
          <h2 className="text-xl font-semibold">{formatLongDate(record.date)}</h2>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-400">
            <span>⏱ {formatMileage(record.mileage)}</span>
            {record.workshop && <span>📍 {record.workshop}</span>}
            {payment && <span>💳 {payment}</span>}
          </div>
        </div>

        <div className="p-6">
          <div className="overflow-hidden rounded-2xl border border-white/10">
            <ul className="divide-y divide-white/10">
              {record.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                  <CategoryChip category={item.category} size="xs" />
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{item.name}</span>
                  <span className="shrink-0 font-mono text-sm text-slate-300">{formatMoney(Number(item.cost))}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between bg-white/5 px-4 py-3">
              <span className="text-xs uppercase tracking-wider text-slate-400">
                Total · {record.items.length} {record.items.length === 1 ? "item" : "items"}
              </span>
              <span className="font-mono font-semibold">{formatMoney(Number(record.cost))}</span>
            </div>
          </div>

          {record.notes && <p className="mt-4 whitespace-pre-wrap text-sm text-slate-300">{record.notes}</p>}

          {(record.nextDueDate || record.nextDueMileage !== null) && (
            <p className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
              Next service:{" "}
              {[
                record.nextDueDate && formatDate(record.nextDueDate),
                record.nextDueMileage !== null && `at ${formatMileage(record.nextDueMileage)}`,
              ]
                .filter(Boolean)
                .join(" or ")}
            </p>
          )}

          {error && <p className="mt-4 text-sm text-rose-400">{error}</p>}

          <Link
            href={`/services/${record.id}/edit`}
            className="mt-6 block rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 px-6 py-3 text-center font-semibold text-slate-950 transition hover:scale-[1.01]"
          >
            ✎ Edit record
          </Link>

          {confirming ? (
            <div className="mt-3 flex gap-3">
              <button
                onClick={() => setConfirming(false)}
                disabled={deleting}
                className="flex-1 rounded-2xl border border-white/10 px-4 py-3 text-sm text-slate-300 transition hover:bg-white/10"
              >
                Keep it
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 rounded-2xl bg-rose-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Delete for good"}
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              className="mt-3 w-full rounded-2xl px-4 py-3 text-sm text-slate-400 transition hover:text-rose-400"
            >
              🗑 Delete record
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
