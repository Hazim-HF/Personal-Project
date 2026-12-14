"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { Target } from "@/lib/api";
import { useLife, type Life } from "@/app/components/useLife";
import { Card, Chip, GhostButton, Loading, PageShell, ProgressBar, Stat, Tick, inputClass, textareaClass } from "@/app/components/ui";
import TargetSheet from "@/app/targets/TargetSheet";
import {
  TARGET_STATUSES,
  addDays,
  checkKey,
  checkSet,
  countableDays,
  daysBetween,
  formatDay,
  inRange,
  keptRate,
  optionOf,
  percent,
  shortDay,
  streak,
  targetDays,
  targetWeeks,
  timeProgress,
  todayKey,
  totalWeeks,
  weekDays,
  weekNumber,
  weekRange,
  weekStartOf,
  weekdayLetter,
} from "@/lib/life";

export default function TargetPage() {
  const { id } = useParams<{ id: string }>();
  const life = useLife();
  const { data } = life;
  const [editing, setEditing] = useState(false);
  const [week, setWeek] = useState<string | null>(null);

  const target = data?.targets.find((t) => t.id === id);

  if (!data || !target) {
    return (
      <PageShell title="Target" error={life.error}>
        {data ? (
          <p className="py-16 text-center text-sm text-slate-400">
            This target isn&apos;t here any more.{" "}
            <Link href="/targets" className="text-amber-300 hover:underline">
              Back to targets
            </Link>
          </p>
        ) : (
          <Loading />
        )}
      </PageShell>
    );
  }

  const today = todayKey();
  const checks = checkSet(data.checkins);
  const status = optionOf(TARGET_STATUSES, target.status);
  const weeks = targetWeeks(target, today);
  const firstWeek = weekStartOf(target.startDate);
  const lastWeek = weekStartOf(target.endDate ?? today);
  // The week on show: picked, else this week (kept inside the target's weeks).
  const shown = week ?? (today < firstWeek ? firstWeek : today > lastWeek ? lastWeek : weekStartOf(today));
  const total = totalWeeks(target);
  const progress = timeProgress(target, today);
  // Today counts as a day left.
  const daysLeft = target.endDate ? Math.max(daysBetween(today, target.endDate) + 1, 0) : null;

  return (
    <PageShell
      title={target.title}
      subtitle={
        <>
          <Link href="/targets" className="hover:text-white">
            Targets
          </Link>{" "}
          · {formatDay(target.startDate)} – {target.endDate ? formatDay(target.endDate) : "no end date"}
        </>
      }
      action={
        <div className="flex items-center gap-2">
          <Chip tone={status.tone}>{status.label}</Chip>
          <GhostButton onClick={() => setEditing(true)}>Edit</GhostButton>
        </div>
      }
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      {target.why && (
        <blockquote className="mb-6 whitespace-pre-line border-l-2 border-amber-300/60 pl-4 text-slate-300">{target.why}</blockquote>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Week"
          value={target.startDate > today ? "–" : total ? `${Math.min(weekNumber(target, today), total)}/${total}` : String(weekNumber(target, today))}
          sub={target.startDate > today ? `Starts ${formatDay(target.startDate)}` : daysLeft !== null ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : "No end date"}
        />
        <Stat label="This week" value={percent(keptRate(target, checks, weekDays(weekStartOf(today)), today))} sub="of habit-days kept" />
        <Stat label="Overall" value={percent(keptRate(target, checks, targetDays(target, today), today))} sub="since the start" />
        <Stat label="Streak" value={`${streak(target, checks, today)}`} sub="days in a row with every habit" />
      </div>

      {progress !== null && (
        <div className="mt-4">
          <ProgressBar value={progress} label="Time gone" />
          <p className="mt-1.5 text-xs text-slate-400">{percent(progress)} of the time gone</p>
        </div>
      )}

      <WeekGrid life={life} target={target} checks={checks} weekStart={shown} onWeek={setWeek} today={today} first={firstWeek} last={lastWeek} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Habits life={life} target={target} />
        <TargetNotes key={target.id} life={life} target={target} />
      </div>

      <WeeklyLog target={target} checks={checks} weeks={weeks} notes={data.weekNotes} today={today} onPick={setWeek} />

      {editing && <TargetSheet life={life} target={target} onClose={() => setEditing(false)} />}
    </PageShell>
  );
}

// ---------------------------------------------------------------------------
// One week: habits down, days across. Tap a circle to tick it.

function WeekGrid({
  life,
  target,
  checks,
  weekStart,
  onWeek,
  today,
  first,
  last,
}: {
  life: Life;
  target: Target;
  checks: Set<string>;
  weekStart: string;
  onWeek: (week: string) => void;
  today: string;
  first: string;
  last: string;
}) {
  const days = weekDays(weekStart);
  const counted = countableDays(target, days, today);
  const note = life.data?.weekNotes.find((w) => w.targetId === target.id && w.weekStart === weekStart)?.note ?? "";

  return (
    <Card className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Week {weekNumber(target, weekStart)}</h2>
          <p className="text-sm text-slate-400">{weekRange(weekStart)}</p>
        </div>
        <div className="flex items-center gap-2">
          <GhostButton onClick={() => onWeek(addDays(weekStart, -7))} disabled={weekStart <= first}>
            ← Prev
          </GhostButton>
          {weekStart !== weekStartOf(today) && today >= first && today <= addDays(last, 6) && (
            <GhostButton onClick={() => onWeek(weekStartOf(today))}>This week</GhostButton>
          )}
          <GhostButton onClick={() => onWeek(addDays(weekStart, 7))} disabled={weekStart >= last}>
            Next →
          </GhostButton>
        </div>
      </div>

      {target.habits.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">Add the habits of your system below, then tick them off here each day.</p>
      ) : (
        <div className="-mx-5 mt-4 overflow-x-auto px-5">
          <table className="w-full min-w-[34rem] border-separate border-spacing-y-1 text-sm">
            <thead>
              <tr className="text-xs text-slate-400">
                <th className="py-1 pr-3 text-left font-normal">Habit</th>
                {days.map((d) => (
                  <th key={d} className={`px-1 py-1 text-center font-normal ${d === today ? "text-amber-300" : ""}`}>
                    <span className="block">{weekdayLetter(d)}</span>
                    <span className="block">{shortDay(d).split(" ")[0]}</span>
                  </th>
                ))}
                <th className="py-1 pl-2 text-right font-normal">Kept</th>
              </tr>
            </thead>
            <tbody>
              {target.habits.map((h) => {
                const kept = counted.filter((d) => checks.has(checkKey(h.id, d))).length;
                return (
                  <tr key={h.id}>
                    <td className="max-w-[14rem] py-1 pr-3 text-slate-200">{h.name}</td>
                    {days.map((d) => {
                      const done = checks.has(checkKey(h.id, d));
                      const open = inRange(target, d) && d <= today;
                      return (
                        <td key={d} className={`px-1 py-1 text-center ${d === today ? "rounded-xl bg-amber-300/5" : ""}`}>
                          <span className="inline-flex">
                            <Tick
                              done={done}
                              disabled={!open}
                              label={`${h.name}, ${formatDay(d)}`}
                              onClick={() => life.toggleCheckin(h.id, d, !done)}
                            />
                          </span>
                        </td>
                      );
                    })}
                    <td className="py-1 pl-2 text-right tabular-nums text-slate-300">
                      {counted.length ? `${kept}/${counted.length}` : "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <WeekNote key={`${target.id}|${weekStart}`} life={life} targetId={target.id} weekStart={weekStart} saved={note} />
    </Card>
  );
}

function WeekNote({ life, targetId, weekStart, saved }: { life: Life; targetId: string; weekStart: string; saved: string }) {
  const [note, setNote] = useState(saved);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");

  async function save() {
    if (note === saved) return;
    setState("saving");
    const ok = await life.saveWeekNote(targetId, weekStart, note);
    setState(ok ? "saved" : "idle");
  }

  return (
    <label className="mt-4 block">
      <span className="mb-1 flex items-center justify-between text-sm text-slate-300">
        Nota minggu ni
        <span className="text-xs text-slate-400">{state === "saving" ? "Saving…" : state === "saved" ? "Saved" : ""}</span>
      </span>
      <textarea
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setState("idle");
        }}
        onBlur={save}
        rows={2}
        placeholder="How did this week go? What got in the way?"
        className={textareaClass}
      />
    </label>
  );
}

// ---------------------------------------------------------------------------
// The habits themselves: rename, reorder, add, remove.

function Habits({ life, target }: { life: Life; target: Target }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function add() {
    if (!name.trim()) return;
    if (await life.addHabit(target.id, name.trim())) setName("");
  }

  async function rename() {
    if (!editing) return;
    const habit = target.habits.find((h) => h.id === editing.id);
    if (editing.name.trim() && editing.name.trim() !== habit?.name) await life.renameHabit(target.id, editing.id, editing.name.trim());
    setEditing(null);
  }

  return (
    <Card>
      <h2 className="font-semibold">The system</h2>
      <p className="mt-1 text-sm text-slate-400">Deleting a habit also deletes its ticks.</p>
      <ol className="mt-4 space-y-2">
        {target.habits.map((h, i) => (
          <li key={h.id} className="flex items-center gap-2 rounded-2xl border border-white/5 bg-white/[0.03] px-3 py-2">
            <span className="w-5 shrink-0 text-right text-xs tabular-nums text-slate-400">{i + 1}.</span>
            {editing?.id === h.id ? (
              <input
                autoFocus
                value={editing.name}
                onChange={(e) => setEditing({ id: h.id, name: e.target.value })}
                onBlur={rename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") rename();
                  if (e.key === "Escape") setEditing(null);
                }}
                aria-label="Habit name"
                className={`${inputClass} py-1.5`}
              />
            ) : (
              <button onClick={() => setEditing({ id: h.id, name: h.name })} className="min-w-0 flex-1 truncate text-left text-sm hover:text-amber-300" title="Rename">
                {h.name}
              </button>
            )}
            {deleting === h.id ? (
              <span className="flex shrink-0 items-center gap-1 text-xs">
                <button onClick={() => life.removeHabit(target.id, h.id)} className="rounded-full px-2 py-1 text-rose-300 hover:bg-rose-300/10">
                  Delete
                </button>
                <button onClick={() => setDeleting(null)} className="rounded-full px-2 py-1 text-slate-400 hover:text-white">
                  Keep
                </button>
              </span>
            ) : (
              <span className="flex shrink-0 items-center text-slate-400">
                <IconButton label={`Move ${h.name} up`} disabled={i === 0} onClick={() => life.moveHabit(target.id, h.id, -1)}>
                  ↑
                </IconButton>
                <IconButton label={`Move ${h.name} down`} disabled={i === target.habits.length - 1} onClick={() => life.moveHabit(target.id, h.id, 1)}>
                  ↓
                </IconButton>
                <IconButton label={`Delete ${h.name}`} onClick={() => setDeleting(h.id)}>
                  ×
                </IconButton>
              </span>
            )}
          </li>
        ))}
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="mt-3 flex gap-2"
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a habit" aria-label="New habit" className={inputClass} />
        <GhostButton type="submit" disabled={!name.trim()}>
          Add
        </GhostButton>
      </form>
    </Card>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/10 hover:text-white disabled:opacity-25 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Free notes for the target: side projects, mid-point check, final review.

function TargetNotes({ life, target }: { life: Life; target: Target }) {
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(target.notes);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const saved = await life.saveTarget(target.id, { notes });
    setSaving(false);
    if (saved) setEditing(false);
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Notes</h2>
        {!editing && (
          <button onClick={() => setEditing(true)} className="text-sm text-amber-300 hover:underline">
            Edit
          </button>
        )}
      </div>
      {editing ? (
        <div className="mt-3 space-y-3">
          <textarea
            autoFocus
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={12}
            placeholder={"Side projek, mid-point check, final review…"}
            className={textareaClass}
          />
          <div className="flex gap-2">
            <GhostButton onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </GhostButton>
            <GhostButton
              onClick={() => {
                setNotes(target.notes);
                setEditing(false);
              }}
            >
              Cancel
            </GhostButton>
          </div>
        </div>
      ) : target.notes.trim() ? (
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">{target.notes}</p>
      ) : (
        <p className="mt-3 text-sm text-slate-400">Side projects, a mid-point check, the final review: anything about this target.</p>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Every week so far, newest first: days kept per habit and the week's note.

function WeeklyLog({
  target,
  checks,
  weeks,
  notes,
  today,
  onPick,
}: {
  target: Target;
  checks: Set<string>;
  weeks: string[];
  notes: { targetId: string; weekStart: string; note: string }[];
  today: string;
  onPick: (week: string) => void;
}) {
  if (weeks.length === 0 || target.habits.length === 0) return null;
  const noteOf = (w: string) => notes.find((n) => n.targetId === target.id && n.weekStart === w)?.note ?? "";

  return (
    <Card className="mt-6">
      <h2 className="font-semibold">Weekly log</h2>
      <p className="mt-1 text-sm text-slate-400">Days kept out of the week. Tap a week to open it above.</p>
      <div className="-mx-5 mt-4 overflow-x-auto px-5">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-slate-400">
              <th className="py-2 pr-3 text-left font-normal">Wk</th>
              <th className="py-2 pr-3 text-left font-normal">Dates</th>
              {target.habits.map((h) => (
                <th key={h.id} className="px-2 py-2 text-center font-normal" title={h.name}>
                  <span className="line-clamp-2 max-w-[6rem]">{h.name}</span>
                </th>
              ))}
              <th className="py-2 pl-3 text-left font-normal">Nota</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {[...weeks].reverse().map((w) => {
              const counted = countableDays(target, weekDays(w), today);
              return (
                <tr key={w} onClick={() => { onPick(w); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="cursor-pointer hover:bg-white/5">
                  <td className="py-2 pr-3 tabular-nums text-slate-400">{weekNumber(target, w)}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-slate-300">{weekRange(w)}</td>
                  {target.habits.map((h) => {
                    const kept = counted.filter((d) => checks.has(checkKey(h.id, d))).length;
                    const full = counted.length > 0 && kept === counted.length;
                    return (
                      <td key={h.id} className={`px-2 py-2 text-center tabular-nums ${full ? "text-emerald-300" : kept === 0 ? "text-slate-400" : "text-slate-200"}`}>
                        {kept}/{counted.length}
                      </td>
                    );
                  })}
                  <td className="max-w-[16rem] truncate py-2 pl-3 text-slate-400">{noteOf(w)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
