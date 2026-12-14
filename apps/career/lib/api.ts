// NEXT_PUBLIC_API_URL is baked in when the site is built. If a deploy is ever
// built without it, the live site still uses the hosted API rather than
// localhost (nothing there on a visitor's device or on Vercel's servers):
// in the browser on a *.hazimfitri.com address, and on the server in
// Vercel's production deployment.
function apiUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  const live =
    typeof window === "undefined"
      ? process.env.VERCEL_ENV === "production"
      : /(^|\.)hazimfitri\.com$/.test(window.location.hostname);
  return live ? "https://api.hazimfitri.com" : "http://localhost:5000";
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiUrl()}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(body.message || "Something went wrong", res.status);
  }

  return body as T;
}

export type User = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
};

export function getMe() {
  return apiFetch<{ user: User }>("/api/me");
}

export function login(email: string, password: string) {
  return apiFetch<{ user: User }>("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function forgotPassword(email: string) {
  return apiFetch<{ message: string }>("/api/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(token: string, password: string) {
  return apiFetch<{ message: string }>("/api/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

export function logout() {
  return apiFetch<{ message: string }>("/api/logout", { method: "POST" });
}

// ---------------------------------------------------------------------------
// Career

export type CompanyStatus = "NOT_APPLIED" | "APPLIED" | "INTERVIEW" | "OFFER" | "REJECTED";
export type AgencyStatus = "NOT_REGISTERED" | "REGISTERED" | "CONSULTANT_CALLED";
export type SiteStatus = "NOT_CHECKED" | "ACCOUNT_MADE" | "APPLIED";
export type Country = "MY" | "SG";
export type TipKind = "TIP" | "RESUME_TIP" | "INTERVIEW_TIP" | "NETWORKING_TIP" | "LINKEDIN_TIP" | "WORK_TIP";
export type NoteKind = "ONE_TO_ONE" | "SESSION" | "IDEA" | TipKind;

export type Perk = { id: string; companyId: string; kind: string; value: string };

export type Company = {
  id: string;
  name: string;
  departments: string;
  status: CompanyStatus;
  notes: string;
  perks: Perk[];
  updatedAt: string;
};

export type Agency = {
  id: string;
  name: string;
  country: Country;
  status: AgencyStatus;
  consultant: string;
  notes: string;
  sortOrder: number;
  updatedAt: string;
};

export type JobSite = {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  status: SiteStatus;
  notes: string;
  sortOrder: number;
  updatedAt: string;
};

export type Note = {
  id: string;
  kind: NoteKind;
  title: string;
  body: string;
  noteDate: string | null;
  sortOrder: number;
  updatedAt: string;
};

export type CareerData = {
  companies: Company[];
  agencies: Agency[];
  sites: JobSite[];
  notes: Note[];
};

export function getCareer() {
  return apiFetch<CareerData>("/api/career");
}

type CompanyInput = Partial<Pick<Company, "name" | "departments" | "status" | "notes">>;
type AgencyInput = Partial<Pick<Agency, "name" | "country" | "status" | "consultant" | "notes">>;
type SiteInput = Partial<Pick<JobSite, "name" | "url" | "description" | "category" | "status" | "notes">>;
type NoteInput = Partial<Pick<Note, "kind" | "title" | "body" | "noteDate">>;

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const createCompany = (input: CompanyInput) =>
  apiFetch<{ company: Company }>("/api/career/companies", send("POST", input));
export const updateCompany = (id: string, input: CompanyInput) =>
  apiFetch<{ company: Company }>(`/api/career/companies/${id}`, send("PATCH", input));
export const deleteCompany = (id: string) => apiFetch<{ message: string }>(`/api/career/companies/${id}`, send("DELETE"));

export const createPerk = (input: { companyId: string; kind: string; value: string }) =>
  apiFetch<{ perk: Perk }>("/api/career/perks", send("POST", input));
export const deletePerk = (id: string) => apiFetch<{ message: string }>(`/api/career/perks/${id}`, send("DELETE"));

export const createAgency = (input: AgencyInput) =>
  apiFetch<{ agency: Agency }>("/api/career/agencies", send("POST", input));
export const updateAgency = (id: string, input: AgencyInput) =>
  apiFetch<{ agency: Agency }>(`/api/career/agencies/${id}`, send("PATCH", input));
export const deleteAgency = (id: string) => apiFetch<{ message: string }>(`/api/career/agencies/${id}`, send("DELETE"));

export const createSite = (input: SiteInput) => apiFetch<{ site: JobSite }>("/api/career/sites", send("POST", input));
export const updateSite = (id: string, input: SiteInput) =>
  apiFetch<{ site: JobSite }>(`/api/career/sites/${id}`, send("PATCH", input));
export const deleteSite = (id: string) => apiFetch<{ message: string }>(`/api/career/sites/${id}`, send("DELETE"));

export const createNote = (input: NoteInput) => apiFetch<{ note: Note }>("/api/career/notes", send("POST", input));
export const updateNote = (id: string, input: NoteInput) =>
  apiFetch<{ note: Note }>(`/api/career/notes/${id}`, send("PATCH", input));
export const deleteNote = (id: string) => apiFetch<{ message: string }>(`/api/career/notes/${id}`, send("DELETE"));
