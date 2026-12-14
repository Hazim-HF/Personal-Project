"use client";

import { useState } from "react";
import type { BucketItem } from "@/lib/api";
import { useLife } from "@/app/components/useLife";
import { Card, GhostButton, Loading, PageShell, PrimaryButton, ProgressBar, Tick, inputClass } from "@/app/components/ui";
import BucketSheet from "@/app/bucket-list/BucketSheet";
import { BUCKET_CATEGORIES, formatDay, groupBy, rankIn, todayKey } from "@/lib/life";

export default function BucketListPage() {
  const life = useLife();
  const { data } = life;
  const [editing, setEditing] = useState<{ item: BucketItem | null; category?: string } | null>(null);
  const [hideDone, setHideDone] = useState(false);

  const action = <PrimaryButton onClick={() => setEditing({ item: null })}>Add item</PrimaryButton>;

  if (!data) {
    return (
      <PageShell title="Bucket list" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const items = data.bucket;
  const done = items.filter((b) => b.doneAt).length;
  const groups = groupBy(items, (b) => b.category);
  // Every usual section shows, even empty, so there's a place to add to.
  const categories = [...new Set([...BUCKET_CATEGORIES, ...groups.keys()])].sort(rankIn(BUCKET_CATEGORIES));

  return (
    <PageShell
      title="Bucket list"
      subtitle="Things to do or experience in this life."
      action={action}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">Done</p>
            <p className="mt-1 text-3xl font-semibold">
              {done}
              <span className="text-lg text-slate-400">/{items.length}</span>
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="h-4 w-4 accent-amber-400" />
            Hide what&apos;s done
          </label>
        </div>
        <div className="mt-4">
          <ProgressBar value={items.length ? done / items.length : 0} label="Bucket list done" />
        </div>
      </Card>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {categories.map((category) => {
          const all = (groups.get(category) ?? []).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || a.sortOrder - b.sortOrder);
          const shown = hideDone ? all.filter((b) => !b.doneAt) : all;
          return (
            <Card key={category}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">{category}</h2>
                <span className="text-sm tabular-nums text-slate-400">
                  {all.filter((b) => b.doneAt).length}/{all.length}
                </span>
              </div>
              {shown.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {shown.map((b) => (
                    <li key={b.id} className="flex items-start gap-3 rounded-2xl px-1 py-1.5">
                      <Tick
                        done={!!b.doneAt}
                        label={b.doneAt ? `Mark “${b.title}” not done` : `Mark “${b.title}” done`}
                        onClick={() => life.saveBucketItem(b.id, { doneAt: b.doneAt ? null : todayKey() })}
                      />
                      <button onClick={() => setEditing({ item: b })} className="min-w-0 flex-1 pt-0.5 text-left">
                        <span className={`block text-sm ${b.doneAt ? "text-slate-400 line-through" : "text-slate-200"}`}>{b.title}</span>
                        {b.notes && <span className="mt-0.5 block whitespace-pre-line text-xs text-slate-400">{b.notes}</span>}
                        {b.doneAt && <span className="mt-0.5 block text-xs text-emerald-300">Done {formatDay(b.doneAt)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <QuickAdd onAdd={(title) => life.saveBucketItem(null, { title, category })} label={`Add to ${category}`} />
            </Card>
          );
        })}
      </div>

      {editing && <BucketSheet life={life} item={editing.item} category={editing.category} onClose={() => setEditing(null)} />}
    </PageShell>
  );
}

function QuickAdd({ onAdd, label }: { onAdd: (title: string) => Promise<unknown>; label: string }) {
  const [title, setTitle] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (title.trim() && (await onAdd(title.trim()))) setTitle("");
      }}
      className="mt-3 flex gap-2"
    >
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={label} aria-label={label} className={`${inputClass} py-2`} />
      {title.trim() && (
        <GhostButton type="submit">Add</GhostButton>
      )}
    </form>
  );
}
