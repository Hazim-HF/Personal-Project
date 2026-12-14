"use client";

import { useState, type FormEvent } from "react";
import type { FitnessTest } from "@/lib/api";
import type { Life } from "@/app/components/useLife";
import { Field, Sheet, SheetActions, inputClass, textareaClass } from "@/app/components/ui";
import { formatRunTime, parseRunTime } from "@/lib/fitness";
import { todayKey } from "@/lib/life";

const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const num = (v: string) => (v.trim() === "" ? null : Number(v));

// Target weight, height (for BMI) and birth date (for the fitness test's age group).
export function ProfileSheet({ life, onClose }: { life: Life; onClose: () => void }) {
  const profile = life.data?.health.profile;
  const [targetWeight, setTargetWeight] = useState(str(profile?.targetWeight));
  const [heightCm, setHeightCm] = useState(str(profile?.heightCm));
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await life.saveHealthProfile({
      targetWeight: num(targetWeight),
      heightCm: num(heightCm),
      birthDate: birthDate || null,
    });
    setSaving(false);
    if (saved) onClose();
  }

  return (
    <Sheet title="Health details" onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target weight (kg)">
            <input type="number" inputMode="decimal" min="20" max="300" step="0.1" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Height (cm)" hint="For BMI.">
            <input type="number" inputMode="decimal" min="50" max="250" step="0.1" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <Field label="Birth date" hint="Picks your age group in the fitness standards.">
          <input type="date" max={todayKey()} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={inputClass} />
        </Field>
        <SheetActions saving={saving} saveLabel="Save" />
      </form>
    </Sheet>
  );
}

// One fitness test: push-ups, sit-ups, 2.4 km run. Any can be left empty.
export function FitnessTestSheet({ life, test, onClose }: { life: Life; test: FitnessTest | null; onClose: () => void }) {
  const [day, setDay] = useState(test?.day ?? todayKey());
  const [pushUps, setPushUps] = useState(str(test?.pushUps));
  const [sitUps, setSitUps] = useState(str(test?.sitUps));
  const [run, setRun] = useState(test?.runSeconds ? formatRunTime(test.runSeconds) : "");
  const [notes, setNotes] = useState(test?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const runSeconds = run.trim() ? parseRunTime(run) : null;
  const runBad = run.trim() !== "" && runSeconds === null;
  const hasResult = pushUps.trim() !== "" || sitUps.trim() !== "" || runSeconds !== null;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (runBad) return;
    setSaving(true);
    const saved = await life.saveFitnessTest(test?.id ?? null, {
      day,
      pushUps: num(pushUps),
      sitUps: num(sitUps),
      runSeconds,
      notes,
    });
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (test && (await life.removeFitnessTest(test.id))) onClose();
  }

  return (
    <Sheet title={test ? "Edit fitness test" : "Log a fitness test"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Date">
          <input type="date" required max={todayKey()} value={day} onChange={(e) => setDay(e.target.value)} className={inputClass} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Push-ups">
            <input type="number" inputMode="numeric" min="0" max="500" step="1" value={pushUps} onChange={(e) => setPushUps(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Sit-ups">
            <input type="number" inputMode="numeric" min="0" max="500" step="1" value={sitUps} onChange={(e) => setSitUps(e.target.value)} className={inputClass} />
          </Field>
          <Field label="2.4 km run">
            <input
              inputMode="numeric"
              value={run}
              onChange={(e) => setRun(e.target.value)}
              placeholder="12:30"
              aria-invalid={runBad}
              className={`${inputClass} ${runBad ? "border-rose-300/60" : ""}`}
            />
          </Field>
        </div>
        {runBad && <p className="-mt-2 text-sm text-rose-300">Write the run time as minutes:seconds, e.g. 12:30.</p>}
        <Field label="Notes">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={textareaClass} />
        </Field>
        <SheetActions
          saving={saving}
          canSave={hasResult && !runBad && !!day}
          saveLabel={test ? "Save" : "Add test"}
          onDelete={test ? handleDelete : undefined}
        />
      </form>
    </Sheet>
  );
}
