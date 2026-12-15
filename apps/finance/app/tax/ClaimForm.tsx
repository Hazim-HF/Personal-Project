"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ApiError, createTaxClaim, deleteTaxClaim, updateTaxClaim, type TaxClaim } from "@/lib/api";
import { GROUPS, findRelief, type Relief } from "@/lib/taxRelief";

export type ClaimDraft = {
  id?: string;
  relief: string;
  part: string | null;
  amount: string;
  // "YYYY-MM-DD"
  date: string;
  description: string;
  receipt: boolean;
  transactionId: string | null;
  // Where a suggestion came from, shown above the form.
  source?: string;
  hint?: string;
};

const inputClass =
  "mt-1 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400";

// Add or edit one claim. Dates are kept inside the year being looked at, since
// that's the year of assessment the claim belongs to.
export default function ClaimForm({
  draft: initial,
  reliefs,
  year,
  onSaved,
  onDeleted,
  onClose,
}: {
  draft: ClaimDraft;
  reliefs: Relief[];
  year: number;
  onSaved: (claim: TaxClaim) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const firstRef = useRef<HTMLSelectElement>(null);
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const relief = findRelief(reliefs, draft.relief);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    firstRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  function pickRelief(key: string) {
    const next = findRelief(reliefs, key);
    setDraft({ ...draft, relief: key, part: next?.parts?.[0]?.key ?? null });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = Number(draft.amount);
    if (!relief) return setError("Pick what you're claiming for");
    if (!Number.isFinite(amount) || amount <= 0) return setError("Enter an amount above zero");
    setSaving(true);
    setError(null);
    const input = {
      relief: draft.relief,
      part: relief.parts ? draft.part : null,
      amount,
      date: draft.date,
      description: draft.description.trim(),
      receipt: draft.receipt,
      transactionId: draft.transactionId,
    };
    try {
      const { claim } = draft.id ? await updateTaxClaim(draft.id, input) : await createTaxClaim(input);
      onSaved(claim);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the claim");
      setSaving(false);
    }
  }

  async function remove() {
    if (!draft.id) return;
    setSaving(true);
    try {
      await deleteTaxClaim(draft.id);
      onDeleted(draft.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't delete the claim");
      setSaving(false);
    }
  }

  const part = relief?.parts?.find((p) => p.key === draft.part);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={save}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-[2rem] border border-white/10 bg-slate-900 p-5 shadow-2xl sm:rounded-[2rem] sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-white">
              {draft.id ? "Edit claim" : "Add a claim"}
            </h2>
            <p className="mt-0.5 text-sm text-slate-400">Year of assessment {year}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full px-2 text-2xl leading-none text-slate-400 hover:text-white">
            ×
          </button>
        </div>

        {draft.source && (
          <p className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300">
            From <span className="text-white">{draft.source}</span>
          </p>
        )}
        {draft.hint && <p className="mt-2 text-xs text-amber-300">! {draft.hint}</p>}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-slate-400 sm:col-span-2">
            Relief
            <select ref={firstRef} value={draft.relief} onChange={(e) => pickRelief(e.target.value)} className={inputClass}>
              {GROUPS.map((g) => (
                <optgroup key={g.id} label={g.label}>
                  {reliefs
                    .filter((r) => r.group === g.id && !r.automatic)
                    .map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                        {r.cap !== null ? ` (up to RM ${r.cap.toLocaleString("en-MY")}${r.perPerson ? " each" : ""})` : ""}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>

          {relief?.parts && (
            <label className="block text-xs text-slate-400 sm:col-span-2">
              For
              <select value={draft.part ?? ""} onChange={(e) => setDraft({ ...draft, part: e.target.value })} className={inputClass}>
                {relief.parts.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                    {p.cap !== undefined ? ` (up to RM ${p.cap.toLocaleString("en-MY")})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {relief && (
            <p className="text-xs leading-relaxed text-slate-500 sm:col-span-2">
              {relief.who}. {relief.covers}
              {part?.cap !== undefined && ` This part counts up to RM ${part.cap.toLocaleString("en-MY")}.`}
            </p>
          )}

          <label className="block text-xs text-slate-400">
            Amount (RM)
            <input
              required
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              value={draft.amount}
              onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="block text-xs text-slate-400">
            Date paid
            <input
              required
              type="date"
              min={`${year}-01-01`}
              max={`${year}-12-31`}
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              className={`${inputClass} [color-scheme:dark]`}
            />
          </label>
          <label className="block text-xs text-slate-400 sm:col-span-2">
            What it was <span className="text-slate-500">(optional)</span>
            <input
              value={draft.description}
              maxLength={300}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="e.g. Annual health screening"
              className={inputClass}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-300 sm:col-span-2">
            <input
              type="checkbox"
              checked={draft.receipt}
              onChange={(e) => setDraft({ ...draft, receipt: e.target.checked })}
              className="h-4 w-4 accent-cyan-400"
            />
            I&apos;ve kept the receipt or e-invoice
          </label>
        </div>

        {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-cyan-400 px-5 py-2 text-sm font-medium text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
          >
            {saving ? "Saving..." : draft.id ? "Save changes" : "Add claim"}
          </button>
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm text-slate-300 hover:text-white">
            Cancel
          </button>
          {draft.id && (
            <button
              type="button"
              disabled={saving}
              onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
              className={`ml-auto rounded-full px-4 py-2 text-sm transition disabled:opacity-50 ${
                confirmDelete ? "bg-rose-500 font-medium text-white hover:bg-rose-400" : "text-rose-300 hover:text-rose-200"
              }`}
            >
              {confirmDelete ? "Yes, delete this claim" : "Delete claim"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
