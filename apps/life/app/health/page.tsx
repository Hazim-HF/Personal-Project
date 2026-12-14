"use client";

import { useState, type FormEvent } from "react";
import type { FitnessTest, Weight } from "@/lib/api";
import { useLife, type Life } from "@/app/components/useLife";
import { Card, Chip, Empty, GhostButton, Loading, PageShell, Pills, PrimaryButton, ProgressBar, Stat, inputClass } from "@/app/components/ui";
import WeightChart from "@/app/health/WeightChart";
import { FitnessTestSheet, ProfileSheet } from "@/app/health/HealthSheets";
import { AGE_GROUPS, MAX_POINTS, ageOn, formatRunTime, groupForAge, standing, type AgeGroup, type Standing } from "@/lib/fitness";
import { bmi, bmiLabel, formatKg, healthyRange, signedKg, targetProgress, toGoLabel, weightDaysAgo } from "@/lib/health";
import { addDays, formatDay, percent, todayKey, type Tone } from "@/lib/life";

type Range = "1M" | "3M" | "1Y" | "ALL";
const RANGE_DAYS: Record<Range, number | null> = { "1M": 30, "3M": 91, "1Y": 365, ALL: null };

export default function HealthPage() {
  const life = useLife();
  const { data } = life;
  const [profileOpen, setProfileOpen] = useState(false);
  const [testSheet, setTestSheet] = useState<{ test: FitnessTest | null } | null>(null);
  const [range, setRange] = useState<Range>("3M");

  if (!data) {
    return (
      <PageShell title="Health" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const today = todayKey();
  const { profile, weights, tests } = data.health;
  const target = profile.targetWeight;
  const latest = weights[weights.length - 1] ?? null;
  const first = weights[0] ?? null;
  const monthAgo = weightDaysAgo(weights, today, 30);
  const progress = target !== null ? targetProgress(weights, target) : null;
  const since = RANGE_DAYS[range] === null ? null : addDays(today, -RANGE_DAYS[range]!);
  const shown = since ? weights.filter((w) => w.day >= since) : weights;
  const age = profile.birthDate ? ageOn(profile.birthDate, today) : null;
  const group = age !== null ? groupForAge(age) : null;

  return (
    <PageShell
      title="Health"
      subtitle="Your weight against your target, and the fitness test."
      action={<GhostButton onClick={() => setProfileOpen(true)}>Health details</GhostButton>}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Now" value={latest ? formatKg(latest.weight) : "–"} sub={latest ? `Weighed ${formatDay(latest.day)}` : "No weigh-ins yet"} />
        <Stat
          label="Target"
          value={target !== null ? formatKg(target) : "–"}
          sub={target === null ? "Set it in Health details" : latest ? toGoLabel(latest.weight, target) : "Log a weigh-in to start"}
        />
        <Stat
          label="Change"
          value={latest && first && weights.length > 1 ? signedKg(latest.weight - first.weight) : "–"}
          sub={
            latest && monthAgo && monthAgo.id !== latest.id
              ? `${signedKg(latest.weight - monthAgo.weight)} in the last 30 days`
              : first
                ? `since ${formatDay(first.day)}`
                : "since the first weigh-in"
          }
        />
        <Stat
          label="BMI"
          value={latest && profile.heightCm ? bmi(latest.weight, profile.heightCm).toFixed(1) : "–"}
          sub={
            !profile.heightCm
              ? "Add your height in Health details"
              : `${latest ? `${bmiLabel(bmi(latest.weight, profile.heightCm))} · ` : ""}healthy ${healthyRange(profile.heightCm).low}–${healthyRange(profile.heightCm).high} kg at ${profile.heightCm} cm`
          }
        />
      </div>

      {target !== null && progress !== null && first && latest && first.weight !== target && (
        <div className="mt-4">
          <ProgressBar value={progress} label="Progress to target weight" />
          <p className="mt-1.5 text-xs text-slate-400">
            {percent(progress)} of the way from {formatKg(first.weight)} to {formatKg(target)}
          </p>
        </div>
      )}

      {/* minmax(0, …): the chart sizes to its column, never the other way round. */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Weight</h2>
            {weights.length > 1 && (
              <Pills
                label="Time range"
                value={range}
                onChange={setRange}
                options={[
                  { value: "1M", label: "1M" },
                  { value: "3M", label: "3M" },
                  { value: "1Y", label: "1Y" },
                  { value: "ALL", label: "All" },
                ]}
              />
            )}
          </div>
          <div className="mt-4">
            {weights.length === 0 ? (
              <Empty>Log your first weigh-in to start the chart.</Empty>
            ) : shown.length === 0 ? (
              <Empty>No weigh-ins in this range.</Empty>
            ) : (
              <WeightChart weights={shown} target={target} />
            )}
          </div>
        </Card>

        <WeighIns life={life} weights={weights} today={today} />
      </div>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Fitness test</h2>
            <p className="mt-1 text-sm text-slate-400">
              Push-ups, sit-ups and a 2.4 km run, against the standard for your age group.
            </p>
          </div>
          <PrimaryButton onClick={() => setTestSheet({ test: null })}>Log a test</PrimaryButton>
        </div>

        <p className="mt-4 text-sm text-slate-300">
          {group && age !== null ? (
            <>
              You&apos;re {age}: age group <span className="font-semibold text-white">{group.label}</span>.
            </>
          ) : (
            <>
              <button onClick={() => setProfileOpen(true)} className="text-amber-300 hover:underline">
                Add your birth date
              </button>{" "}
              to see your age group and how each result stands.
            </>
          )}
        </p>

        <Tests tests={tests} birthDate={profile.birthDate} onEdit={(test) => setTestSheet({ test })} />
        <Standards highlight={group} />
      </section>

      {profileOpen && <ProfileSheet life={life} onClose={() => setProfileOpen(false)} />}
      {testSheet && <FitnessTestSheet life={life} test={testSheet.test} onClose={() => setTestSheet(null)} />}
    </PageShell>
  );
}

// ---------------------------------------------------------------------------
// Logging a weigh-in, and the list of them (the chart's table view)

function WeighIns({ life, weights, today }: { life: Life; weights: Weight[]; today: string }) {
  const [day, setDay] = useState(today);
  const [kg, setKg] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const replacing = weights.some((w) => w.day === day);
  const newestFirst = [...weights].reverse();
  const listed = showAll ? newestFirst : newestFirst.slice(0, 8);

  async function save(e: FormEvent) {
    e.preventDefault();
    const value = Number(kg);
    if (!kg.trim() || !Number.isFinite(value)) return;
    setSaving(true);
    const saved = await life.saveWeight(day, value, notes);
    setSaving(false);
    if (saved) {
      setKg("");
      setNotes("");
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">Log weight</h2>
      <form onSubmit={save} className="mt-3 space-y-2">
        <div className="grid grid-cols-[1fr_7rem] gap-2">
          <input type="date" required max={today} value={day} onChange={(e) => setDay(e.target.value)} aria-label="Date" className={inputClass} />
          <input
            type="number"
            inputMode="decimal"
            required
            min="20"
            max="300"
            step="0.01"
            value={kg}
            onChange={(e) => setKg(e.target.value)}
            placeholder="kg"
            aria-label="Weight in kg"
            className={inputClass}
          />
        </div>
        <div className="flex gap-2">
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note (optional)" aria-label="Note" className={inputClass} />
          <PrimaryButton type="submit" disabled={saving || !kg.trim()}>
            {saving ? "Saving…" : replacing ? "Replace" : "Save"}
          </PrimaryButton>
        </div>
        {replacing && <p className="text-xs text-slate-400">That day already has a weigh-in; saving replaces it.</p>}
      </form>

      {weights.length > 0 && (
        <>
          <table className="mt-5 w-full text-sm">
            <caption className="sr-only">Weigh-ins, newest first</caption>
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400">
                <th className="py-2 text-left font-normal">Date</th>
                <th className="py-2 text-right font-normal">Weight</th>
                <th className="py-2 text-right font-normal">Change</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {listed.map((w) => {
                const i = weights.indexOf(w);
                const prev = i > 0 ? weights[i - 1] : null;
                return (
                  <tr key={w.id}>
                    <td className="py-2 pr-2">
                      <span className="text-slate-200">{formatDay(w.day)}</span>
                      {w.notes && <span className="block text-xs text-slate-400">{w.notes}</span>}
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatKg(w.weight)}</td>
                    <td className="py-2 text-right tabular-nums text-slate-400">{prev ? signedKg(w.weight - prev.weight) : ""}</td>
                    <td className="py-2 text-right">
                      {deleting === w.id ? (
                        <span className="flex justify-end gap-1 whitespace-nowrap text-xs">
                          <button onClick={() => life.removeWeight(w.id)} className="text-rose-300 hover:underline">
                            Delete
                          </button>
                          <button onClick={() => setDeleting(null)} className="text-slate-400 hover:text-white">
                            Keep
                          </button>
                        </span>
                      ) : (
                        <button
                          onClick={() => setDeleting(w.id)}
                          aria-label={`Delete the weigh-in on ${formatDay(w.day)}`}
                          className="rounded-full px-2 text-lg leading-none text-slate-400 hover:text-white"
                        >
                          ×
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {weights.length > 8 && (
            <button onClick={() => setShowAll((v) => !v)} className="mt-3 text-sm text-amber-300 hover:underline">
              {showAll ? "Show fewer" : `Show all ${weights.length}`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Fitness tests taken, each result against the standard for the age then

const LEVEL: Record<Standing["level"], { label: string; tone: Tone }> = {
  max: { label: "Max points", tone: "emerald" },
  points: { label: "Points", tone: "amber" },
  none: { label: "Below 1 pt", tone: "rose" },
};

function Result({ value, stand, unit }: { value: string; stand: Standing | null; unit: "reps" | "sec" }) {
  return (
    <div>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      {stand && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <Chip tone={LEVEL[stand.level].tone}>{LEVEL[stand.level].label}</Chip>
          {stand.gap > 0 && (
            <span className="text-xs text-slate-400">
              {unit === "reps" ? `${stand.gap} reps to max` : `${formatRunTime(stand.gap)} faster for max`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function Tests({ tests, birthDate, onEdit }: { tests: FitnessTest[]; birthDate: string | null; onEdit: (t: FitnessTest) => void }) {
  if (tests.length === 0) {
    return (
      <div className="mt-4">
        <Empty>No tests logged yet. Do a round of push-ups, sit-ups and a 2.4 km run, then log it here.</Empty>
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-3">
      {[...tests].reverse().map((t) => {
        const g = birthDate ? groupForAge(ageOn(birthDate, t.day)) : null;
        return (
          <Card key={t.id} className="p-4!">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{formatDay(t.day)}</p>
                {g && <p className="text-xs text-slate-400">Age group {g.label}</p>}
              </div>
              <button onClick={() => onEdit(t)} className="rounded-full px-3 py-1 text-sm text-slate-400 hover:bg-white/10 hover:text-white">
                Edit
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-400">Push-ups</p>
                {t.pushUps !== null ? (
                  <Result value={`${t.pushUps} reps`} stand={g ? standing("pushUps", t.pushUps, g) : null} unit="reps" />
                ) : (
                  <p className="text-slate-400">–</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-400">Sit-ups</p>
                {t.sitUps !== null ? (
                  <Result value={`${t.sitUps} reps`} stand={g ? standing("sitUps", t.sitUps, g) : null} unit="reps" />
                ) : (
                  <p className="text-slate-400">–</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-400">2.4 km run</p>
                {t.runSeconds !== null ? (
                  <Result value={formatRunTime(t.runSeconds)} stand={g ? standing("run", t.runSeconds, g) : null} unit="sec" />
                ) : (
                  <p className="text-slate-400">–</p>
                )}
              </div>
            </div>
            {t.notes && <p className="mt-3 whitespace-pre-line text-sm text-slate-400">{t.notes}</p>}
          </Card>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The standards table, with the user's age group marked

function Standards({ highlight }: { highlight: AgeGroup | null }) {
  const th = "px-3 py-2.5 text-left font-normal whitespace-nowrap";
  const td = "px-3 py-2.5 whitespace-nowrap tabular-nums";
  return (
    <Card className="mt-6">
      <h3 className="font-semibold">Standards</h3>
      <p className="mt-1 text-sm text-slate-400">
        What earns the first point, and what earns the event&apos;s maximum: push-ups {MAX_POINTS.pushUps}, sit-ups{" "}
        {MAX_POINTS.sitUps}, 2.4 km run {MAX_POINTS.run} (100 in all).
      </p>
      <div className="-mx-5 mt-4 overflow-x-auto px-5">
        <table className="w-full min-w-[46rem] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-slate-400">
              <th className={th}>Age group</th>
              <th className={th}>Push-ups (1 pt)</th>
              <th className={th}>Push-ups (max {MAX_POINTS.pushUps} pts)</th>
              <th className={th}>Sit-ups (1 pt)</th>
              <th className={th}>Sit-ups (max {MAX_POINTS.sitUps} pts)</th>
              <th className={th}>2.4 km run (1 pt)</th>
              <th className={th}>2.4 km run (max {MAX_POINTS.run} pts)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {AGE_GROUPS.map((g) => {
              const mine = highlight?.label === g.label;
              return (
                <tr key={g.label} aria-current={mine ? "true" : undefined} className={mine ? "bg-amber-300/10" : ""}>
                  <th scope="row" className={`${th} font-semibold text-white`}>
                    {g.label}
                    {mine && <span className="ml-2 text-xs font-normal text-amber-300">you</span>}
                  </th>
                  <td className={td}>{g.pushUps.min} reps</td>
                  <td className={td}>{g.pushUps.max} reps</td>
                  <td className={td}>{g.sitUps.min} reps</td>
                  <td className={td}>{g.sitUps.max} reps</td>
                  <td className={td}>{g.run.min}</td>
                  <td className={td}>{g.run.max}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
