"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useCareer } from "@/app/components/useCareer";
import { Card, Loading, PageShell } from "@/app/components/ui";
import { UNSORTED_PERK, groupBy, perkKindRank } from "@/lib/career";

// Bigger numbers first ("6.8k" before "5k", "21%" before "19%"); values
// without a number keep A to Z order.
function byValue(a: string, b: string) {
  const na = parseFloat(a);
  const nb = parseFloat(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return nb - na;
  return a.localeCompare(b, undefined, { numeric: true });
}

export default function PerksPage() {
  const career = useCareer();

  const kinds = useMemo(() => {
    const companies = career.data?.companies ?? [];
    const rows = companies.flatMap((c) => c.perks.map((p) => ({ ...p, companyName: c.name })));
    return [...groupBy(rows, (r) => r.kind).entries()]
      .sort(([a], [b]) => perkKindRank(a) - perkKindRank(b) || a.localeCompare(b))
      .map(([kind, list]) => ({
        kind,
        companies: new Set(list.map((r) => r.companyId)).size,
        values: [...groupBy(list, (r) => r.value).entries()].sort(([a], [b]) => byValue(a, b)),
      }));
  }, [career.data]);

  return (
    <PageShell
      title="Perks"
      subtitle="Perks by type. To add or change one, open the company on the Companies page."
      error={career.error}
      onDismissError={() => career.setError(null)}
    >
      {!career.data ? (
        <Loading />
      ) : kinds.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-400">No perks saved yet.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {kinds.map(({ kind, companies, values }) => (
            <Card key={kind}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-semibold">{kind}</h2>
                <span className="text-xs text-slate-400">{companies} companies</span>
              </div>
              {kind === UNSORTED_PERK && (
                <p className="mt-1 text-xs text-slate-400">
                  Lists you saved without saying which perk they are. Once you know, open the company, remove this
                  one and add the right perk.
                </p>
              )}
              <dl className="mt-4 space-y-3">
                {values.map(([value, rows]) => (
                  <div key={value} className="grid grid-cols-[5.5rem_1fr] gap-3 text-sm">
                    <dt className="font-medium text-emerald-300">{value || "✓"}</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {rows.map((r) => (
                        <Link
                          key={r.id}
                          href={`/companies?q=${encodeURIComponent(r.companyName)}`}
                          className="rounded-full border border-white/10 px-2.5 py-0.5 text-xs text-slate-200 transition hover:border-emerald-300/40 hover:text-white"
                        >
                          {r.companyName}
                        </Link>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          ))}
        </div>
      )}
    </PageShell>
  );
}
