"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ApiError,
  createServiceRecord,
  updateServiceRecord,
  type PaymentMethod,
  type ServiceCategory,
  type ServiceRecord,
  type Vehicle,
} from "@/lib/api";
import { PAYMENT_METHODS, SERVICE_CATEGORIES, formatMileage, formatMoney } from "@/lib/format";

const TODAY = new Date().toISOString().slice(0, 10);

const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50";

// Common lines on a Malaysian workshop bill, one tap to add.
const QUICK_ITEMS: { name: string; category: ServiceCategory }[] = [
  { name: "Engine Oil", category: "OIL_CHANGE" },
  { name: "Oil Filter", category: "FILTER" },
  { name: "Gasket Plug", category: "OIL_CHANGE" },
  { name: "Air Filter", category: "FILTER" },
  { name: "Cabin Filter", category: "FILTER" },
  { name: "Spark Plugs", category: "OTHER" },
  { name: "Brake Fluid", category: "BRAKES" },
  { name: "Brake Pads", category: "BRAKES" },
  { name: "Coolant", category: "OTHER" },
  { name: "Wheel Alignment", category: "TIRES" },
  { name: "Labour", category: "OTHER" },
];

type ItemRow = { key: number; category: ServiceCategory; name: string; cost: string };

let nextKey = 1;
const newRow = (category: ServiceCategory = "OIL_CHANGE", name = "", cost = ""): ItemRow => ({
  key: nextKey++,
  category,
  name,
  cost,
});

const toDateInput = (value: string | null) => (value ? value.slice(0, 10) : "");

export default function VisitForm({
  vehicles,
  records,
  initialVehicleId,
  existing,
}: {
  vehicles: Vehicle[];
  // Every record, so item names used before can be suggested.
  records: ServiceRecord[];
  initialVehicleId?: string;
  existing?: ServiceRecord;
}) {
  const router = useRouter();
  const startVehicle =
    vehicles.find((v) => v.id === (existing?.vehicleId ?? initialVehicleId)) ?? vehicles[0];

  const [vehicleId, setVehicleId] = useState(startVehicle?.id ?? "");
  const [date, setDate] = useState(existing ? toDateInput(existing.date) : TODAY);
  const [mileage, setMileage] = useState(
    existing ? String(existing.mileage ?? "") : startVehicle?.mileage ? String(startVehicle.mileage) : "",
  );
  const [workshop, setWorkshop] = useState(existing?.workshop ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">(existing?.paymentMethod ?? "");
  const [items, setItems] = useState<ItemRow[]>(() =>
    existing?.items.length
      ? existing.items.map((i) => newRow(i.category, i.name, Number(i.cost) ? String(Number(i.cost)) : ""))
      : [newRow()],
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [nextDueDate, setNextDueDate] = useState(toDateInput(existing?.nextDueDate ?? null));
  const [nextDueMileage, setNextDueMileage] = useState(
    existing?.nextDueMileage != null ? String(existing.nextDueMileage) : "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedVehicle = vehicles.find((v) => v.id === vehicleId);
  const total = items.reduce((sum, i) => sum + (Number(i.cost) || 0), 0);

  // Names and workshops used before, with the category each name last had
  // (records arrive newest first, so the first sighting is the latest).
  const { pastNames, pastWorkshops } = useMemo(() => {
    const names = new Map<string, ServiceCategory>();
    const shops = new Set<string>();
    for (const r of records) {
      if (r.workshop) shops.add(r.workshop);
      for (const i of r.items) if (!names.has(i.name)) names.set(i.name, i.category);
    }
    return { pastNames: names, pastWorkshops: [...shops] };
  }, [records]);

  function updateItem(key: number, patch: Partial<ItemRow>) {
    setItems((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function handleNameChange(row: ItemRow, name: string) {
    // Picking a name used before brings its category with it.
    const known = pastNames.get(name) ?? QUICK_ITEMS.find((q) => q.name === name)?.category;
    updateItem(row.key, known ? { name, category: known } : { name });
  }

  function addQuick(name: string, category: ServiceCategory) {
    setItems((rows) => {
      const blank = rows.find((r) => !r.name && !r.cost);
      if (blank) return rows.map((r) => (r === blank ? { ...r, name, category } : r));
      return [...rows, newRow(category, name)];
    });
  }

  function handleVehicleChange(id: string) {
    setVehicleId(id);
    if (!existing) {
      const vehicle = vehicles.find((v) => v.id === id);
      setMileage(vehicle?.mileage ? String(vehicle.mileage) : "");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const filled = items.filter((i) => i.name.trim() || i.cost);
    if (filled.length === 0) {
      setError("Add at least one item to the visit.");
      return;
    }
    if (filled.some((i) => !i.name.trim())) {
      setError("Every item needs a name.");
      return;
    }

    setSubmitting(true);
    const input = {
      vehicleId,
      date,
      mileage,
      items: filled.map((i) => ({ category: i.category, name: i.name.trim(), cost: i.cost })),
      workshop: workshop || undefined,
      notes: notes || undefined,
      paymentMethod: paymentMethod || undefined,
      nextDueDate: nextDueDate || undefined,
      nextDueMileage: nextDueMileage || undefined,
    };

    try {
      if (existing) await updateServiceRecord(existing.id, input);
      else await createServiceRecord(input);
      router.push(`/vehicles/${vehicleId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save the visit");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-[2rem] border border-white/10 bg-white/5 p-6">
      <div>
        <label className="mb-1 block text-sm text-slate-300">Vehicle</label>
        <select
          value={vehicleId}
          onChange={(e) => handleVehicleChange(e.target.value)}
          disabled={!!existing}
          className={`${inputClass} disabled:opacity-70`}
        >
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
              {v.plateNumber ? ` (${v.plateNumber})` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-slate-300">Date</label>
          <input
            type="date"
            required
            max={TODAY}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-300">
            Mileage (km) <span className="text-slate-400">(optional)</span>
          </label>
          <input
            type="number"
            min={0}
            step={1}
            placeholder="Leave blank if not known"
            value={mileage}
            onChange={(e) => setMileage(e.target.value)}
            className={inputClass}
          />
          {selectedVehicle && selectedVehicle.mileage > 0 && (
            <p className="mt-1 text-xs text-slate-400">Last recorded: {formatMileage(selectedVehicle.mileage)}</p>
          )}
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-300">Workshop</label>
          <input
            placeholder="e.g. Proton Atiara"
            list="past-workshops"
            value={workshop}
            onChange={(e) => setWorkshop(e.target.value)}
            className={inputClass}
          />
          <datalist id="past-workshops">
            {pastWorkshops.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-300">Paid by</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | "")}
            className={inputClass}
          >
            <option value="">Not recorded</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-white">Items on the bill</p>
          <p className="font-mono text-sm text-slate-300">{formatMoney(total)}</p>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_ITEMS.map((q) => (
            <button
              key={q.name}
              type="button"
              onClick={() => addQuick(q.name, q.category)}
              className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              + {q.name}
            </button>
          ))}
        </div>

        <datalist id="past-items">
          {[...new Set([...pastNames.keys(), ...QUICK_ITEMS.map((q) => q.name)])].map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        <ul className="mt-4 space-y-3">
          {items.map((row, index) => (
            <li
              key={row.key}
              className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl border border-white/10 p-2 sm:grid-cols-[8.5rem_1fr_7rem_auto] sm:border-0 sm:p-0"
            >
              <select
                aria-label={`Item ${index + 1} category`}
                value={row.category}
                onChange={(e) => updateItem(row.key, { category: e.target.value as ServiceCategory })}
                className={`${inputClass} col-span-2 sm:col-span-1`}
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.icon} {c.label}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Item ${index + 1} name`}
                placeholder="Part or job"
                list="past-items"
                value={row.name}
                onChange={(e) => handleNameChange(row, e.target.value)}
                className={`${inputClass} col-span-2 sm:col-span-1`}
              />
              <input
                aria-label={`Item ${index + 1} cost`}
                type="number"
                min={0}
                step="0.01"
                placeholder="RM 0.00"
                value={row.cost}
                onChange={(e) => updateItem(row.key, { cost: e.target.value })}
                className={inputClass}
              />
              <button
                type="button"
                aria-label={`Remove item ${index + 1}`}
                onClick={() => setItems((rows) => (rows.length > 1 ? rows.filter((r) => r.key !== row.key) : [newRow()]))}
                className="rounded-xl border border-white/10 px-3 text-slate-400 transition hover:bg-white/10 hover:text-rose-400"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => setItems((rows) => [...rows, newRow()])}
          className="mt-3 w-full rounded-xl border border-dashed border-white/15 py-2.5 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white"
        >
          + Add item
        </button>
      </div>

      <div>
        <label className="mb-1 block text-sm text-slate-300">Notes</label>
        <textarea
          rows={3}
          placeholder="Observations, warranty, etc."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
        <p className="text-sm font-medium text-white">Next service reminder</p>
        <p className="mb-3 text-xs text-slate-400">Optional — whichever comes first.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm text-slate-300">Due date</label>
            <input
              type="date"
              min={date}
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-slate-300">Due mileage (km)</label>
            <input
              type="number"
              min={0}
              step={1}
              placeholder={mileage ? String(Number(mileage) + 5000) : ""}
              value={nextDueMileage}
              onChange={(e) => setNextDueMileage(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-rose-400">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 px-6 py-3 font-semibold text-slate-950 shadow-xl shadow-cyan-500/20 transition hover:scale-[1.02] disabled:opacity-60"
      >
        {submitting ? "Saving..." : existing ? "Save Changes" : `Save Visit · ${formatMoney(total)}`}
      </button>
    </form>
  );
}
