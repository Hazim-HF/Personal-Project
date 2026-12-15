"use client";

import { useState } from "react";
import { saveMonthStartDay } from "@/lib/api";
import { ordinal } from "@/lib/insights";
import { setMonthStartDay, usePreferences } from "@/lib/preferences";
import { messageOf } from "@/app/components/ui";

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

// The day budgets and monthly reports start on: the 1st, or your payday.
export default function MonthStart() {
  const { monthStartDay, loaded } = usePreferences();
  const [error, setError] = useState<string | null>(null);

  async function change(day: number) {
    const before = monthStartDay;
    setError(null);
    setMonthStartDay(day);
    try {
      await saveMonthStartDay(day);
    } catch (err) {
      setMonthStartDay(before);
      setError(messageOf(err, "Couldn't save the day."));
    }
  }

  return (
    <label className="inline-flex flex-wrap items-center gap-2 text-sm text-slate-400">
      Month starts on the
      <select
        value={monthStartDay}
        disabled={!loaded}
        onChange={(e) => change(Number(e.target.value))}
        title="Pick your payday to see each month from one salary to the next. Used for budgets and monthly reports."
        className="rounded-full border border-white/10 bg-slate-900 px-3 py-1.5 text-sm text-white outline-none focus:border-cyan-400/60 disabled:opacity-50"
      >
        {DAYS.map((d) => (
          <option key={d} value={d}>
            {ordinal(d)}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="text-rose-400">
          {error}
        </span>
      )}
    </label>
  );
}
