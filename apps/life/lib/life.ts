import type { Checkin, Priority, Target, TargetStatus, WishStatus } from "@/lib/api";

// ---------------------------------------------------------------------------
// Tones and status options

export type Tone = "slate" | "sky" | "amber" | "emerald" | "rose" | "violet";
export type StatusOption<T extends string> = { value: T; label: string; tone: Tone };

export const TONE_CLASSES: Record<Tone, string> = {
  slate: "border-white/10 bg-white/5 text-slate-300",
  sky: "border-sky-300/30 bg-sky-300/10 text-sky-300",
  amber: "border-amber-300/30 bg-amber-300/10 text-amber-300",
  emerald: "border-emerald-300/30 bg-emerald-300/10 text-emerald-300",
  rose: "border-rose-300/30 bg-rose-300/10 text-rose-300",
  violet: "border-violet-300/30 bg-violet-300/10 text-violet-300",
};

export const TARGET_STATUSES: StatusOption<TargetStatus>[] = [
  { value: "ACTIVE", label: "Active", tone: "amber" },
  { value: "DONE", label: "Done", tone: "emerald" },
  { value: "DROPPED", label: "Dropped", tone: "slate" },
];

export const WISH_STATUSES: StatusOption<WishStatus>[] = [
  { value: "WANTED", label: "Wanted", tone: "sky" },
  { value: "SAVING", label: "Saving", tone: "amber" },
  { value: "BOUGHT", label: "Bought", tone: "emerald" },
  { value: "DROPPED", label: "Dropped", tone: "slate" },
];

export const PRIORITIES: StatusOption<Priority>[] = [
  { value: "HIGH", label: "High", tone: "rose" },
  { value: "MEDIUM", label: "Medium", tone: "amber" },
  { value: "LOW", label: "Low", tone: "slate" },
];

export const optionOf = <T extends string>(options: StatusOption<T>[], value: T) =>
  options.find((o) => o.value === value) ?? options[0];

// The bucket list's sections, in the order of the original list. Any other
// category typed in shows after these.
export const BUCKET_CATEGORIES = ["Ibadah", "Travel", "Learn", "Health & fitness", "Family & giving", "Experiences"];

// Offered when adding a doa; categories already used come first.
export const DOA_CATEGORIES = ["Harian", "Pagi & petang", "Selepas solat", "Ibu bapa & keluarga", "Rezeki", "Ilmu", "Perlindungan", "Al-Quran"];

// Known names first in their usual order, then the rest A to Z.
export function rankIn(known: string[]) {
  return (a: string, b: string) => {
    const ia = known.indexOf(a);
    const ib = known.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? known.length : ia) - (ib === -1 ? known.length : ib);
    return a.localeCompare(b);
  };
}

export function groupBy<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

// ---------------------------------------------------------------------------
// Calendar days, as "YYYY-MM-DD" in the browser's own time zone.

const pad = (n: number) => String(n).padStart(2, "0");

export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => dayKey(new Date());

export function parseDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number) {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

// Whole days from a to b (b later is positive).
export function daysBetween(a: string, b: string) {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}

// Weeks start on Monday.
export function weekStartOf(day: string) {
  const offset = (parseDay(day).getDay() + 6) % 7;
  return addDays(day, -offset);
}

export const weekDays = (weekStart: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

export function formatDay(day: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!day) return "";
  return parseDay(day).toLocaleDateString("en-MY", opts);
}

export const shortDay = (day: string) => formatDay(day, { day: "numeric", month: "short" });
export const weekdayLetter = (day: string) => formatDay(day, { weekday: "short" });

export function weekRange(weekStart: string) {
  const end = addDays(weekStart, 6);
  return `${shortDay(weekStart)} – ${formatDay(end)}`;
}

// ---------------------------------------------------------------------------
// Targets

// The Mondays of every week the target has run so far (all of them once it
// has ended), oldest first.
export function targetWeeks(target: Target, today = todayKey()) {
  const last = target.endDate && target.endDate < today ? target.endDate : today;
  const weeks: string[] = [];
  for (let w = weekStartOf(target.startDate); w <= weekStartOf(last); w = addDays(w, 7)) weeks.push(w);
  return weeks;
}

// Every day of the target so far (all of them once it has ended).
export function targetDays(target: Target, today = todayKey()) {
  const last = target.endDate && target.endDate < today ? target.endDate : today;
  const days: string[] = [];
  for (let d = target.startDate; d <= last; d = addDays(d, 1)) days.push(d);
  return days;
}

// Which week of the target a day falls in, counting from 1.
export const weekNumber = (target: Target, day: string) =>
  Math.floor(daysBetween(weekStartOf(target.startDate), weekStartOf(day)) / 7) + 1;

export const totalWeeks = (target: Target) =>
  target.endDate ? weekNumber(target, target.endDate) : null;

export const inRange = (target: Target, day: string) =>
  day >= target.startDate && (!target.endDate || day <= target.endDate);

// How far through its dates the target is, 0 to 1 (null with no end date).
export function timeProgress(target: Target, today = todayKey()) {
  if (!target.endDate) return null;
  const total = daysBetween(target.startDate, target.endDate) + 1;
  const done = Math.min(Math.max(daysBetween(target.startDate, today) + 1, 0), total);
  return done / total;
}

// "habitId|day" for quick lookups.
export const checkKey = (habitId: string, day: string) => `${habitId}|${day}`;
export const checkSet = (checkins: Checkin[]) => new Set(checkins.map((c) => checkKey(c.habitId, c.day)));

// Days in a run of days that fall inside the target's dates and aren't in the future.
export const countableDays = (target: Target, days: string[], today = todayKey()) =>
  days.filter((d) => inRange(target, d) && d <= today);

// Share of habit-days kept across the given days, 0 to 1 (null if none count yet).
export function keptRate(target: Target, checks: Set<string>, days: string[], today = todayKey()) {
  const counted = countableDays(target, days, today);
  const possible = counted.length * target.habits.length;
  if (possible === 0) return null;
  let kept = 0;
  for (const h of target.habits) for (const d of counted) if (checks.has(checkKey(h.id, d))) kept++;
  return kept / possible;
}

// Days in a row, back from today, on which every habit was kept. Today only
// counts once it's complete, so an unfinished today doesn't break the run.
export function streak(target: Target, checks: Set<string>, today = todayKey()) {
  if (target.habits.length === 0) return 0;
  const allKept = (d: string) => target.habits.every((h) => checks.has(checkKey(h.id, d)));
  let n = 0;
  let d = allKept(today) ? today : addDays(today, -1);
  while (d >= target.startDate && allKept(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

// ---------------------------------------------------------------------------
// Money

export function formatRM(amount: number | null, opts: { cents?: boolean } = {}) {
  if (amount === null) return "";
  const digits = opts.cents ? 2 : amount % 1 === 0 ? 0 : 2;
  return `RM ${amount.toLocaleString("en-MY", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export const sum = (values: (number | null)[]) => values.reduce<number>((total, v) => total + (v ?? 0), 0);

export const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
