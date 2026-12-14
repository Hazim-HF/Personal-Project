"use client";

import { useState } from "react";
import type { Wish, WishStatus } from "@/lib/api";
import { useLife } from "@/app/components/useLife";
import { Card, Chip, Empty, Loading, PageShell, Pills, PrimaryButton, Stat, StatusSelect } from "@/app/components/ui";
import WishSheet from "@/app/wishlist/WishSheet";
import { PRIORITIES, WISH_STATUSES, formatDay, formatRM, hostOf, optionOf, sum, todayKey } from "@/lib/life";

type View = "OPEN" | "BOUGHT" | "DROPPED";

const priorityRank = (w: Wish) => PRIORITIES.findIndex((p) => p.value === w.priority);

export default function WishlistPage() {
  const life = useLife();
  const { data } = life;
  const [editing, setEditing] = useState<{ wish: Wish | null } | null>(null);
  const [view, setView] = useState<View>("OPEN");

  const action = <PrimaryButton onClick={() => setEditing({ wish: null })}>Add item</PrimaryButton>;

  if (!data) {
    return (
      <PageShell title="Wishlist" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const open = data.wishes
    .filter((w) => w.status === "WANTED" || w.status === "SAVING")
    .sort((a, b) => priorityRank(a) - priorityRank(b) || a.sortOrder - b.sortOrder);
  const bought = data.wishes
    .filter((w) => w.status === "BOUGHT")
    .sort((a, b) => (b.boughtAt ?? "").localeCompare(a.boughtAt ?? ""));
  const dropped = data.wishes.filter((w) => w.status === "DROPPED");
  const shown = view === "OPEN" ? open : view === "BOUGHT" ? bought : dropped;

  function setStatus(w: Wish, status: WishStatus) {
    // Marking it bought here fills in today and the estimate; edit to change them.
    const extra = status === "BOUGHT" ? { boughtAt: w.boughtAt ?? todayKey(), paid: w.paid ?? w.price } : {};
    life.saveWish(w.id, { status, ...extra });
  }

  return (
    <PageShell
      title="Wishlist"
      subtitle="Things to buy or own. For big ones, set up a savings goal in the finance app."
      action={action}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="On the list" value={String(open.length)} sub={`${open.filter((w) => w.priority === "HIGH").length} high priority`} />
        <Stat label="Would cost" value={formatRM(sum(open.map((w) => w.price)))} sub="estimated, all of them" />
        <Stat label="Saving for" value={String(open.filter((w) => w.status === "SAVING").length)} sub={formatRM(sum(open.filter((w) => w.status === "SAVING").map((w) => w.price)))} />
        <Stat label="Bought" value={String(bought.length)} sub={`${formatRM(sum(bought.map((w) => w.paid)))} paid`} />
      </div>

      <div className="mt-6">
        <Pills
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: "OPEN", label: "Wanted", count: open.length },
            { value: "BOUGHT", label: "Bought", count: bought.length },
            { value: "DROPPED", label: "Dropped", count: dropped.length },
          ]}
        />
      </div>

      <div className="mt-4">
        {shown.length === 0 ? (
          <Empty>
            {view === "OPEN"
              ? "Nothing on the wishlist yet."
              : view === "BOUGHT"
                ? "Nothing bought yet."
                : "Nothing dropped."}
          </Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {shown.map((w) => {
              const priority = optionOf(PRIORITIES, w.priority);
              return (
                <Card key={w.id} className="flex flex-col p-4!">
                  <div className="flex items-start justify-between gap-3">
                    <button onClick={() => setEditing({ wish: w })} className="min-w-0 text-left">
                      <p className="font-medium hover:text-amber-300">{w.name}</p>
                      {w.why && <p className="mt-1 line-clamp-2 text-sm text-slate-400">{w.why}</p>}
                    </button>
                    <p className="shrink-0 text-right font-semibold tabular-nums">
                      {w.status === "BOUGHT" && w.paid !== null ? formatRM(w.paid) : formatRM(w.price)}
                    </p>
                  </div>
                  {w.status === "BOUGHT" && (
                    <p className="mt-2 text-sm text-slate-300">
                      <span className="text-emerald-300">Bought {formatDay(w.boughtAt)}</span>
                      {w.review && <span className="text-slate-400"> · {w.review}</span>}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                    <StatusSelect label={`Status of ${w.name}`} value={w.status} options={WISH_STATUSES} onChange={(s) => setStatus(w, s)} />
                    {w.status !== "BOUGHT" && <Chip tone={priority.tone}>{priority.label}</Chip>}
                    {w.url && (
                      <a href={w.url} target="_blank" rel="noopener noreferrer" className="ml-auto text-sm text-amber-300 hover:underline">
                        {hostOf(w.url)} ↗
                      </a>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {editing && <WishSheet life={life} wish={editing.wish} onClose={() => setEditing(null)} />}
    </PageShell>
  );
}
