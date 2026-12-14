"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import * as api from "@/lib/api";
import type {
  BucketInput,
  DoaInput,
  FitnessTestInput,
  HealthProfile,
  LifeData,
  NoteInput,
  Target,
  TargetInput,
  WishInput,
} from "@/lib/api";
import { checkKey } from "@/lib/life";

// Loads everything once per page and keeps it in step with each change.
// A 401 anywhere sends the user to sign in.
export function useLife() {
  const router = useRouter();
  const [data, setData] = useState<LifeData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof api.ApiError && err.status === 401) {
        router.push("/login");
        return;
      }
      setError(err instanceof api.ApiError ? err.message : fallback);
    },
    [router]
  );

  const reload = useCallback(async () => {
    try {
      setData(await api.getLife());
    } catch (err) {
      fail(err, "Couldn't load your page");
    }
  }, [fail]);

  useEffect(() => {
    // Initial load; reload() only sets state once the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  const patch = useCallback((fn: (d: LifeData) => LifeData) => setData((d) => (d ? fn(d) : d)), []);

  // Runs a change and returns what it saved. On failure it shows the error,
  // reloads to undo any optimistic update, and returns null.
  const run = useCallback(
    async <T>(action: () => Promise<T>, fallback: string): Promise<T | null> => {
      setError(null);
      try {
        return await action();
      } catch (err) {
        fail(err, fallback);
        reload();
        return null;
      }
    },
    [fail, reload]
  );

  const putTarget = (target: Target) =>
    patch((d) => ({
      ...d,
      targets: d.targets.some((t) => t.id === target.id)
        ? d.targets.map((t) => (t.id === target.id ? target : t))
        : [...d.targets, target],
    }));

  // Swaps in a saved row, or adds it to the end.
  function upsert<T extends { id: string }>(rows: T[], row: T) {
    return rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? row : r)) : [...rows, row];
  }

  return {
    data,
    error,
    setError,

    // Targets and habits

    saveTarget: (id: string | null, input: TargetInput) =>
      run(async () => {
        const { target } = id ? await api.updateTarget(id, input) : await api.createTarget(input);
        putTarget(target);
        return target;
      }, "Couldn't save the target"),

    removeTarget: (id: string) =>
      run(async () => {
        await api.deleteTarget(id);
        patch((d) => {
          const habitIds = new Set(d.targets.find((t) => t.id === id)?.habits.map((h) => h.id));
          return {
            ...d,
            targets: d.targets.filter((t) => t.id !== id),
            checkins: d.checkins.filter((c) => !habitIds.has(c.habitId)),
            weekNotes: d.weekNotes.filter((w) => w.targetId !== id),
          };
        });
        return true;
      }, "Couldn't delete the target"),

    addHabit: (targetId: string, name: string) =>
      run(async () => {
        const { habit } = await api.createHabit(targetId, name);
        patch((d) => ({
          ...d,
          targets: d.targets.map((t) => (t.id === targetId ? { ...t, habits: [...t.habits, habit] } : t)),
        }));
        return habit;
      }, "Couldn't add the habit"),

    renameHabit: (targetId: string, habitId: string, name: string) =>
      run(async () => {
        const { habit } = await api.updateHabit(habitId, { name });
        patch((d) => ({
          ...d,
          targets: d.targets.map((t) =>
            t.id === targetId ? { ...t, habits: t.habits.map((h) => (h.id === habitId ? habit : h)) } : t
          ),
        }));
        return habit;
      }, "Couldn't rename the habit"),

    // Moves a habit one place up (-1) or down (1) by swapping sort orders.
    moveHabit: (targetId: string, habitId: string, step: -1 | 1) => {
      const target = data?.targets.find((t) => t.id === targetId);
      if (!target) return Promise.resolve(null);
      const i = target.habits.findIndex((h) => h.id === habitId);
      const j = i + step;
      if (i === -1 || j < 0 || j >= target.habits.length) return Promise.resolve(null);
      // Renumber as 1..n, so habits that share a sort order still swap.
      const reordered = [...target.habits];
      [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
      const habits = reordered.map((h, k) => ({ ...h, sortOrder: k + 1 }));
      const before = new Map(target.habits.map((h) => [h.id, h.sortOrder]));
      const changed = habits.filter((h) => before.get(h.id) !== h.sortOrder);
      patch((d) => ({ ...d, targets: d.targets.map((t) => (t.id === targetId ? { ...t, habits } : t)) }));
      return run(async () => {
        await Promise.all(changed.map((h) => api.updateHabit(h.id, { sortOrder: h.sortOrder })));
        return true;
      }, "Couldn't move the habit");
    },

    removeHabit: (targetId: string, habitId: string) =>
      run(async () => {
        await api.deleteHabit(habitId);
        patch((d) => ({
          ...d,
          targets: d.targets.map((t) =>
            t.id === targetId ? { ...t, habits: t.habits.filter((h) => h.id !== habitId) } : t
          ),
          checkins: d.checkins.filter((c) => c.habitId !== habitId),
        }));
        return true;
      }, "Couldn't delete the habit"),

    // Ticks show straight away, then save.
    toggleCheckin: (habitId: string, day: string, done: boolean) => {
      patch((d) => ({
        ...d,
        checkins: done
          ? d.checkins.some((c) => checkKey(c.habitId, c.day) === checkKey(habitId, day))
            ? d.checkins
            : [...d.checkins, { habitId, day }]
          : d.checkins.filter((c) => !(c.habitId === habitId && c.day === day)),
      }));
      return run(async () => {
        await api.setCheckin(habitId, day, done);
        return true;
      }, "Couldn't save that tick");
    },

    saveWeekNote: (targetId: string, weekStart: string, note: string) =>
      run(async () => {
        const saved = await api.setWeekNote(targetId, weekStart, note);
        patch((d) => ({
          ...d,
          weekNotes: [
            ...d.weekNotes.filter((w) => !(w.targetId === targetId && w.weekStart === weekStart)),
            ...(saved.note ? [saved] : []),
          ],
        }));
        return saved;
      }, "Couldn't save the note"),

    // Doa and hajat

    saveDoa: (id: string | null, input: DoaInput) =>
      run(async () => {
        const { doa } = id ? await api.updateDoa(id, input) : await api.createDoa(input);
        patch((d) => ({ ...d, doas: upsert(d.doas, doa) }));
        return doa;
      }, "Couldn't save the doa"),

    removeDoa: (id: string) =>
      run(async () => {
        await api.deleteDoa(id);
        patch((d) => ({ ...d, doas: d.doas.filter((x) => x.id !== id) }));
        return true;
      }, "Couldn't delete the doa"),

    // Wishlist

    saveWish: (id: string | null, input: WishInput) =>
      run(async () => {
        const { wish } = id ? await api.updateWish(id, input) : await api.createWish(input);
        patch((d) => ({ ...d, wishes: upsert(d.wishes, wish) }));
        return wish;
      }, "Couldn't save the wish"),

    removeWish: (id: string) =>
      run(async () => {
        await api.deleteWish(id);
        patch((d) => ({ ...d, wishes: d.wishes.filter((x) => x.id !== id) }));
        return true;
      }, "Couldn't delete the wish"),

    // Bucket list

    saveBucketItem: (id: string | null, input: BucketInput) =>
      run(async () => {
        const { item } = id ? await api.updateBucketItem(id, input) : await api.createBucketItem(input);
        patch((d) => ({ ...d, bucket: upsert(d.bucket, item) }));
        return item;
      }, "Couldn't save the item"),

    removeBucketItem: (id: string) =>
      run(async () => {
        await api.deleteBucketItem(id);
        patch((d) => ({ ...d, bucket: d.bucket.filter((x) => x.id !== id) }));
        return true;
      }, "Couldn't delete the item"),

    // Notes

    saveNote: (id: string | null, input: NoteInput) =>
      run(async () => {
        const { note } = id ? await api.updateNote(id, input) : await api.createNote(input);
        patch((d) => ({ ...d, notes: upsert(d.notes, note) }));
        return note;
      }, "Couldn't save the note"),

    removeNote: (id: string) =>
      run(async () => {
        await api.deleteNote(id);
        patch((d) => ({ ...d, notes: d.notes.filter((x) => x.id !== id) }));
        return true;
      }, "Couldn't delete the note"),

    // Health

    saveHealthProfile: (input: Partial<HealthProfile>) =>
      run(async () => {
        const { profile } = await api.setHealthProfile(input);
        patch((d) => ({ ...d, health: { ...d.health, profile } }));
        return profile;
      }, "Couldn't save your health details"),

    // One weigh-in per day: saving a day that has one replaces it.
    saveWeight: (day: string, weight: number, notes = "") =>
      run(async () => {
        const saved = await api.saveWeight({ day, weight, notes });
        patch((d) => ({
          ...d,
          health: {
            ...d.health,
            weights: [...d.health.weights.filter((w) => w.day !== saved.weight.day), saved.weight].sort((a, b) =>
              a.day.localeCompare(b.day)
            ),
          },
        }));
        return saved.weight;
      }, "Couldn't save the weigh-in"),

    removeWeight: (id: string) =>
      run(async () => {
        await api.deleteWeight(id);
        patch((d) => ({ ...d, health: { ...d.health, weights: d.health.weights.filter((w) => w.id !== id) } }));
        return true;
      }, "Couldn't delete the weigh-in"),

    saveFitnessTest: (id: string | null, input: FitnessTestInput) =>
      run(async () => {
        const { test } = id ? await api.updateFitnessTest(id, input) : await api.createFitnessTest(input);
        patch((d) => ({
          ...d,
          health: {
            ...d.health,
            tests: [...d.health.tests.filter((t) => t.id !== test.id), test].sort((a, b) => a.day.localeCompare(b.day)),
          },
        }));
        return test;
      }, "Couldn't save the fitness test"),

    removeFitnessTest: (id: string) =>
      run(async () => {
        await api.deleteFitnessTest(id);
        patch((d) => ({ ...d, health: { ...d.health, tests: d.health.tests.filter((t) => t.id !== id) } }));
        return true;
      }, "Couldn't delete the fitness test"),
  };
}

export type Life = ReturnType<typeof useLife>;
