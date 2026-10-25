import type { EkadContent, EkadEvent, Task } from "@/lib/api";
import type { Lang } from "@/lib/i18n";

export const STAGES = ["MERISIK", "TUNANG", "PERSIAPAN", "NIKAH", "RESEPSI", "BERTANDANG", "SELEPAS"] as const;
export const CATEGORIES = ["ADAT", "DOKUMEN", "TEMPAT", "MAKANAN", "PAKAIAN", "FOTO", "JEMPUTAN", "PENGANGKUTAN", "LAIN"] as const;
export const SIDES = ["BRIDE", "GROOM", "BOTH"] as const;
export const THEMES = ["lavender", "emerald", "ivory"] as const;

const DAY = 24 * 60 * 60 * 1000;
const locale = (lang: Lang) => (lang === "ms" ? "ms-MY" : "en-MY");

export function formatRM(value: number) {
  return new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: value % 1 ? 2 : 0 }).format(value);
}

export function formatDate(value: string | Date | null, lang: Lang, opts: Intl.DateTimeFormatOptions = {}) {
  if (!value) return "";
  const d = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return d.toLocaleDateString(locale(lang), { day: "numeric", month: "long", year: "numeric", ...opts });
}

export function formatTime(hhmm: string, lang: Lang) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(locale(lang), { hour: "numeric", minute: "2-digit" });
}

// yyyy-mm-dd in local time (for <input type="date"> and offsets).
export function toDateInput(value: string | Date | null) {
  if (!value) return "";
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// A task's own due date, or one derived from the wedding date for built-in tasks.
export function dueDateOf(task: Task, weddingDate: string | null): Date | null {
  if (task.dueDate) return new Date(task.dueDate);
  if (task.dueOffsetDays === null || !weddingDate) return null;
  const wedding = new Date(weddingDate);
  return new Date(wedding.getTime() + task.dueOffsetDays * DAY);
}

export function taskTitle(task: Task, lang: Lang) {
  return task.titles ? task.titles[lang] : task.title;
}

export function isOverdue(task: Task, weddingDate: string | null, now = new Date()) {
  const due = dueDateOf(task, weddingDate);
  if (!due || task.done) return false;
  const endOfDue = new Date(due);
  endOfDue.setHours(23, 59, 59, 999);
  return endOfDue < now;
}

// Whole days from today until the date (negative once it has passed).
export function daysUntil(date: string | Date) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - start.getTime()) / DAY);
}

// Event start as an absolute time; events are entered in Malaysian time.
export function eventStart(event: Pick<EkadEvent, "date" | "startTime">) {
  if (!event.date) return null;
  return new Date(`${event.date}T${event.startTime || "00:00"}:00+08:00`);
}

// The moment the e-kad counts down to: the first event, else the wedding date.
export function countdownTarget(content: EkadContent, weddingDate: string | null) {
  const starts = content.events.map(eventStart).filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime());
  if (starts[0]) return starts[0];
  return weddingDate ? new Date(weddingDate) : null;
}

// 012-345 6789 -> 60123456789 for wa.me links.
export function waNumber(phone: string | null | undefined) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("60")) return digits;
  if (digits.startsWith("0")) return `6${digits}`;
  return digits;
}

export function waLink(phone: string | null | undefined, text: string) {
  const n = waNumber(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export function cardUrl(slug: string, token?: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/k/${slug}${token ? `?g=${token}` : ""}`;
}

// A downloadable .ics so guests can save an event to their calendar.
export function eventIcs(event: EkadEvent, title: string) {
  const start = eventStart(event);
  if (!start) return null;
  const end = event.endTime ? new Date(`${event.date}T${event.endTime}:00+08:00`) : new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const location = [event.venue, event.address].filter(Boolean).join(", ");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Walimah//E-Kad//EN",
    "BEGIN:VEVENT",
    `UID:${event.id}@walimah`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(`${event.name || "Majlis"} – ${title}`)}`,
    location ? `LOCATION:${esc(location)}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}

export function downloadText(filename: string, text: string, type = "text/calendar") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
