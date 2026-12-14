"use client";

import Link from "next/link";
import { useState } from "react";
import type { Note } from "@/lib/api";
import NoteSheet from "@/app/components/NoteSheet";
import { useCareer } from "@/app/components/useCareer";
import { Card, Chip, Loading, PageShell } from "@/app/components/ui";
import { AGENCY_STATUSES, COMPANY_STATUSES, SITE_STATUSES, TIP_GROUPS, groupBy, perkKindRank } from "@/lib/career";

function Stat({ label, value, sub, href }: { label: string; value: string; sub: string; href: string }) {
  return (
    <Link
      href={href}
      className="rounded-3xl border border-white/10 bg-white/5 p-5 transition hover:border-emerald-300/30 hover:bg-white/10"
    >
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{sub}</p>
    </Link>
  );
}

export default function DashboardPage() {
  const career = useCareer();
  const { data } = career;
  const [editingIdea, setEditingIdea] = useState<{ note: Note | null } | null>(null);

  if (!data) {
    return (
      <PageShell title="Overview" error={career.error}>
        <Loading />
      </PageShell>
    );
  }

  const count = <T,>(items: T[], pred: (item: T) => boolean) => items.filter(pred).length;
  const { companies, agencies, sites, notes } = data;
  const pipeline = companies.filter((c) => c.status !== "NOT_APPLIED");
  const questions = notes.filter((n) => n.kind === "ONE_TO_ONE");
  // Tips in the same order as the Tips page's sections.
  const tips = TIP_GROUPS.flatMap((group) =>
    notes.filter((n) => n.kind === group.kind).map((note) => ({ note, group }))
  );
  const ideas = notes.filter((n) => n.kind === "IDEA");
  const perkKinds = groupBy(
    companies.flatMap((c) => c.perks),
    (p) => p.kind
  );
  const statusOf = (value: string) => COMPANY_STATUSES.find((s) => s.value === value) ?? COMPANY_STATUSES[0];

  return (
    <PageShell
      title="Overview"
      subtitle="Where your job hunt stands today."
      error={career.error}
      onDismissError={() => career.setError(null)}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Companies"
          value={String(companies.length)}
          sub={`${count(companies, (c) => c.status === "APPLIED")} applied · ${count(companies, (c) => c.status === "INTERVIEW")} interview · ${count(companies, (c) => c.status === "OFFER")} offer`}
          href="/companies"
        />
        <Stat
          label="Agencies registered"
          value={`${count(agencies, (a) => a.status !== AGENCY_STATUSES[0].value)}/${agencies.length}`}
          sub={`${count(agencies, (a) => a.country === "MY")} Malaysia · ${count(agencies, (a) => a.country === "SG")} Singapore`}
          href="/agencies"
        />
        <Stat
          label="Job sites checked"
          value={`${count(sites, (s) => s.status !== SITE_STATUSES[0].value)}/${sites.length}`}
          sub={`${count(sites, (s) => s.category === "Job board")} job boards · ${count(sites, (s) => s.category !== "Job board")} work from home`}
          href="/job-sites"
        />
        <Stat
          label="1:1 questions"
          value={String(questions.length)}
          sub={`${count(questions, (q) => q.body.trim() !== "")} with answers noted`}
          href="/one-to-one"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-semibold">Applications</h2>
            <Link href="/companies" className="text-sm text-emerald-300 hover:underline">
              All companies
            </Link>
          </div>
          {pipeline.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              Nothing applied yet. When you apply somewhere, change that company&apos;s status on the Companies page and it
              will show up here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-white/5">
              {pipeline.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="truncate">{c.name}</span>
                  <Chip tone={statusOf(c.status).tone}>{statusOf(c.status).label}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-semibold">Perks you&apos;ve saved</h2>
            <Link href="/perks" className="text-sm text-emerald-300 hover:underline">
              See perks
            </Link>
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            {[...perkKinds.entries()]
              .sort(([a], [b]) => perkKindRank(a) - perkKindRank(b) || a.localeCompare(b))
              .map(([kind, perks]) => (
              <li key={kind} className="flex items-center justify-between gap-3">
                <span className="text-slate-300">{kind}</span>
                <span className="text-slate-400">{new Set(perks.map((p) => p.companyId)).size} companies</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-semibold">Next one-to-one</h2>
            <Link href="/one-to-one" className="text-sm text-emerald-300 hover:underline">
              Open
            </Link>
          </div>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-300">
            {questions.map((q) => (
              <li key={q.id}>{q.title}</li>
            ))}
          </ol>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-semibold">Tips</h2>
            <Link href="/tips" className="text-sm text-emerald-300 hover:underline">
              All tips
            </Link>
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {tips.map(({ note, group }) => (
              <li key={note.id}>
                <p className="text-xs uppercase tracking-wide text-slate-400">{group.label}</p>
                <Link href={`/tips#${group.id}`} className="text-slate-200 hover:text-emerald-300 hover:underline">
                  {note.title}
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-semibold">Future enhancements</h2>
            <button onClick={() => setEditingIdea({ note: null })} className="text-sm text-emerald-300 hover:underline">
              Add idea
            </button>
          </div>
          {ideas.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">Ideas for this site go here.</p>
          ) : (
            <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm">
              {ideas.map((idea) => (
                <li key={idea.id}>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-slate-200">{idea.title}</span>
                    <button
                      onClick={() => setEditingIdea({ note: idea })}
                      className="shrink-0 text-xs text-slate-400 hover:text-white"
                      aria-label={`Edit idea ${idea.title}`}
                    >
                      Edit
                    </button>
                  </div>
                  {idea.body && <p className="mt-1 whitespace-pre-line text-slate-400">{idea.body}</p>}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {editingIdea && (
        <NoteSheet career={career} note={editingIdea.note} kind="IDEA" onClose={() => setEditingIdea(null)} />
      )}
    </PageShell>
  );
}
