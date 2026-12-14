"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Target, TargetStatus } from "@/lib/api";
import type { Life } from "@/app/components/useLife";
import { Field, Sheet, SheetActions, inputClass, textareaClass } from "@/app/components/ui";
import { TARGET_STATUSES, addDays, todayKey } from "@/lib/life";

// Add a target (with its habits, one per line) or edit one's details.
// Habits of an existing target are changed on its own page.
export default function TargetSheet({ life, target, onClose }: { life: Life; target: Target | null; onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(target?.title ?? "");
  const [why, setWhy] = useState(target?.why ?? "");
  const [startDate, setStartDate] = useState(target?.startDate ?? todayKey());
  const [endDate, setEndDate] = useState(target?.endDate ?? addDays(todayKey(), 7 * 26 - 1));
  const [status, setStatus] = useState<TargetStatus>(target?.status ?? "ACTIVE");
  const [habits, setHabits] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await life.saveTarget(target?.id ?? null, {
      title,
      why,
      startDate,
      endDate: endDate || null,
      status,
      ...(target ? {} : { habits: habits.split("\n").map((h) => h.trim()).filter(Boolean) }),
    });
    setSaving(false);
    if (!saved) return;
    onClose();
    if (!target) router.push(`/targets/${saved.id}`);
  }

  async function handleDelete() {
    if (target && (await life.removeTarget(target.id))) {
      onClose();
      router.push("/targets");
    }
  }

  return (
    <Sheet title={target ? "Edit target" : "New target"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Target">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Bagi diri kau 6 bulan je"
            className={inputClass}
          />
        </Field>
        <Field label="Why it matters">
          <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={2} className={textareaClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start">
            <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="End">
            <input type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
        {target ? (
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value as TargetStatus)} className={inputClass}>
              {TARGET_STATUSES.map((s) => (
                <option key={s.value} value={s.value} className="bg-slate-900">
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label="The system" hint="One habit per line. You tick each one off every day.">
            <textarea
              value={habits}
              onChange={(e) => setHabits(e.target.value)}
              rows={5}
              placeholder={"Tidur sebelum 10 pm\nBangun 4 am\nSolat Tahajud"}
              className={textareaClass}
            />
          </Field>
        )}
        <SheetActions
          saving={saving}
          canSave={!!title.trim() && !!startDate}
          saveLabel={target ? "Save" : "Add target"}
          onDelete={target ? handleDelete : undefined}
        />
      </form>
    </Sheet>
  );
}
