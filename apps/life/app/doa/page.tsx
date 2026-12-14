"use client";

import { useState } from "react";
import type { Doa } from "@/lib/api";
import { useLife } from "@/app/components/useLife";
import { Empty, Loading, PageShell, Pills, PrimaryButton, SearchInput } from "@/app/components/ui";
import DoaCard, { Star } from "@/app/doa/DoaCard";
import DoaSheet from "@/app/doa/DoaSheet";
import DoaTabs from "@/app/doa/DoaTabs";
import { DOA_CATEGORIES, rankIn } from "@/lib/life";

const ALL = "__all";
const FAVOURITES = "__favourites";

export default function DoaPage() {
  const life = useLife();
  const { data } = life;
  const [editing, setEditing] = useState<{ doa: Doa | null } | null>(null);
  const [filter, setFilter] = useState(ALL);
  const [query, setQuery] = useState("");

  const action = <PrimaryButton onClick={() => setEditing({ doa: null })}>Add doa</PrimaryButton>;

  if (!data) {
    return (
      <PageShell title="Doa" error={life.error}>
        <Loading />
      </PageShell>
    );
  }

  const doas = data.doas.filter((d) => d.kind === "DOA");
  const hajatCount = data.doas.filter((d) => d.kind === "HAJAT" && !d.answeredAt).length;
  const categories = [...new Set(doas.map((d) => d.category).filter(Boolean))].sort(rankIn(DOA_CATEGORIES));
  const q = query.trim().toLowerCase();
  const shown = doas
    .filter((d) => (filter === ALL ? true : filter === FAVOURITES ? d.favourite : d.category === filter))
    .filter((d) => !q || [d.title, d.rumi, d.meaning, d.source, d.category].some((f) => f.toLowerCase().includes(q)))
    // Favourites first, then in the order they were added.
    .sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.sortOrder - b.sortOrder);

  return (
    <PageShell
      title="Doa"
      subtitle="Doa to keep close: the Arabic, how it reads, and what it means."
      action={action}
      error={life.error}
      onDismissError={() => life.setError(null)}
    >
      <DoaTabs doaCount={doas.length} hajatCount={hajatCount} />

      {doas.length === 0 ? (
        <Empty>No doa yet. Add the ones you want to memorise or read every day.</Empty>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Pills
              label="Filter doa"
              value={filter}
              onChange={setFilter}
              options={[
                { value: ALL, label: "All", count: doas.length },
                { value: FAVOURITES, label: "★ Favourites", count: doas.filter((d) => d.favourite).length },
                ...categories.map((c) => ({ value: c, label: c, count: doas.filter((d) => d.category === c).length })),
              ]}
            />
            <SearchInput value={query} onChange={setQuery} placeholder="Search doa" />
          </div>

          {shown.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">Nothing matches.</p>
          ) : (
            <div className="mt-5 columns-1 gap-4 lg:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid">
              {shown.map((d) => (
                <DoaCard
                  key={d.id}
                  doa={d}
                  actions={
                    <>
                      <Star
                        on={d.favourite}
                        label={d.favourite ? "Remove from favourites" : "Add to favourites"}
                        onClick={() => life.saveDoa(d.id, { favourite: !d.favourite })}
                      />
                      <button onClick={() => setEditing({ doa: d })} className="rounded-full px-3 py-1.5 text-sm text-slate-400 hover:bg-white/10 hover:text-white">
                        Edit
                      </button>
                    </>
                  }
                />
              ))}
            </div>
          )}
        </>
      )}

      {editing && <DoaSheet life={life} doa={editing.doa} kind="DOA" onClose={() => setEditing(null)} />}
    </PageShell>
  );
}
