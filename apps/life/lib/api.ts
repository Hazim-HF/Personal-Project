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
// Life. Calendar days are "YYYY-MM-DD" strings.

export type TargetStatus = "ACTIVE" | "DONE" | "DROPPED";
export type DoaKind = "DOA" | "HAJAT";
export type Priority = "HIGH" | "MEDIUM" | "LOW";
export type WishStatus = "WANTED" | "SAVING" | "BOUGHT" | "DROPPED";

export type Habit = { id: string; targetId: string; name: string; sortOrder: number };

export type Target = {
  id: string;
  title: string;
  why: string;
  startDate: string;
  endDate: string | null;
  status: TargetStatus;
  notes: string;
  sortOrder: number;
  habits: Habit[];
  updatedAt: string;
};

export type Checkin = { habitId: string; day: string };
export type WeekNote = { targetId: string; weekStart: string; note: string };

export type Doa = {
  id: string;
  kind: DoaKind;
  title: string;
  arabic: string;
  rumi: string;
  meaning: string;
  source: string;
  category: string;
  favourite: boolean;
  answeredAt: string | null;
  sortOrder: number;
  updatedAt: string;
};

export type Wish = {
  id: string;
  name: string;
  why: string;
  price: number | null;
  priority: Priority;
  status: WishStatus;
  url: string;
  boughtAt: string | null;
  paid: number | null;
  review: string;
  sortOrder: number;
  updatedAt: string;
};

export type BucketItem = {
  id: string;
  title: string;
  category: string;
  notes: string;
  doneAt: string | null;
  sortOrder: number;
  updatedAt: string;
};

export type Note = {
  id: string;
  title: string;
  body: string;
  tag: string;
  pinned: boolean;
  sortOrder: number;
  updatedAt: string;
};

export type HealthProfile = { targetWeight: number | null; heightCm: number | null; birthDate: string | null };
export type Weight = { id: string; day: string; weight: number; notes: string };
export type FitnessTest = {
  id: string;
  day: string;
  pushUps: number | null;
  sitUps: number | null;
  runSeconds: number | null;
  notes: string;
};

export type LifeData = {
  targets: Target[];
  checkins: Checkin[];
  weekNotes: WeekNote[];
  doas: Doa[];
  wishes: Wish[];
  bucket: BucketItem[];
  notes: Note[];
  health: { profile: HealthProfile; weights: Weight[]; tests: FitnessTest[] };
};

export function getLife() {
  return apiFetch<LifeData>("/api/life");
}

type Editable<T> = Partial<Omit<T, "id" | "updatedAt" | "sortOrder">>;
export type TargetInput = Editable<Omit<Target, "habits">> & { habits?: string[] };
export type DoaInput = Editable<Doa>;
export type WishInput = Editable<Wish>;
export type BucketInput = Editable<BucketItem>;
export type NoteInput = Editable<Note>;

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

type Deleted = { message: string };

export const createTarget = (input: TargetInput) => apiFetch<{ target: Target }>("/api/life/targets", send("POST", input));
export const updateTarget = (id: string, input: TargetInput) =>
  apiFetch<{ target: Target }>(`/api/life/targets/${id}`, send("PATCH", input));
export const deleteTarget = (id: string) => apiFetch<Deleted>(`/api/life/targets/${id}`, send("DELETE"));

export const createHabit = (targetId: string, name: string) =>
  apiFetch<{ habit: Habit }>("/api/life/habits", send("POST", { targetId, name }));
export const updateHabit = (id: string, input: { name?: string; sortOrder?: number }) =>
  apiFetch<{ habit: Habit }>(`/api/life/habits/${id}`, send("PATCH", input));
export const deleteHabit = (id: string) => apiFetch<Deleted>(`/api/life/habits/${id}`, send("DELETE"));

export const setCheckin = (habitId: string, day: string, done: boolean) =>
  apiFetch<Checkin & { done: boolean }>("/api/life/checkins", send("PUT", { habitId, day, done }));
export const setWeekNote = (targetId: string, weekStart: string, note: string) =>
  apiFetch<WeekNote>("/api/life/week-notes", send("PUT", { targetId, weekStart, note }));

export const createDoa = (input: DoaInput) => apiFetch<{ doa: Doa }>("/api/life/doas", send("POST", input));
export const updateDoa = (id: string, input: DoaInput) => apiFetch<{ doa: Doa }>(`/api/life/doas/${id}`, send("PATCH", input));
export const deleteDoa = (id: string) => apiFetch<Deleted>(`/api/life/doas/${id}`, send("DELETE"));

export const createWish = (input: WishInput) => apiFetch<{ wish: Wish }>("/api/life/wishes", send("POST", input));
export const updateWish = (id: string, input: WishInput) =>
  apiFetch<{ wish: Wish }>(`/api/life/wishes/${id}`, send("PATCH", input));
export const deleteWish = (id: string) => apiFetch<Deleted>(`/api/life/wishes/${id}`, send("DELETE"));

export const createBucketItem = (input: BucketInput) =>
  apiFetch<{ item: BucketItem }>("/api/life/bucket", send("POST", input));
export const updateBucketItem = (id: string, input: BucketInput) =>
  apiFetch<{ item: BucketItem }>(`/api/life/bucket/${id}`, send("PATCH", input));
export const deleteBucketItem = (id: string) => apiFetch<Deleted>(`/api/life/bucket/${id}`, send("DELETE"));

export const createNote = (input: NoteInput) => apiFetch<{ note: Note }>("/api/life/notes", send("POST", input));
export const updateNote = (id: string, input: NoteInput) =>
  apiFetch<{ note: Note }>(`/api/life/notes/${id}`, send("PATCH", input));
export const deleteNote = (id: string) => apiFetch<Deleted>(`/api/life/notes/${id}`, send("DELETE"));

export const setHealthProfile = (input: Partial<HealthProfile>) =>
  apiFetch<{ profile: HealthProfile }>("/api/life/health", send("PUT", input));
export const saveWeight = (input: { day: string; weight: number; notes?: string }) =>
  apiFetch<{ weight: Weight }>("/api/life/weights", send("PUT", input));
export const deleteWeight = (id: string) => apiFetch<Deleted>(`/api/life/weights/${id}`, send("DELETE"));

export type FitnessTestInput = Partial<Omit<FitnessTest, "id">>;
export const createFitnessTest = (input: FitnessTestInput) =>
  apiFetch<{ test: FitnessTest }>("/api/life/fitness-tests", send("POST", input));
export const updateFitnessTest = (id: string, input: FitnessTestInput) =>
  apiFetch<{ test: FitnessTest }>(`/api/life/fitness-tests/${id}`, send("PATCH", input));
export const deleteFitnessTest = (id: string) => apiFetch<Deleted>(`/api/life/fitness-tests/${id}`, send("DELETE"));
