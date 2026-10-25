const crypto = require("crypto");

// The e-kad's editable content. Everything a guest sees comes through
// cleanContent(), so text is length-capped, links are http(s) only (no
// javascript: URLs) and dates/times are well-formed.

const THEMES = ["lavender", "emerald", "ivory"];

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const bool = (value, fallback) => (typeof value === "boolean" ? value : fallback);
const isDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isTime = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

function url(value) {
  const s = str(value, 500);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

const phone = (value) => str(value, 20).replace(/[^\d+]/g, "");

function cleanEvent(e) {
  return {
    id: str(e.id, 40) || crypto.randomUUID(),
    name: str(e.name, 80),
    date: isDate(e.date) ? e.date : "",
    startTime: isTime(e.startTime) ? e.startTime : "",
    endTime: isTime(e.endTime) ? e.endTime : "",
    venue: str(e.venue, 120),
    address: str(e.address, 300),
    mapsUrl: url(e.mapsUrl),
    wazeUrl: url(e.wazeUrl),
  };
}

function cleanContent(input = {}) {
  const rsvp = input.rsvp || {};
  const salamKaut = input.salamKaut || {};
  const maxPax = Number.parseInt(rsvp.maxPax, 10);

  return {
    title: str(input.title, 80),
    opening: str(input.opening, 120),
    hosts: str(input.hosts, 300),
    invitationText: str(input.invitationText, 1500),
    closing: str(input.closing, 600),
    dressCode: str(input.dressCode, 120),
    musicUrl: url(input.musicUrl),
    events: (Array.isArray(input.events) ? input.events : []).slice(0, 6).map(cleanEvent),
    contacts: (Array.isArray(input.contacts) ? input.contacts : [])
      .slice(0, 6)
      .map((c) => ({ name: str(c.name, 60), phone: phone(c.phone), role: str(c.role, 40) }))
      .filter((c) => c.name || c.phone),
    salamKaut: {
      enabled: bool(salamKaut.enabled, false),
      bankName: str(salamKaut.bankName, 60),
      accountName: str(salamKaut.accountName, 80),
      accountNumber: str(salamKaut.accountNumber, 30).replace(/[^\d\s-]/g, ""),
      qrImageUrl: url(salamKaut.qrImageUrl),
    },
    rsvp: {
      enabled: bool(rsvp.enabled, true),
      deadline: isDate(rsvp.deadline) ? rsvp.deadline : "",
      maxPax: Number.isFinite(maxPax) ? Math.min(Math.max(maxPax, 1), 20) : 5,
    },
    wishesEnabled: bool(input.wishesEnabled, true),
    giftsEnabled: bool(input.giftsEnabled, false),
  };
}

function dateOnly(date) {
  return date ? new Date(date).toISOString().slice(0, 10) : "";
}

// A sensible starting card (in Malay, as most e-kad are) for a new wedding.
function defaultContent(wedding) {
  return cleanContent({
    title: "Walimatul Urus",
    opening: "Bismillahirrahmanirrahim",
    hosts: "",
    invitationText:
      "Dengan penuh kesyukuran ke hadrat Ilahi, kami dengan segala hormatnya mempersilakan Dato' / Datin / Tuan / Puan / Encik / Cik seisi keluarga ke majlis perkahwinan anakanda kami",
    closing: "Semoga kehadiran dan doa restu anda menyerikan lagi majlis kami.",
    events: [
      { name: "Majlis Resepsi", date: dateOnly(wedding.weddingDate), startTime: "11:00", endTime: "16:00", venue: "", address: "" },
    ],
    rsvp: { enabled: true, maxPax: 5 },
    wishesEnabled: true,
    giftsEnabled: false,
  });
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40)
    .replace(/^-|-$/g, "");
}

const isValidSlug = (slug) => /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug);

// The RSVP form is open while enabled and until the end of its deadline day.
function rsvpOpen(content, now = new Date()) {
  if (!content.rsvp?.enabled) return false;
  if (!content.rsvp.deadline) return true;
  return now <= new Date(`${content.rsvp.deadline}T23:59:59+08:00`);
}

module.exports = { THEMES, cleanContent, defaultContent, slugify, isValidSlug, rsvpOpen };
