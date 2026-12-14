"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Target } from "@/lib/api";
import { useLife, type Life } from "@/app/components/useLife";
import { Card, Chip, Loading, PageShell, ProgressBar, TickMark } from "@/app/components/ui";
import DoaCard from "@/app/doa/DoaCard";
import { formatKg, targetProgress, toGoLabel } from "@/lib/health";
import {
  BUCKET_CATEGORIES,
  PRIORITIES,
  checkKey,
  checkSet,
  daysBetween,
  formatDay,
  formatRM,
  groupBy,
  inRange,
  optionOf,
  rankIn,
  streak,
  sum,
  todayKey,
  totalWeeks,
  weekNumber,
} from "@/lib/life";

function CardHead({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="font-semibold">{title}</h2>
      <Link href={href} className="text-sm text-amber-300 hover:underline">
        {link}
      </Link>
    </div>
  );
}

export default function TodayPage() {
  const life = useLife();
  const { data } = life;

  if (!data) {
    return (
      <PageShell title="Assalamualaikum" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const today = todayKey();
  const checks = checkSet(data.checkins);
  const running = data.targets.filter((t) => t.status === "ACTIVE" && inRange(t, today));

  // A different doa each day, from the favourites if there are any.
  const doas = data.doas.filter((d) => d.kind === "DOA");
  const pool = doas.some((d) => d.favourite) ? doas.filter((d) => d.favourite) : doas;
  const doaOfTheDay = pool.length ? pool[((daysBetween("2026-01-01", today) % pool.length) + pool.length) % pool.length] : null;

  const hajat = data.doas.filter((d) => d.kind === "HAJAT");
  const asking = hajat.filter((h) => !h.answeredAt);
  const lastAnswered = hajat
    .filter((h) => h.answeredAt)
    .sort((a, b) => (b.answeredAt ?? "").localeCompare(a.answeredAt ?? ""))[0];

  const openWishes = data.wishes
    .filter((w) => w.status === "WANTED" || w.status === "SAVING")
    .sort((a, b) => PRIORITIES.findIndex((p) => p.value === a.priority) - PRIORITIES.findIndex((p) => p.value === b.priority) || a.sortOrder - b.sortOrder);

  const bucketGroups = groupBy(data.bucket, (b) => b.category);
  const bucketDone = data.bucket.filter((b) => b.doneAt).length;
  const pinned = data.notes.filter((n) => n.pinned);

  return (
    <PageShell
      title="Assalamualaikum"
      subtitle={formatDay(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          {running.length === 0 ? (
            <Card>
              <CardHead title="Today's system" href="/targets" link="Targets" />
              <p className="mt-4 text-sm text-slate-400">
                No target running today. Set one up with the habits you&apos;ll keep every day, and they&apos;ll show here to
                tick off.
              </p>
            </Card>
          ) : (
            running.map((t) => <TodayTarget key={t.id} life={life} target={t} checks={checks} today={today} />)
          )}

          {pinned.length > 0 && (
            <div className="space-y-3">
              {pinned.map((n) => (
                <Card key={n.id} className="border-amber-300/30">
                  {n.title && <h3 className="font-semibold">{n.title}</h3>}
                  {n.body && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-300">{n.body}</p>}
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          {doaOfTheDay ? (
            <div>
              <div className="mb-2 flex items-center justify-between gap-4 px-1">
                <h2 className="text-sm font-medium uppercase tracking-wide text-slate-400">Doa hari ini</h2>
                <Link href="/doa" className="text-sm text-amber-300 hover:underline">
                  All doa
                </Link>
              </div>
              <DoaCard doa={doaOfTheDay} compact />
            </div>
          ) : (
            <Card>
              <CardHead title="Doa hari ini" href="/doa" link="Add doa" />
              <p className="mt-4 text-sm text-slate-400">Add the doa you want to keep close. One shows here each day.</p>
            </Card>
          )}

          <WeightCard life={life} today={today} />

          <Card>
            <CardHead title="Hajat" href="/doa/hajat" link="Open" />
            {asking.length === 0 && !lastAnswered ? (
              <p className="mt-4 text-sm text-slate-400">Write down what you&apos;re making doa for.</p>
            ) : (
              <>
                <ul className="mt-4 space-y-2 text-sm">
                  {asking.slice(0, 5).map((h) => (
                    <li key={h.id} className="flex gap-2 text-slate-200">
                      <span className="text-amber-300">•</span>
                      {h.title}
                    </li>
                  ))}
                  {asking.length > 5 && <li className="text-slate-400">and {asking.length - 5} more</li>}
                </ul>
                {lastAnswered && (
                  <p className="mt-4 rounded-2xl border border-emerald-300/20 bg-emerald-300/5 px-3 py-2 text-sm text-emerald-300">
                    Alhamdulillah: {lastAnswered.title} ({formatDay(lastAnswered.answeredAt)})
                  </p>
                )}
              </>
            )}
          </Card>

          <Card>
            <CardHead title="Wishlist" href="/wishlist" link="Open" />
            {openWishes.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">Nothing on the wishlist.</p>
            ) : (
              <>
                <ul className="mt-4 divide-y divide-white/5 text-sm">
                  {openWishes.slice(0, 4).map((w) => {
                    const p = optionOf(PRIORITIES, w.priority);
                    return (
                      <li key={w.id} className="flex items-center justify-between gap-3 py-2">
                        <span className="min-w-0 truncate">{w.name}</span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="tabular-nums text-slate-300">{formatRM(w.price)}</span>
                          <Chip tone={p.tone}>{p.label}</Chip>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs text-slate-400">
                  {openWishes.length} items · {formatRM(sum(openWishes.map((w) => w.price)))} all together
                </p>
              </>
            )}
          </Card>

          <Card>
            <CardHead title="Bucket list" href="/bucket-list" link="Open" />
            <p className="mt-4 text-sm text-slate-300">
              {bucketDone} of {data.bucket.length} done
            </p>
            <ul className="mt-3 space-y-3 text-sm">
              {[...bucketGroups.entries()]
                .sort(([a], [b]) => rankIn(BUCKET_CATEGORIES)(a, b))
                .map(([category, items]) => {
                  const done = items.filter((b) => b.doneAt).length;
                  return (
                    <li key={category}>
                      <div className="mb-1 flex justify-between gap-3">
                        <span className="text-slate-300">{category}</span>
                        <span className="tabular-nums text-slate-400">
                          {done}/{items.length}
                        </span>
                      </div>
                      <ProgressBar value={done / items.length} label={`${category} done`} />
                    </li>
                  );
                })}
            </ul>
          </Card>
        </div>
      </div>
    </PageShell>
  );
}

function TodayTarget({ life, target, checks, today }: { life: Life; target: Target; checks: Set<string>; today: string }) {
  const kept = target.habits.filter((h) => checks.has(checkKey(h.id, today))).length;
  const total = totalWeeks(target);
  const days = streak(target, checks, today);
  const allDone = target.habits.length > 0 && kept === target.habits.length;

  let note: ReactNode = `${kept}/${target.habits.length} done today`;
  if (allDone) note = <span className="text-emerald-300">All done today. Alhamdulillah.</span>;

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href={`/targets/${target.id}`} className="font-semibold hover:text-amber-300">
            {target.title}
          </Link>
          <p className="mt-0.5 text-sm text-slate-400">
            Week {weekNumber(target, today)}
            {total ? ` of ${total}` : ""}
            {days > 0 ? ` · ${days}-day streak` : ""}
          </p>
        </div>
        <p className="shrink-0 text-sm text-slate-300">{note}</p>
      </div>
      {target.habits.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">
          This target has no habits yet.{" "}
          <Link href={`/targets/${target.id}`} className="text-amber-300 hover:underline">
            Add them
          </Link>
        </p>
      ) : (
        <ul className="mt-4 space-y-1">
          {target.habits.map((h) => {
            const done = checks.has(checkKey(h.id, today));
            return (
              <li key={h.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  onClick={() => life.toggleCheckin(h.id, today, !done)}
                  className="group flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-white/5"
                >
                  <TickMark size="lg" done={done} />
                  <span className={`text-[15px] ${done ? "text-slate-400 line-through decoration-amber-300/50" : "text-slate-100"}`}>
                    {h.name}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function WeightCard({ life, today }: { life: Life; today: string }) {
  const { weights, profile } = life.data!.health;
  const target = profile.targetWeight;
  const latest = weights[weights.length - 1] ?? null;
  const first = weights[0] ?? null;
  const progress = target !== null ? targetProgress(weights, target) : null;
  const weighedToday = latest?.day === today;

  return (
    <Card>
      <CardHead title="Weight" href="/health" link={weighedToday ? "Open" : "Log today"} />
      {!latest ? (
        <p className="mt-4 text-sm text-slate-400">
          {target !== null ? `Target ${formatKg(target)}. ` : ""}Log your first weigh-in to start tracking.
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-baseline justify-between gap-3">
            <p className="text-3xl font-semibold tabular-nums">{formatKg(latest.weight)}</p>
            {target !== null && <p className="text-sm text-slate-300">{toGoLabel(latest.weight, target)}</p>}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Weighed {latest.day === today ? "today" : formatDay(latest.day)}
            {target !== null ? ` · target ${formatKg(target)}` : ""}
          </p>
          {target !== null && progress !== null && first && first.weight !== target && (
            <div className="mt-3">
              <ProgressBar value={progress} label="Progress to target weight" />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
