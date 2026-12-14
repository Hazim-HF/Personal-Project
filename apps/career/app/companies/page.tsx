"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Company } from "@/lib/api";
import { useCareer } from "@/app/components/useCareer";
import { Chip, Loading, PageShell, PrimaryButton, SearchInput, StatusSelect, inputClass } from "@/app/components/ui";
import CompanySheet from "@/app/companies/CompanySheet";
import { COMPANY_STATUSES, groupBy, letterOf, perkLabel } from "@/lib/career";

type Editing = { company: Company | null } | null;

function CompaniesView() {
  const career = useCareer();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [status, setStatus] = useState<string>("ALL");
  const [letter, setLetter] = useState<string>("ALL");
  const [perksOnly, setPerksOnly] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);

  const companies = useMemo(() => career.data?.companies ?? [], [career.data]);
  const letters = useMemo(() => [...new Set(companies.map((c) => letterOf(c.name)))].sort(), [companies]);
  const perkKinds = useMemo(() => [...new Set(companies.flatMap((c) => c.perks.map((p) => p.kind)))], [companies]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies.filter(
      (c) =>
        (status === "ALL" || c.status === status) &&
        (letter === "ALL" || letterOf(c.name) === letter) &&
        (!perksOnly || c.perks.length > 0) &&
        (!q ||
          c.name.toLowerCase().includes(q) ||
          c.departments.toLowerCase().includes(q) ||
          c.notes.toLowerCase().includes(q) ||
          c.perks.some((p) => perkLabel(p).toLowerCase().includes(q)))
    );
  }, [companies, query, status, letter, perksOnly]);

  const sections = groupBy(shown, (c) => letterOf(c.name));

  return (
    <PageShell
      title="Companies"
      subtitle="MNCs to apply to and look out for. Change a status as you go."
      action={<PrimaryButton onClick={() => setEditing({ company: null })}>Add company</PrimaryButton>}
      error={career.error}
      onDismissError={() => career.setError(null)}
    >
      {!career.data ? (
        <Loading />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <SearchInput value={query} onChange={setQuery} placeholder="Search name, department, perk…" />
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={`${inputClass} sm:w-44`}
            >
              <option value="ALL">All statuses</option>
              {COMPANY_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={perksOnly}
                onChange={(e) => setPerksOnly(e.target.checked)}
                className="h-4 w-4 accent-emerald-400"
              />
              With perks only
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter by first letter">
            {["ALL", ...letters].map((l) => (
              <button
                key={l}
                onClick={() => setLetter(l)}
                aria-pressed={letter === l}
                className={`min-w-9 rounded-full px-3 py-1.5 text-sm transition ${
                  letter === l ? "bg-white text-slate-950" : "border border-white/10 text-slate-300 hover:bg-white/10"
                }`}
              >
                {l === "ALL" ? "All" : l}
              </button>
            ))}
          </div>

          <p className="mt-4 text-sm text-slate-400">
            Showing {shown.length} of {companies.length}
          </p>

          {shown.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">No companies match. Try another search or filter.</p>
          ) : (
            <div className="mt-2 space-y-6">
              {[...sections.entries()].map(([l, list]) => (
                <section key={l} aria-labelledby={`letter-${l}`}>
                  <h2 id={`letter-${l}`} className="mb-2 text-sm font-semibold text-emerald-300">
                    {l}
                  </h2>
                  <ul className="divide-y divide-white/5 overflow-hidden rounded-3xl border border-white/10 bg-white/5">
                    {list.map((c) => (
                      <li key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                        <button
                          onClick={() => setEditing({ company: c })}
                          className="min-w-0 flex-1 text-left"
                          aria-label={`Edit ${c.name}`}
                        >
                          <p className="font-medium">{c.name}</p>
                          {c.departments && <p className="mt-0.5 text-xs text-slate-400">{c.departments}</p>}
                          {c.perks.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {c.perks.map((p) => (
                                <Chip key={p.id} tone="emerald">
                                  {perkLabel(p)}
                                </Chip>
                              ))}
                            </div>
                          )}
                          {c.notes && <p className="mt-1.5 line-clamp-2 text-xs text-slate-300">{c.notes}</p>}
                        </button>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusSelect
                            label={`Status for ${c.name}`}
                            value={c.status}
                            options={COMPANY_STATUSES}
                            onChange={(s) => career.setCompanyStatus(c.id, s)}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <CompanySheet career={career} company={editing.company} perkKinds={perkKinds} onClose={() => setEditing(null)} />
      )}
    </PageShell>
  );
}

export default function CompaniesPage() {
  return (
    <Suspense fallback={null}>
      <CompaniesView />
    </Suspense>
  );
}
