// Fitness test standards: push-ups, sit-ups and a 2.4 km run, by age group.
// For each event, the result that earns the first point and the result that
// earns the event's maximum (push-ups 25, sit-ups 25, run 50: 100 in all).
// Points in between aren't in the table, so the site only says whether a
// result reaches 1 point, reaches the maximum, or how far it is from them.

export type AgeGroup = {
  label: string;
  minAge: number; // inclusive; 0 for "Under 22"
  maxAge: number; // inclusive
  pushUps: { min: number; max: number };
  sitUps: { min: number; max: number };
  run: { min: string; max: string }; // mm:ss; lower is better
};

const row = (
  label: string,
  minAge: number,
  maxAge: number,
  pushUps: [number, number],
  sitUps: [number, number],
  run: [string, string]
): AgeGroup => ({
  label,
  minAge,
  maxAge,
  pushUps: { min: pushUps[0], max: pushUps[1] },
  sitUps: { min: sitUps[0], max: sitUps[1] },
  run: { min: run[0], max: run[1] },
});

export const AGE_GROUPS: AgeGroup[] = [
  row("Under 22", 0, 21, [15, 60], [15, 60], ["16:00", "8:30"]),
  row("22 – 24", 22, 24, [14, 59], [14, 59], ["16:10", "8:40"]),
  row("25 – 27", 25, 27, [13, 58], [13, 58], ["16:20", "8:50"]),
  row("28 – 30", 28, 30, [12, 57], [12, 57], ["16:40", "9:10"]),
  row("31 – 33", 31, 33, [11, 56], [11, 56], ["16:50", "9:20"]),
  row("34 – 36", 34, 36, [10, 55], [10, 55], ["17:00", "9:30"]),
  row("37 – 39", 37, 39, [9, 54], [9, 54], ["17:10", "9:40"]),
  row("40 – 42", 40, 42, [8, 53], [8, 53], ["17:20", "9:50"]),
  row("43 – 45", 43, 45, [7, 51], [7, 51], ["17:30", "10:00"]),
  row("46 – 48", 46, 48, [6, 49], [6, 49], ["17:40", "10:10"]),
  row("49 – 51", 49, 51, [5, 47], [5, 48], ["17:50", "10:20"]),
  row("52 – 54", 52, 54, [4, 45], [4, 46], ["18:00", "10:30"]),
  row("55 – 57", 55, 57, [3, 42], [3, 44], ["18:10", "10:40"]),
  row("58 – 60", 58, 60, [2, 40], [2, 42], ["18:20", "10:50"]),
];

export const MAX_POINTS = { pushUps: 25, sitUps: 25, run: 50 };

// "8:30" -> 510 seconds; null if it isn't m:ss.
export function parseRunTime(value: string) {
  const m = /^\s*(\d{1,2}):([0-5]\d)\s*$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export const formatRunTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// Age in whole years on a given day ("YYYY-MM-DD" strings).
export function ageOn(birthDate: string, day: string) {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = day.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

// The table covers ages up to 60; older than that, the last row is used.
export function groupForAge(age: number) {
  return AGE_GROUPS.find((g) => age >= g.minAge && age <= g.maxAge) ?? AGE_GROUPS[AGE_GROUPS.length - 1];
}

export type Standing = { level: "none" | "points" | "max"; gap: number };

// How a result stands against one event's standard. `gap` is how much more
// is needed for the maximum (reps, or seconds faster); 0 once it's reached.
export function standing(event: "pushUps" | "sitUps" | "run", result: number, group: AgeGroup): Standing {
  if (event === "run") {
    const first = parseRunTime(group.run.min)!;
    const best = parseRunTime(group.run.max)!;
    if (result <= best) return { level: "max", gap: 0 };
    return { level: result <= first ? "points" : "none", gap: result - best };
  }
  const { min, max } = group[event];
  if (result >= max) return { level: "max", gap: 0 };
  return { level: result >= min ? "points" : "none", gap: max - result };
}
