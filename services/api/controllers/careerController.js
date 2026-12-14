const prisma = require("../prisma/client");

// Career notes: companies to apply to and their perks, recruitment agencies,
// remote job sites, and one-to-one prep. Everything belongs to one user and
// is only ever read or changed through that user's session.

const COMPANY_STATUSES = ["NOT_APPLIED", "APPLIED", "INTERVIEW", "OFFER", "REJECTED"];
const AGENCY_STATUSES = ["NOT_REGISTERED", "REGISTERED", "CONSULTANT_CALLED"];
const COUNTRIES = ["MY", "SG"];
const SITE_STATUSES = ["NOT_CHECKED", "ACCOUNT_MADE", "APPLIED"];
const NOTE_KINDS = [
  "ONE_TO_ONE",
  "SESSION",
  "TIP",
  "RESUME_TIP",
  "INTERVIEW_TIP",
  "NETWORKING_TIP",
  "LINKEDIN_TIP",
  "WORK_TIP",
  "IDEA",
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

function dateOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// Only http(s) links are kept, so a saved URL can't run script when clicked.
function safeUrl(value) {
  const raw = str(value, 500);
  if (!raw) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const serializePerk = (p) => ({ id: p.id, companyId: p.companyId, kind: p.kind, value: p.value });

const serializeCompany = (c) => ({
  id: c.id,
  name: c.name,
  departments: c.departments,
  status: c.status,
  notes: c.notes,
  perks: (c.perks || []).map(serializePerk),
  updatedAt: c.updatedAt,
});

const serializeAgency = (a) => ({
  id: a.id,
  name: a.name,
  country: a.country,
  status: a.status,
  consultant: a.consultant,
  notes: a.notes,
  sortOrder: a.sortOrder,
  updatedAt: a.updatedAt,
});

const serializeSite = (s) => ({
  id: s.id,
  name: s.name,
  url: s.url,
  description: s.description,
  category: s.category,
  status: s.status,
  notes: s.notes,
  sortOrder: s.sortOrder,
  updatedAt: s.updatedAt,
});

const serializeNote = (n) => ({
  id: n.id,
  kind: n.kind,
  title: n.title,
  body: n.body,
  noteDate: n.noteDate,
  sortOrder: n.sortOrder,
  updatedAt: n.updatedAt,
});

const PERKS_ORDER = { orderBy: { createdAt: "asc" } };
const BY_SORT = [{ sortOrder: "asc" }, { createdAt: "asc" }];

async function nextSortOrder(model, userId) {
  const last = await prisma[model].aggregate({ where: { userId }, _max: { sortOrder: true } });
  return (last._max.sortOrder ?? 0) + 1;
}

// Finds one of the user's own rows, or answers 404 and returns null.
async function findOwned(res, model, id, userId, label) {
  const row = UUID_RE.test(id) ? await prisma[model].findFirst({ where: { id, userId } }) : null;
  if (!row) res.status(404).json({ message: `${label} not found` });
  return row;
}

function oneOf(body, key, allowed, data, { required }) {
  if (body[key] === undefined && !required) return null;
  if (!allowed.includes(body[key])) return `${key} must be one of ${allowed.join(", ")}`;
  data[key] = body[key];
  return null;
}

// ---------------------------------------------------------------------------
// Everything for the site in one call: a few hundred small rows at most.

async function getCareer(req, res) {
  const userId = req.user.id;
  const [companies, agencies, sites, notes] = await Promise.all([
    prisma.careerCompany.findMany({ where: { userId }, include: { perks: PERKS_ORDER }, orderBy: { name: "asc" } }),
    prisma.careerAgency.findMany({ where: { userId }, orderBy: BY_SORT }),
    prisma.careerJobSite.findMany({ where: { userId }, orderBy: BY_SORT }),
    prisma.careerNote.findMany({ where: { userId }, orderBy: BY_SORT }),
  ]);
  res.json({
    companies: companies.map(serializeCompany),
    agencies: agencies.map(serializeAgency),
    sites: sites.map(serializeSite),
    notes: notes.map(serializeNote),
  });
}

// ---------------------------------------------------------------------------
// Companies

function companyFields(body, { partial }) {
  const data = {};
  if (body.name !== undefined || !partial) {
    data.name = str(body.name, 120);
    if (!data.name) return { error: "name is required" };
  }
  if (body.departments !== undefined) data.departments = str(body.departments, 500);
  if (body.notes !== undefined) data.notes = text(body.notes, 5000);
  const error = oneOf(body, "status", COMPANY_STATUSES, data, { required: false });
  return error ? { error } : { data };
}

async function createCompany(req, res) {
  const { data, error } = companyFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const company = await prisma.careerCompany.create({
    data: { ...data, userId: req.user.id },
    include: { perks: PERKS_ORDER },
  });
  res.status(201).json({ company: serializeCompany(company) });
}

async function updateCompany(req, res) {
  const existing = await findOwned(res, "careerCompany", req.params.id, req.user.id, "Company");
  if (!existing) return;
  const { data, error } = companyFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const company = await prisma.careerCompany.update({
    where: { id: existing.id },
    data,
    include: { perks: PERKS_ORDER },
  });
  res.json({ company: serializeCompany(company) });
}

async function deleteCompany(req, res) {
  const existing = await findOwned(res, "careerCompany", req.params.id, req.user.id, "Company");
  if (!existing) return;
  await prisma.careerCompany.delete({ where: { id: existing.id } });
  res.json({ message: "Company deleted" });
}

// ---------------------------------------------------------------------------
// Perks (always belong to one of the user's companies)

function perkFields(body, { partial }) {
  const data = {};
  if (body.kind !== undefined || !partial) {
    data.kind = str(body.kind, 80);
    if (!data.kind) return { error: "kind is required" };
  }
  if (body.value !== undefined) data.value = str(body.value, 120);
  return { data };
}

async function findOwnedPerk(res, id, userId) {
  const perk = UUID_RE.test(id)
    ? await prisma.careerPerk.findFirst({ where: { id, company: { userId } } })
    : null;
  if (!perk) res.status(404).json({ message: "Perk not found" });
  return perk;
}

async function createPerk(req, res) {
  const companyId = typeof req.body.companyId === "string" ? req.body.companyId : "";
  const company = await findOwned(res, "careerCompany", companyId, req.user.id, "Company");
  if (!company) return;
  const { data, error } = perkFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const perk = await prisma.careerPerk.create({ data: { ...data, companyId: company.id } });
  res.status(201).json({ perk: serializePerk(perk) });
}

async function updatePerk(req, res) {
  const existing = await findOwnedPerk(res, req.params.id, req.user.id);
  if (!existing) return;
  const { data, error } = perkFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const perk = await prisma.careerPerk.update({ where: { id: existing.id }, data });
  res.json({ perk: serializePerk(perk) });
}

async function deletePerk(req, res) {
  const existing = await findOwnedPerk(res, req.params.id, req.user.id);
  if (!existing) return;
  await prisma.careerPerk.delete({ where: { id: existing.id } });
  res.json({ message: "Perk deleted" });
}

// ---------------------------------------------------------------------------
// Recruitment agencies

function agencyFields(body, { partial }) {
  const data = {};
  if (body.name !== undefined || !partial) {
    data.name = str(body.name, 120);
    if (!data.name) return { error: "name is required" };
  }
  if (body.consultant !== undefined) data.consultant = str(body.consultant, 120);
  if (body.notes !== undefined) data.notes = text(body.notes, 5000);
  const error =
    oneOf(body, "country", COUNTRIES, data, { required: !partial }) ||
    oneOf(body, "status", AGENCY_STATUSES, data, { required: false });
  return error ? { error } : { data };
}

async function createAgency(req, res) {
  const { data, error } = agencyFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const agency = await prisma.careerAgency.create({
    data: { ...data, userId: req.user.id, sortOrder: await nextSortOrder("careerAgency", req.user.id) },
  });
  res.status(201).json({ agency: serializeAgency(agency) });
}

async function updateAgency(req, res) {
  const existing = await findOwned(res, "careerAgency", req.params.id, req.user.id, "Agency");
  if (!existing) return;
  const { data, error } = agencyFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const agency = await prisma.careerAgency.update({ where: { id: existing.id }, data });
  res.json({ agency: serializeAgency(agency) });
}

async function deleteAgency(req, res) {
  const existing = await findOwned(res, "careerAgency", req.params.id, req.user.id, "Agency");
  if (!existing) return;
  await prisma.careerAgency.delete({ where: { id: existing.id } });
  res.json({ message: "Agency deleted" });
}

// ---------------------------------------------------------------------------
// Job sites

function siteFields(body, { partial }) {
  const data = {};
  if (body.name !== undefined || !partial) {
    data.name = str(body.name, 120);
    if (!data.name) return { error: "name is required" };
  }
  if (body.category !== undefined || !partial) {
    data.category = str(body.category, 80);
    if (!data.category) return { error: "category is required" };
  }
  if (body.url !== undefined) {
    const url = safeUrl(body.url);
    if (url === null) return { error: "url must be a web address" };
    data.url = url;
  }
  if (body.description !== undefined) data.description = text(body.description, 2000);
  if (body.notes !== undefined) data.notes = text(body.notes, 5000);
  const error = oneOf(body, "status", SITE_STATUSES, data, { required: false });
  return error ? { error } : { data };
}

async function createSite(req, res) {
  const { data, error } = siteFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const site = await prisma.careerJobSite.create({
    data: { ...data, userId: req.user.id, sortOrder: await nextSortOrder("careerJobSite", req.user.id) },
  });
  res.status(201).json({ site: serializeSite(site) });
}

async function updateSite(req, res) {
  const existing = await findOwned(res, "careerJobSite", req.params.id, req.user.id, "Site");
  if (!existing) return;
  const { data, error } = siteFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const site = await prisma.careerJobSite.update({ where: { id: existing.id }, data });
  res.json({ site: serializeSite(site) });
}

async function deleteSite(req, res) {
  const existing = await findOwned(res, "careerJobSite", req.params.id, req.user.id, "Site");
  if (!existing) return;
  await prisma.careerJobSite.delete({ where: { id: existing.id } });
  res.json({ message: "Site deleted" });
}

// ---------------------------------------------------------------------------
// Notes: one-to-one questions, session notes, tips (agency, resume, interview,
// networking, LinkedIn, work) and ideas for the site

function noteFields(body, { partial }) {
  const data = {};
  const error = oneOf(body, "kind", NOTE_KINDS, data, { required: !partial });
  if (error) return { error };
  if (body.title !== undefined) data.title = str(body.title, 500);
  if (body.body !== undefined) data.body = text(body.body, 10000);
  if (body.noteDate !== undefined) {
    const noteDate = dateOrNull(body.noteDate);
    if (noteDate === undefined) return { error: "noteDate must be a date" };
    data.noteDate = noteDate;
  }
  if (!partial && !data.title && !data.body) return { error: "title or body is required" };
  return { data };
}

async function createNote(req, res) {
  const { data, error } = noteFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const note = await prisma.careerNote.create({
    data: { ...data, userId: req.user.id, sortOrder: await nextSortOrder("careerNote", req.user.id) },
  });
  res.status(201).json({ note: serializeNote(note) });
}

async function updateNote(req, res) {
  const existing = await findOwned(res, "careerNote", req.params.id, req.user.id, "Note");
  if (!existing) return;
  const { data, error } = noteFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const note = await prisma.careerNote.update({ where: { id: existing.id }, data });
  res.json({ note: serializeNote(note) });
}

async function deleteNote(req, res) {
  const existing = await findOwned(res, "careerNote", req.params.id, req.user.id, "Note");
  if (!existing) return;
  await prisma.careerNote.delete({ where: { id: existing.id } });
  res.json({ message: "Note deleted" });
}

module.exports = {
  getCareer,
  createCompany,
  updateCompany,
  deleteCompany,
  createPerk,
  updatePerk,
  deletePerk,
  createAgency,
  updateAgency,
  deleteAgency,
  createSite,
  updateSite,
  deleteSite,
  createNote,
  updateNote,
  deleteNote,
};
