import type { AgencyStatus, CompanyStatus, Country, Perk, SiteStatus, TipKind } from "@/lib/api";

export type StatusOption<T extends string> = { value: T; label: string; tone: Tone };
export type Tone = "slate" | "sky" | "amber" | "emerald" | "rose";

export const COMPANY_STATUSES: StatusOption<CompanyStatus>[] = [
  { value: "NOT_APPLIED", label: "Not applied", tone: "slate" },
  { value: "APPLIED", label: "Applied", tone: "sky" },
  { value: "INTERVIEW", label: "Interview", tone: "amber" },
  { value: "OFFER", label: "Offer", tone: "emerald" },
  { value: "REJECTED", label: "Rejected", tone: "rose" },
];

export const AGENCY_STATUSES: StatusOption<AgencyStatus>[] = [
  { value: "NOT_REGISTERED", label: "Not registered", tone: "slate" },
  { value: "REGISTERED", label: "Registered", tone: "sky" },
  { value: "CONSULTANT_CALLED", label: "Consultant called", tone: "emerald" },
];

export const SITE_STATUSES: StatusOption<SiteStatus>[] = [
  { value: "NOT_CHECKED", label: "Not checked", tone: "slate" },
  { value: "ACCOUNT_MADE", label: "Account made", tone: "sky" },
  { value: "APPLIED", label: "Applied", tone: "emerald" },
];

export const COUNTRIES: { value: Country; label: string }[] = [
  { value: "MY", label: "Malaysia" },
  { value: "SG", label: "Singapore" },
];

export const TONE_CLASSES: Record<Tone, string> = {
  slate: "border-white/10 bg-white/5 text-slate-300",
  sky: "border-sky-300/30 bg-sky-300/10 text-sky-300",
  amber: "border-amber-300/30 bg-amber-300/10 text-amber-300",
  emerald: "border-emerald-300/30 bg-emerald-300/10 text-emerald-300",
  rose: "border-rose-300/30 bg-rose-300/10 text-rose-300",
};

// The Tips page's sections, in order. `id` is the section's anchor.
export const TIP_GROUPS: { kind: TipKind; id: string; label: string; blurb: string }[] = [
  { kind: "RESUME_TIP", id: "resume", label: "Resume", blurb: "What to put in your resume, and what to leave out." },
  { kind: "LINKEDIN_TIP", id: "linkedin", label: "LinkedIn", blurb: "Your headline and profile." },
  { kind: "INTERVIEW_TIP", id: "interview", label: "Interview", blurb: "Before and during an interview." },
  { kind: "NETWORKING_TIP", id: "networking", label: "Networking", blurb: "Questions for GTKY chats and coffee catch-ups." },
  { kind: "WORK_TIP", id: "work", label: "At work", blurb: "Performing well, and working well with colleagues and your boss." },
  { kind: "TIP", id: "agencies", label: "Recruitment agencies", blurb: "Getting recruiters to work for you." },
];

// Perk kinds the site already knows, offered first when adding a perk.
export const PERK_KINDS = ["Flexi benefit", "Paternity leave", "EPF employer", "At the office", "MC without MC slip"];

export const UNSORTED_PERK = "No heading yet";

// Known perk kinds first in their usual order, then any new ones, then the
// lists saved without a heading.
export function perkKindRank(kind: string) {
  if (kind === UNSORTED_PERK) return Number.MAX_SAFE_INTEGER;
  const i = PERK_KINDS.indexOf(kind);
  return i === -1 ? PERK_KINDS.length : i;
}

export const perkLabel =(p: Pick<Perk, "kind" | "value">) => (p.value ? `${p.kind}: ${p.value}` : p.kind);

// Section letter for a name: its first letter, or # for digits and symbols.
export function letterOf(name: string) {
  const first = name.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "#";
}

export const byName = <T extends { name: string }>(a: T, b: T) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

export function groupBy<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function formatDate(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}
