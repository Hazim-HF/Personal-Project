"use client";

import { useState } from "react";
import type { Doa } from "@/lib/api";
import { useLife } from "@/app/components/useLife";
import { Card, Chip, Empty, GhostButton, Loading, PageShell, PrimaryButton, inputClass } from "@/app/components/ui";
import DoaSheet from "@/app/doa/DoaSheet";
import DoaTabs from "@/app/doa/DoaTabs";
import { formatDay, todayKey } from "@/lib/life";

export default function HajatPage() {
  const life = useLife();
  const { data } = life;
  const [editing, setEditing] = useState<{ doa: Doa | null } | null>(null);
  const [title, setTitle] = useState("");

  const action = <PrimaryButton onClick={() => setEditing({ doa: null })}>Add hajat</PrimaryButton>;

  if (!data) {
    return (
      <PageShell title="Hajat" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const doaCount = data.doas.filter((d) => d.kind === "DOA").length;
  const hajat = data.doas.filter((d) => d.kind === "HAJAT");
  const open = hajat.filter((h) => !h.answeredAt);
  const answered = hajat
    .filter((h) => h.answeredAt)
    .sort((a, b) => (b.answeredAt ?? "").localeCompare(a.answeredAt ?? ""));

  async function quickAdd() {
    if (!title.trim()) return;
    if (await life.saveDoa(null, { kind: "HAJAT", title: title.trim() })) setTitle("");
  }

  return (
    <PageShell
      title="Hajat"
      subtitle="What you're asking Allah for. Mark each one when it's granted."
      action={action}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      <DoaTabs doaCount={doaCount} hajatCount={open.length} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          quickAdd();
        }}
        className="flex gap-2"
      >
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a hajat" aria-label="New hajat" className={inputClass} />
        <GhostButton type="submit" disabled={!title.trim()}>
          Add
        </GhostButton>
      </form>

      <section className="mt-6">
        <h2 className="text-sm font-medium uppercase tracking-wide text-slate-400">Still asking · {open.length}</h2>
        {open.length === 0 ? (
          <div className="mt-3">
            <Empty>Nothing here. Write down what you&apos;re making doa for, so you can see it answered one day.</Empty>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {open.map((h) => (
              <li key={h.id}>
                <Card className="flex flex-wrap items-start justify-between gap-3 p-4!">
                  <button onClick={() => setEditing({ doa: h })} className="min-w-0 flex-1 text-left">
                    <p className="font-medium">{h.title}</p>
                    {h.meaning && <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-slate-400">{h.meaning}</p>}
                    {h.category && (
                      <span className="mt-2 inline-block">
                        <Chip>{h.category}</Chip>
                      </span>
                    )}
                  </button>
                  <GhostButton onClick={() => life.saveDoa(h.id, { answeredAt: todayKey() })}>Dimakbulkan</GhostButton>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {answered.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-medium uppercase tracking-wide text-slate-400">Alhamdulillah · {answered.length}</h2>
          <ul className="mt-3 divide-y divide-white/5 rounded-3xl border border-emerald-300/20 bg-emerald-300/5 px-4">
            {answered.map((h) => (
              <li key={h.id}>
                <button onClick={() => setEditing({ doa: h })} className="flex w-full items-start justify-between gap-3 py-3 text-left">
                  <span className="min-w-0">
                    <span className="block text-slate-200">{h.title}</span>
                    {h.meaning && <span className="mt-0.5 block truncate text-sm text-slate-400">{h.meaning}</span>}
                  </span>
                  <span className="shrink-0 text-sm text-emerald-300">{formatDay(h.answeredAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && <DoaSheet life={life} doa={editing.doa} kind="HAJAT" onClose={() => setEditing(null)} />}
    </PageShell>
  );
}
