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

// Used by the server-rendered public e-kad page.
export const API_BASE = apiUrl();

// ---------------------------------------------------------------------------
// Auth (shared with the other apps behind the same API)

export type User = { id: string; name: string; email: string; role: "USER" | "ADMIN" };

export const getMe = () => apiFetch<{ user: User }>("/api/me");

export const login = (email: string, password: string) =>
  apiFetch<{ user: User }>("/api/login", { method: "POST", body: JSON.stringify({ email, password }) });

export const register = (name: string, email: string, password: string) =>
  apiFetch<{ user: User }>("/api/register", { method: "POST", body: JSON.stringify({ name, email, password }) });

export const logout = () => apiFetch<{ message: string }>("/api/logout", { method: "POST" });

// ---------------------------------------------------------------------------
// Wedding planner

export type Side = "BRIDE" | "GROOM" | "BOTH";
export type RsvpStatus = "PENDING" | "ATTENDING" | "DECLINED";
export type Stage = "MERISIK" | "TUNANG" | "PERSIAPAN" | "NIKAH" | "RESEPSI" | "BERTANDANG" | "SELEPAS";
export type Category = "ADAT" | "DOKUMEN" | "TEMPAT" | "MAKANAN" | "PAKAIAN" | "FOTO" | "JEMPUTAN" | "PENGANGKUTAN" | "LAIN";
export type Theme = "lavender" | "emerald" | "ivory";

export type Task = {
  id: string;
  templateKey: string | null;
  titles: { ms: string; en: string } | null;
  title: string;
  stage: Stage;
  category: Category;
  dueOffsetDays: number | null;
  dueDate: string | null;
  assignee: Side | null;
  done: boolean;
  doneAt: string | null;
  cost: number | null;
  paid: number;
  notes: string | null;
  sortOrder: number;
};

export type Guest = {
  id: string;
  name: string;
  phone: string | null;
  side: Side;
  group: string | null;
  pax: number;
  rsvpStatus: RsvpStatus;
  rsvpPax: number | null;
  rsvpNote: string | null;
  rsvpAt: string | null;
  source: "MANUAL" | "EKAD";
  inviteToken: string;
  createdAt: string;
};

export type EkadEvent = {
  id: string;
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  address: string;
  mapsUrl: string;
  wazeUrl: string;
};

export type EkadContent = {
  title: string;
  opening: string;
  hosts: string;
  invitationText: string;
  closing: string;
  dressCode: string;
  musicUrl: string;
  events: EkadEvent[];
  contacts: { name: string; phone: string; role: string }[];
  salamKaut: { enabled: boolean; bankName: string; accountName: string; accountNumber: string; qrImageUrl: string };
  rsvp: { enabled: boolean; deadline: string; maxPax: number };
  wishesEnabled: boolean;
  giftsEnabled: boolean;
};

export type Card = {
  id: string;
  slug: string;
  status: "DRAFT" | "PUBLISHED";
  theme: Theme;
  content: EkadContent;
  publishedAt: string | null;
  updatedAt: string;
};

export type Wish = { id: string; guestName: string; message: string; hidden?: boolean; createdAt: string };
export type Gift = { id: string; name: string; link: string | null; note: string | null; claimedBy?: string | null; claimed?: boolean };

export type NoteCategory = "NIKAH" | "KONTAK" | "DOKUMEN" | "KEWANGAN" | "IDEA" | "LAIN";

// Private information about the marriage ("Maklumat"); never shown on the e-kad.
export type Note = {
  id: string;
  category: NoteCategory;
  title: string;
  body: string;
  link: string | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Wedding = {
  id: string;
  brideName: string;
  groomName: string;
  weddingDate: string | null;
  budget: number;
  tasks: Task[];
  guests: Guest[];
  card: Card | null;
  wishes: Wish[];
  gifts: Gift[];
  notes: Note[];
};

export const getWedding = () => apiFetch<{ wedding: Wedding | null }>("/api/wedding");

export const createWedding = (input: {
  brideName: string;
  groomName: string;
  weddingDate?: string;
  budget?: number;
  includeTemplates: boolean;
}) => apiFetch<{ wedding: Wedding }>("/api/wedding", { method: "POST", body: JSON.stringify(input) });

export const updateWedding = (
  input: Partial<{ brideName: string; groomName: string; weddingDate: string | null; budget: number }>
) => apiFetch<{ wedding: Wedding }>("/api/wedding", { method: "PUT", body: JSON.stringify(input) });

export const deleteWedding = () => apiFetch<{ message: string }>("/api/wedding", { method: "DELETE" });

export const restoreTemplates = () =>
  apiFetch<{ added: number; wedding: Wedding }>("/api/wedding/templates", { method: "POST" });

export type TaskInput = Partial<
  Pick<Task, "title" | "stage" | "category" | "dueDate" | "assignee" | "cost" | "paid" | "notes" | "done">
>;

export const createTask = (input: TaskInput) =>
  apiFetch<{ task: Task }>("/api/wedding/tasks", { method: "POST", body: JSON.stringify(input) });
export const updateTask = (id: string, input: TaskInput) =>
  apiFetch<{ task: Task }>(`/api/wedding/tasks/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteTask = (id: string) => apiFetch<{ message: string }>(`/api/wedding/tasks/${id}`, { method: "DELETE" });

export type GuestInput = Partial<
  Pick<Guest, "name" | "phone" | "side" | "group" | "pax" | "rsvpStatus" | "rsvpPax" | "rsvpNote">
>;

export const createGuest = (input: GuestInput) =>
  apiFetch<{ guest: Guest }>("/api/wedding/guests", { method: "POST", body: JSON.stringify(input) });
export const importGuests = (guests: GuestInput[], side: Side) =>
  apiFetch<{ imported: number; skipped: number }>("/api/wedding/guests/import", {
    method: "POST",
    body: JSON.stringify({ guests, side }),
  });
export const updateGuest = (id: string, input: GuestInput) =>
  apiFetch<{ guest: Guest }>(`/api/wedding/guests/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteGuest = (id: string) => apiFetch<{ message: string }>(`/api/wedding/guests/${id}`, { method: "DELETE" });

export const updateCard = (input: Partial<{ slug: string; theme: Theme; status: Card["status"]; content: EkadContent }>) =>
  apiFetch<{ card: Card }>("/api/wedding/card", { method: "PUT", body: JSON.stringify(input) });

export const setWishHidden = (id: string, hidden: boolean) =>
  apiFetch<{ message: string }>(`/api/wedding/wishes/${id}`, { method: "PATCH", body: JSON.stringify({ hidden }) });
export const deleteWish = (id: string) => apiFetch<{ message: string }>(`/api/wedding/wishes/${id}`, { method: "DELETE" });

export const createGift = (input: { name: string; link?: string; note?: string }) =>
  apiFetch<{ gift: Gift }>("/api/wedding/gifts", { method: "POST", body: JSON.stringify(input) });
export const unclaimGift = (id: string) =>
  apiFetch<{ message: string }>(`/api/wedding/gifts/${id}`, { method: "PATCH", body: JSON.stringify({ claimedBy: null }) });
export const deleteGift = (id: string) => apiFetch<{ message: string }>(`/api/wedding/gifts/${id}`, { method: "DELETE" });

export type NoteInput = Partial<Pick<Note, "category" | "title" | "body" | "link" | "pinned">>;

export const createNote = (input: NoteInput) =>
  apiFetch<{ note: Note }>("/api/wedding/notes", { method: "POST", body: JSON.stringify(input) });
export const updateNote = (id: string, input: NoteInput) =>
  apiFetch<{ note: Note }>(`/api/wedding/notes/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteNote = (id: string) => apiFetch<{ message: string }>(`/api/wedding/notes/${id}`, { method: "DELETE" });

// ---------------------------------------------------------------------------
// Taaruf notebook (private: never shown on the e-kad)

export type TaarufPriority = "WAJIB" | "PENTING" | "BONUS";
export type TaarufTiming = "AWAL" | "PERTENGAHAN" | "SEBELUM_RISIK";
export type SelfStatus = "READY" | "WORK" | "UNSURE";
export type AnswerStatus = "ASKED" | "MATCH" | "DISCUSS" | "RED_FLAG";
export type TaarufNoteKind = "NOTE" | "CHECKLIST" | "AFTER_NIKAH";
export type Verdict = "YES" | "NO";

export type TaarufQuestion = {
  id: string;
  text: string;
  category: string;
  priority: TaarufPriority;
  timing: TaarufTiming;
  notRecommended: boolean;
  selfStatus: SelfStatus | null;
  selfAnswer: string;
  selfPlan: string;
  sortOrder: number;
};

export type TaarufCandidate = {
  id: string;
  name: string;
  note: string;
  // Verdict per checklist criterion (a CHECKLIST note's id).
  checklist: Record<string, Verdict>;
  sortOrder: number;
};

export type TaarufAnswer = {
  id: string;
  questionId: string;
  candidateId: string;
  status: AnswerStatus;
  answer: string;
  note: string;
  askedAt: string | null;
  updatedAt: string;
};

export type TaarufNote = {
  id: string;
  kind: TaarufNoteKind;
  title: string;
  body: string;
  source: string | null;
  noteDate: string | null;
  sortOrder: number;
  updatedAt: string;
};

export type Taaruf = {
  questions: TaarufQuestion[];
  candidates: TaarufCandidate[];
  answers: TaarufAnswer[];
  notes: TaarufNote[];
};

export const getTaaruf = () => apiFetch<Taaruf>("/api/wedding/taaruf");

export type TaarufQuestionInput = Partial<Omit<TaarufQuestion, "id" | "sortOrder">>;

export const createTaarufQuestion = (input: TaarufQuestionInput) =>
  apiFetch<{ question: TaarufQuestion }>("/api/wedding/taaruf/questions", { method: "POST", body: JSON.stringify(input) });
export const updateTaarufQuestion = (id: string, input: TaarufQuestionInput) =>
  apiFetch<{ question: TaarufQuestion }>(`/api/wedding/taaruf/questions/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteTaarufQuestion = (id: string) =>
  apiFetch<{ message: string }>(`/api/wedding/taaruf/questions/${id}`, { method: "DELETE" });

export type TaarufCandidateInput = Partial<Pick<TaarufCandidate, "name" | "note" | "checklist">>;

export const createTaarufCandidate = (input: TaarufCandidateInput) =>
  apiFetch<{ candidate: TaarufCandidate }>("/api/wedding/taaruf/candidates", { method: "POST", body: JSON.stringify(input) });
export const updateTaarufCandidate = (id: string, input: TaarufCandidateInput) =>
  apiFetch<{ candidate: TaarufCandidate }>(`/api/wedding/taaruf/candidates/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteTaarufCandidate = (id: string) =>
  apiFetch<{ message: string }>(`/api/wedding/taaruf/candidates/${id}`, { method: "DELETE" });

// status null clears what was recorded for that question and candidate.
export const saveTaarufAnswer = (
  input: { questionId: string; candidateId: string; status?: AnswerStatus | null } & Partial<
    Pick<TaarufAnswer, "answer" | "note" | "askedAt">
  >
) => apiFetch<{ answer: TaarufAnswer | null }>("/api/wedding/taaruf/answers", { method: "PUT", body: JSON.stringify(input) });

export type TaarufNoteInput = Partial<Pick<TaarufNote, "kind" | "title" | "body" | "source" | "noteDate">>;

export const createTaarufNote = (input: TaarufNoteInput) =>
  apiFetch<{ note: TaarufNote }>("/api/wedding/taaruf/notes", { method: "POST", body: JSON.stringify(input) });
export const updateTaarufNote = (id: string, input: TaarufNoteInput) =>
  apiFetch<{ note: TaarufNote }>(`/api/wedding/taaruf/notes/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteTaarufNote = (id: string) =>
  apiFetch<{ message: string }>(`/api/wedding/taaruf/notes/${id}`, { method: "DELETE" });

// ---------------------------------------------------------------------------
// Public e-kad (no login)

export type PublicCard = {
  card: { slug: string; theme: Theme; content: EkadContent };
  couple: { brideName: string; groomName: string; weddingDate: string | null };
  wishes: Wish[];
  gifts: Gift[];
  guest: { name: string; pax: number; rsvpStatus: RsvpStatus; rsvpPax: number | null } | null;
  rsvpOpen: boolean;
};

export const submitRsvp = (
  slug: string,
  input: {
    name?: string;
    phone?: string;
    status: "ATTENDING" | "DECLINED";
    pax?: number;
    note?: string;
    token?: string;
    website?: string;
  }
) => apiFetch<{ ok: true; name: string }>(`/api/public/kad/${slug}/rsvp`, { method: "POST", body: JSON.stringify(input) });

export const submitWish = (slug: string, input: { name: string; message: string; website?: string }) =>
  apiFetch<{ wish: Wish }>(`/api/public/kad/${slug}/wishes`, { method: "POST", body: JSON.stringify(input) });

export const claimGift = (slug: string, giftId: string, name: string) =>
  apiFetch<{ ok: true }>(`/api/public/kad/${slug}/gifts/${giftId}/claim`, {
    method: "POST",
    body: JSON.stringify({ name }),
  });
