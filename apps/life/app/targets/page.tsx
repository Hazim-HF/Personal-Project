"use client";

import Link from "next/link";
import { useState } from "react";
import type { Target } from "@/lib/api";
import { useLife } from "@/app/components/useLife";
import { Card, Chip, Empty, Loading, PageShell, PrimaryButton, ProgressBar } from "@/app/components/ui";
import TargetSheet from "@/app/targets/TargetSheet";
import {
  TARGET_STATUSES,
  checkSet,
  formatDay,
  keptRate,
  optionOf,
  percent,
  streak,
  targetDays,
  timeProgress,
  todayKey,
  totalWeeks,
  weekDays,
  weekNumber,
  weekStartOf,
} from "@/lib/life";

export default function TargetsPage() {
  const life = useLife();
  const { data } = life;
  const [adding, setAdding] = useState(false);

  const action = <PrimaryButton onClick={() => setAdding(true)}>New target</PrimaryButton>;

  if (!data) {
    return (
      <PageShell title="Targets" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const today = todayKey();
  const checks = checkSet(data.checkins);
  const order = (t: Target) => TARGET_STATUSES.findIndex((s) => s.value === t.status);
  const targets = [...data.targets].sort((a, b) => order(a) - order(b) || b.startDate.localeCompare(a.startDate));

  return (
    <PageShell
      title="Targets"
      subtitle="A target with a time box and a system to follow. Don't wait for motivation: build a system."
      action={action}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      {targets.length === 0 ? (
        <Empty>No targets yet. Add one with the habits you&apos;ll keep every day.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {targets.map((t) => {
            const status = optionOf(TARGET_STATUSES, t.status);
            const progress = timeProgress(t, today);
            const started = t.startDate <= today;
            const weeks = totalWeeks(t);
            const thisWeek = keptRate(t, checks, weekDays(weekStartOf(today)), today);
            const overall = keptRate(t, checks, targetDays(t, today), today);
            return (
              <Link key={t.id} href={`/targets/${t.id}`} className="group">
                <Card className="h-full transition group-hover:border-amber-300/30 group-hover:bg-white/10">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-semibold">{t.title}</h2>
                    <Chip tone={status.tone}>{status.label}</Chip>
                  </div>
                  <p className="mt-1 text-sm text-slate-400">
                    {formatDay(t.startDate)} – {t.endDate ? formatDay(t.endDate) : "no end date"}
                    {t.status === "ACTIVE" && started && weeks && ` · Week ${Math.min(weekNumber(t, today), weeks)} of ${weeks}`}
                    {t.status === "ACTIVE" && !started && " · Not started"}
                  </p>
                  {t.why && <p className="mt-3 line-clamp-2 text-sm text-slate-300">{t.why}</p>}
                  {progress !== null && (
                    <div className="mt-4">
                      <ProgressBar value={progress} label="Time gone" />
                      <p className="mt-1.5 text-xs text-slate-400">{percent(progress)} of the time gone</p>
                    </div>
                  )}
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-slate-400">Habits</dt>
                      <dd className="font-medium">{t.habits.length}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">This week</dt>
                      <dd className="font-medium">{t.status === "ACTIVE" ? percent(thisWeek) : "–"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">{t.status === "ACTIVE" ? "Streak" : "Kept overall"}</dt>
                      <dd className="font-medium">
                        {t.status === "ACTIVE" ? `${streak(t, checks, today)} days` : percent(overall)}
                      </dd>
                    </div>
                  </dl>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {adding && <TargetSheet life={life} target={null} onClose={() => setAdding(false)} />}
    </PageShell>
  );
}
