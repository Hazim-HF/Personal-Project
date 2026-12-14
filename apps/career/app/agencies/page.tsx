"use client";

import { useState, type FormEvent } from "react";
import type { Agency, Country, Note } from "@/lib/api";
import { useCareer, type Career } from "@/app/components/useCareer";
import { Card, Field, GhostButton, Loading, PageShell, PrimaryButton, Sheet, StatusSelect, inputClass } from "@/app/components/ui";
import NoteSheet from "@/app/components/NoteSheet";
import { AGENCY_STATUSES, COUNTRIES } from "@/lib/career";

function AgencySheet({
  career,
  agency,
  country,
  onClose,
}: {
  career: Career;
  agency: Agency | null;
  country: Country;
  onClose: () => void;
}) {
  const [name, setName] = useState(agency?.name ?? "");
  const [where, setWhere] = useState<Country>(agency?.country ?? country);
  const [status, setStatus] = useState<Agency["status"]>(agency?.status ?? "NOT_REGISTERED");
  const [consultant, setConsultant] = useState(agency?.consultant ?? "");
  const [notes, setNotes] = useState(agency?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await career.saveAgency(agency?.id ?? null, { name, country: where, status, consultant, notes });
    setSaving(false);
    if (saved) onClose();
  }

  async function handleDelete() {
    if (agency && (await career.removeAgency(agency.id))) onClose();
  }

  return (
    <Sheet title={agency ? agency.name : "Add agency"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Agency">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Country">
          <select value={where} onChange={(e) => setWhere(e.target.value as Country)} className={inputClass}>
            {COUNTRIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <div>
            <StatusSelect label="Status" value={status} options={AGENCY_STATUSES} onChange={setStatus} />
          </div>
        </Field>
        <Field label="Consultant" hint="Your contact there, and their number if you have it">
          <input value={consultant} onChange={(e) => setConsultant(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Notes">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={inputClass} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Saving…" : agency ? "Save" : "Add agency"}
          </PrimaryButton>
          {agency &&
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
                Delete agency
              </GhostButton>
            ))}
        </div>
      </form>
    </Sheet>
  );
}

export default function AgenciesPage() {
  const career = useCareer();
  const [editing, setEditing] = useState<{ agency: Agency | null; country: Country } | null>(null);
  const [editingTip, setEditingTip] = useState<{ note: Note | null } | null>(null);
  const data = career.data;
  const tips = data?.notes.filter((n) => n.kind === "TIP") ?? [];

  return (
    <PageShell
      title="Recruitment agencies"
      subtitle="Register, upload your resume, and let their consultants call you."
      action={<PrimaryButton onClick={() => setEditing({ agency: null, country: "MY" })}>Add agency</PrimaryButton>}
      error={career.error}
      onDismissError={() => career.setError(null)}
    >
      {!data ? (
        <Loading />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {tips.map((t) => (
              <Card key={t.id}>
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium text-emerald-300">{t.title}</p>
                  <button onClick={() => setEditingTip({ note: t })} className="text-xs text-slate-400 hover:text-white">
                    Edit
                  </button>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm text-slate-300">{t.body}</p>
              </Card>
            ))}
          </div>
          <div>
            <GhostButton onClick={() => setEditingTip({ note: null })}>Add tip</GhostButton>
          </div>

          {COUNTRIES.map((country) => {
            const list = data.agencies.filter((a) => a.country === country.value);
            const registered = list.filter((a) => a.status !== "NOT_REGISTERED").length;
            return (
              <section key={country.value} aria-labelledby={`country-${country.value}`}>
                <div className="mb-2 flex items-baseline justify-between gap-4">
                  <h2 id={`country-${country.value}`} className="text-lg font-semibold">
                    {country.label}
                  </h2>
                  <span className="text-sm text-slate-400">
                    {registered}/{list.length} registered
                  </span>
                </div>
                {list.length === 0 ? (
                  <p className="text-sm text-slate-400">No agencies yet.</p>
                ) : (
                  <ul className="divide-y divide-white/5 overflow-hidden rounded-3xl border border-white/10 bg-white/5">
                    {list.map((a) => (
                      <li key={a.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                        <button
                          onClick={() => setEditing({ agency: a, country: a.country })}
                          className="min-w-0 flex-1 text-left"
                          aria-label={`Edit ${a.name}`}
                        >
                          <p className="font-medium">{a.name}</p>
                          {a.consultant && <p className="mt-0.5 text-xs text-slate-400">Consultant: {a.consultant}</p>}
                          {a.notes && <p className="mt-0.5 line-clamp-2 text-xs text-slate-300">{a.notes}</p>}
                        </button>
                        <StatusSelect
                          label={`Status for ${a.name}`}
                          value={a.status}
                          options={AGENCY_STATUSES}
                          onChange={(s) => career.setAgencyStatus(a.id, s)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {editing && (
        <AgencySheet career={career} agency={editing.agency} country={editing.country} onClose={() => setEditing(null)} />
      )}
      {editingTip && (
        <NoteSheet career={career} note={editingTip.note} kind="TIP" onClose={() => setEditingTip(null)} />
      )}
    </PageShell>
  );
}
