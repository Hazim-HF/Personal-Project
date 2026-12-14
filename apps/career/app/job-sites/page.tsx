"use client";

import { useState, type FormEvent } from "react";
import type { JobSite } from "@/lib/api";
import { useCareer, type Career } from "@/app/components/useCareer";
import { Field, GhostButton, Loading, PageShell, PrimaryButton, Sheet, StatusSelect, inputClass } from "@/app/components/ui";
import { SITE_STATUSES, groupBy, hostOf } from "@/lib/career";

const JOB_BOARD = "Job board";

function SiteSheet({
  career,
  site,
  categories,
  onClose,
}: {
  career: Career;
  site: JobSite | null;
  categories: string[];
  onClose: () => void;
}) {
  const [name, setName] = useState(site?.name ?? "");
  const [url, setUrl] = useState(site?.url ?? "");
  const [category, setCategory] = useState(site?.category ?? JOB_BOARD);
  const [description, setDescription] = useState(site?.description ?? "");
  const [status, setStatus] = useState<JobSite["status"]>(site?.status ?? "NOT_CHECKED");
  const [notes, setNotes] = useState(site?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await career.saveSite(site?.id ?? null, { name, url, category, description, status, notes });
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (site && (await career.removeSite(site.id))) onClose();
  }

  return (
    <Sheet title={site ? site.name : "Add job site"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Name">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Website">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="e.g. remoteok.com"
            inputMode="url"
            className={inputClass}
          />
        </Field>
        <Field label="Type" hint={`"${JOB_BOARD}", or the field it's for, e.g. Data Entry`}>
          <input
            required
            list="site-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={inputClass}
          />
          <datalist id="site-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="What it's for">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputClass} />
        </Field>
        <Field label="Status">
          <div>
            <StatusSelect label="Status" value={status} options={SITE_STATUSES} onChange={setStatus} />
          </div>
        </Field>
        <Field label="Notes" hint="Username, what you applied for…">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputClass} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Saving…" : site ? "Save" : "Add site"}
          </PrimaryButton>
          {site &&
            (confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-400">Delete for good?</span>
                <GhostButton danger onClick={handleDelete}>
                  Yes, delete
                </GhostButton>
                <GhostButton onClick={() => setConfirmDelete(false)}>No</GhostButton>
              </div>
            ) : (
              <GhostButton danger onClick={() => setConfirmDelete(true)}>
                Delete site
              </GhostButton>
            ))}
        </div>
      </form>
    </Sheet>
  );
}

function SiteRow({ site, career, onEdit }: { site: JobSite; career: Career; onEdit: () => void }) {
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <button onClick={onEdit} className="text-left font-medium hover:text-emerald-300" aria-label={`Edit ${site.name}`}>
            {site.name}
          </button>
          {site.url && (
            <a
              href={site.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-emerald-300 hover:underline"
            >
              {hostOf(site.url)} ↗
            </a>
          )}
        </div>
        {site.description && <p className="mt-0.5 text-sm text-slate-300">{site.description}</p>}
        {site.notes && <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{site.notes}</p>}
      </div>
      <StatusSelect
        label={`Status for ${site.name}`}
        value={site.status}
        options={SITE_STATUSES}
        onChange={(s) => career.setSiteStatus(site.id, s)}
      />
    </li>
  );
}

export default function JobSitesPage() {
  const career = useCareer();
  const [editing, setEditing] = useState<{ site: JobSite | null } | null>(null);
  const sites = career.data?.sites ?? [];
  const boards = sites.filter((s) => s.category === JOB_BOARD);
  const byField = groupBy(
    sites.filter((s) => s.category !== JOB_BOARD),
    (s) => s.category
  );
  const categories = [JOB_BOARD, ...byField.keys()];

  return (
    <PageShell
      title="Job sites"
      subtitle="Remote job boards, and sites for work from home by field."
      action={<PrimaryButton onClick={() => setEditing({ site: null })}>Add site</PrimaryButton>}
      error={career.error}
      onDismissError={() => career.setError(null)}
    >
      {!career.data ? (
        <Loading />
      ) : (
        <div className="space-y-8">
          <section aria-labelledby="boards">
            <h2 id="boards" className="mb-2 text-lg font-semibold">
              Job boards
            </h2>
            <ul className="divide-y divide-white/5 overflow-hidden rounded-3xl border border-white/10 bg-white/5">
              {boards.map((s) => (
                <SiteRow key={s.id} site={s} career={career} onEdit={() => setEditing({ site: s })} />
              ))}
            </ul>
          </section>

          <section aria-labelledby="wfh">
            <h2 id="wfh" className="mb-2 text-lg font-semibold">
              Work from home, by field
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {[...byField.entries()].map(([field, list]) => (
                <div key={field}>
                  <h3 className="mb-2 text-sm font-semibold text-emerald-300">{field}</h3>
                  <ul className="divide-y divide-white/5 overflow-hidden rounded-3xl border border-white/10 bg-white/5">
                    {list.map((s) => (
                      <SiteRow key={s.id} site={s} career={career} onEdit={() => setEditing({ site: s })} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {editing && (
        <SiteSheet career={career} site={editing.site} categories={categories} onClose={() => setEditing(null)} />
      )}
    </PageShell>
  );
}
