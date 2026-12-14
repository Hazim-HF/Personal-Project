"use client";

import { useState, type FormEvent } from "react";
import type { Company } from "@/lib/api";
import type { Career } from "@/app/components/useCareer";
import { Field, GhostButton, PrimaryButton, Sheet, StatusSelect, inputClass } from "@/app/components/ui";
import { COMPANY_STATUSES, PERK_KINDS, perkLabel } from "@/lib/career";

// Add or edit one company, its status, notes and perks.
export default function CompanySheet({
  career,
  company,
  perkKinds,
  onClose,
}: {
  career: Career;
  company: Company | null;
  perkKinds: string[];
  onClose: () => void;
}) {
  // After "Add company" saves, the sheet stays open on the new company so
  // perks can be added straight away.
  const [companyId, setCompanyId] = useState(company?.id ?? null);
  const live = career.data?.companies.find((c) => c.id === companyId) ?? null;

  const [name, setName] = useState(company?.name ?? "");
  const [departments, setDepartments] = useState(company?.departments ?? "");
  const [notes, setNotes] = useState(company?.notes ?? "");
  const [status, setStatus] = useState<Company["status"]>(company?.status ?? "NOT_APPLIED");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [perkKind, setPerkKind] = useState("");
  const [perkValue, setPerkValue] = useState("");

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const saved = await career.saveCompany(companyId, { name, departments, notes, status });
    setSaving(false);
    if (!saved) return;
    if (companyId) onClose();
    else setCompanyId(saved.id);
  }

  async function handleAddPerk(e: FormEvent) {
    e.preventDefault();
    if (!companyId || !perkKind.trim()) return;
    const perk = await career.addPerk(companyId, perkKind.trim(), perkValue.trim());
    if (perk) {
      setPerkKind("");
      setPerkValue("");
    }
  }

  async function handleDelete() {
    if (!companyId) return;
    if (await career.removeCompany(companyId)) onClose();
  }

  const kindOptions = [...new Set([...PERK_KINDS, ...perkKinds])];

  return (
    <Sheet title={companyId ? live?.name || name || "Company" : "Add company"} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Company">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Departments" hint="Separate with commas, e.g. IT, Finance, Marketing">
          <input value={departments} onChange={(e) => setDepartments(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Status">
          <div>
            <StatusSelect label="Status" value={status} options={COMPANY_STATUSES} onChange={setStatus} />
          </div>
        </Field>
        <Field label="Notes" hint="Role you applied for, a link, who referred you, dates…">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={inputClass} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Saving…" : companyId ? "Save" : "Add company"}
          </PrimaryButton>
          {companyId &&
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
                Delete company
              </GhostButton>
            ))}
        </div>
      </form>

      <div className="mt-6 border-t border-white/10 pt-5">
        <h3 className="text-sm font-semibold">Perks</h3>
        {!companyId ? (
          <p className="mt-2 text-sm text-slate-400">Add the company first, then you can add its perks here.</p>
        ) : (
          <>
            {live && live.perks.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {live.perks.map((p) => (
                  <li
                    key={p.id}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-300/10 py-0.5 pl-3 pr-1 text-xs text-emerald-300"
                  >
                    {perkLabel(p)}
                    <button
                      onClick={() => career.removePerk(live.id, p.id)}
                      aria-label={`Remove ${perkLabel(p)}`}
                      className="rounded-full px-1.5 text-sm leading-none hover:bg-emerald-300/20"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-400">No perks saved yet.</p>
            )}
            <form onSubmit={handleAddPerk} className="mt-4 grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
              <input
                list="perk-kinds"
                placeholder="Perk, e.g. Flexi benefit"
                aria-label="Perk"
                value={perkKind}
                onChange={(e) => setPerkKind(e.target.value)}
                className={inputClass}
              />
              <datalist id="perk-kinds">
                {kindOptions.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
              <input
                placeholder="e.g. 4k"
                aria-label="How much"
                value={perkValue}
                onChange={(e) => setPerkValue(e.target.value)}
                className={inputClass}
              />
              <GhostButton type="submit" disabled={!perkKind.trim()}>
                Add perk
              </GhostButton>
            </form>
          </>
        )}
      </div>
    </Sheet>
  );
}
