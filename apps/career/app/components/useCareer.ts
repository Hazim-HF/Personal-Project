"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import * as api from "@/lib/api";
import type { Agency, CareerData, Company, JobSite, Note } from "@/lib/api";
import { byName } from "@/lib/career";

type Input<T> = Partial<Omit<T, "id" | "updatedAt" | "sortOrder" | "perks">>;

// Loads everything once per page and keeps it in step with each change.
// A 401 anywhere sends the user to sign in.
export function useCareer() {
  const router = useRouter();
  const [data, setData] = useState<CareerData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof api.ApiError && err.status === 401) {
        router.push("/login");
        return;
      }
      setError(err instanceof api.ApiError ? err.message : fallback);
    },
    [router]
  );

  const reload = useCallback(async () => {
    try {
      const fresh = await api.getCareer();
      // The database sorts capitals first ("AIG" before "Abstract API").
      fresh.companies.sort(byName);
      setData(fresh);
    } catch (err) {
      fail(err, "Couldn't load your career notes");
    }
  }, [fail]);

  useEffect(() => {
    // Initial load; reload() only sets state once the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  const patch = useCallback((fn: (d: CareerData) => CareerData) => setData((d) => (d ? fn(d) : d)), []);

  // Runs a change and returns what it saved. On failure it shows the error,
  // reloads to undo any optimistic update, and returns null.
  const run = useCallback(
    async <T>(action: () => Promise<T>, fallback: string): Promise<T | null> => {
      setError(null);
      try {
        return await action();
      } catch (err) {
        fail(err, fallback);
        reload();
        return null;
      }
    },
    [fail, reload]
  );

  return {
    data,
    error,
    setError,

    saveCompany: (id: string | null, input: Input<Company>) =>
      run(async () => {
        const { company } = id ? await api.updateCompany(id, input) : await api.createCompany(input);
        patch((d) => ({ ...d, companies: [...d.companies.filter((x) => x.id !== company.id), company].sort(byName) }));
        return company;
      }, "Couldn't save the company"),

    // Status changes show straight away, then save.
    setCompanyStatus: (id: string, status: Company["status"]) => {
      patch((d) => ({ ...d, companies: d.companies.map((c) => (c.id === id ? { ...c, status } : c)) }));
      return run(async () => {
        await api.updateCompany(id, { status });
        return true;
      }, "Couldn't change the status");
    },

    removeCompany: (id: string) =>
      run(async () => {
        await api.deleteCompany(id);
        patch((d) => ({ ...d, companies: d.companies.filter((c) => c.id !== id) }));
        return true;
      }, "Couldn't delete the company"),

    addPerk: (companyId: string, kind: string, value: string) =>
      run(async () => {
        const { perk } = await api.createPerk({ companyId, kind, value });
        patch((d) => ({
          ...d,
          companies: d.companies.map((c) => (c.id === companyId ? { ...c, perks: [...c.perks, perk] } : c)),
        }));
        return perk;
      }, "Couldn't add the perk"),

    removePerk: (companyId: string, perkId: string) =>
      run(async () => {
        await api.deletePerk(perkId);
        patch((d) => ({
          ...d,
          companies: d.companies.map((c) =>
            c.id === companyId ? { ...c, perks: c.perks.filter((p) => p.id !== perkId) } : c
          ),
        }));
        return true;
      }, "Couldn't remove the perk"),

    saveAgency: (id: string | null, input: Input<Agency>) =>
      run(async () => {
        const { agency } = id ? await api.updateAgency(id, input) : await api.createAgency(input);
        patch((d) => ({
          ...d,
          agencies: id ? d.agencies.map((a) => (a.id === id ? agency : a)) : [...d.agencies, agency],
        }));
        return agency;
      }, "Couldn't save the agency"),

    setAgencyStatus: (id: string, status: Agency["status"]) => {
      patch((d) => ({ ...d, agencies: d.agencies.map((a) => (a.id === id ? { ...a, status } : a)) }));
      return run(async () => {
        await api.updateAgency(id, { status });
        return true;
      }, "Couldn't change the status");
    },

    removeAgency: (id: string) =>
      run(async () => {
        await api.deleteAgency(id);
        patch((d) => ({ ...d, agencies: d.agencies.filter((a) => a.id !== id) }));
        return true;
      }, "Couldn't delete the agency"),

    saveSite: (id: string | null, input: Input<JobSite>) =>
      run(async () => {
        const { site } = id ? await api.updateSite(id, input) : await api.createSite(input);
        patch((d) => ({ ...d, sites: id ? d.sites.map((s) => (s.id === id ? site : s)) : [...d.sites, site] }));
        return site;
      }, "Couldn't save the site"),

    setSiteStatus: (id: string, status: JobSite["status"]) => {
      patch((d) => ({ ...d, sites: d.sites.map((s) => (s.id === id ? { ...s, status } : s)) }));
      return run(async () => {
        await api.updateSite(id, { status });
        return true;
      }, "Couldn't change the status");
    },

    removeSite: (id: string) =>
      run(async () => {
        await api.deleteSite(id);
        patch((d) => ({ ...d, sites: d.sites.filter((s) => s.id !== id) }));
        return true;
      }, "Couldn't delete the site"),

    saveNote: (id: string | null, input: Input<Note>) =>
      run(async () => {
        const { note } = id ? await api.updateNote(id, input) : await api.createNote(input);
        patch((d) => ({ ...d, notes: id ? d.notes.map((n) => (n.id === id ? note : n)) : [...d.notes, note] }));
        return note;
      }, "Couldn't save the note"),

    removeNote: (id: string) =>
      run(async () => {
        await api.deleteNote(id);
        patch((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
        return true;
      }, "Couldn't delete the note"),
  };
}

export type Career = ReturnType<typeof useCareer>;
