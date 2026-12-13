const prisma = require("../prisma/client");
const { STAGES, CATEGORIES, TEMPLATES, TEMPLATE_BY_KEY } = require("../lib/weddingTemplates");
const { THEMES, cleanContent, defaultContent, slugify, isValidSlug } = require("../lib/ekadContent");

const SIDES = ["BRIDE", "GROOM", "BOTH"];
const NOTE_CATEGORIES = ["NIKAH", "KONTAK", "DOKUMEN", "KEWANGAN", "IDEA", "LAIN"];
const RSVP_STATUSES = ["PENDING", "ATTENDING", "DECLINED"];

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const optStr = (value, max) => str(value, max) || null;

function money(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}

function dateOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function serializeTask(t) {
  const template = t.templateKey ? TEMPLATE_BY_KEY.get(t.templateKey) : null;
  return {
    id: t.id,
    templateKey: t.templateKey,
    // Built-in tasks carry both languages so the UI can follow the BM/EN toggle.
    titles: template ? { ms: template.ms, en: template.en } : null,
    title: t.title,
    stage: t.stage,
    category: t.category,
    dueOffsetDays: t.dueOffsetDays,
    dueDate: t.dueDate,
    assignee: t.assignee,
    done: t.done,
    doneAt: t.doneAt,
    cost: t.cost === null ? null : Number(t.cost),
    paid: Number(t.paid),
    notes: t.notes,
    sortOrder: t.sortOrder,
  };
}

function serializeGuest(g) {
  return {
    id: g.id,
    name: g.name,
    phone: g.phone,
    side: g.side,
    group: g.group,
    pax: g.pax,
    rsvpStatus: g.rsvpStatus,
    rsvpPax: g.rsvpPax,
    rsvpNote: g.rsvpNote,
    rsvpAt: g.rsvpAt,
    source: g.source,
    inviteToken: g.inviteToken,
    createdAt: g.createdAt,
  };
}

const serializeCard = (c) =>
  c && { id: c.id, slug: c.slug, status: c.status, theme: c.theme, content: c.content, publishedAt: c.publishedAt, updatedAt: c.updatedAt };

async function loadWedding(userId) {
  return prisma.wedding.findUnique({
    where: { userId },
    include: {
      tasks: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      guests: { orderBy: { createdAt: "asc" } },
      card: true,
      wishes: { orderBy: { createdAt: "desc" } },
      gifts: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      notes: { orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }] },
    },
  });
}

const serializeNote = (n) => ({
  id: n.id,
  category: n.category,
  title: n.title,
  body: n.body,
  link: n.link,
  pinned: n.pinned,
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
});

function serializeWedding(w) {
  return {
    id: w.id,
    brideName: w.brideName,
    groomName: w.groomName,
    weddingDate: w.weddingDate,
    budget: Number(w.budget),
    tasks: w.tasks.map(serializeTask),
    guests: w.guests.map(serializeGuest),
    card: serializeCard(w.card),
    wishes: w.wishes.map((x) => ({ id: x.id, guestName: x.guestName, message: x.message, hidden: x.hidden, createdAt: x.createdAt })),
    gifts: w.gifts.map((g) => ({ id: g.id, name: g.name, link: g.link, note: g.note, claimedBy: g.claimedBy, claimedAt: g.claimedAt })),
    notes: w.notes.map(serializeNote),
  };
}

async function requireWedding(req, res) {
  const wedding = await prisma.wedding.findUnique({ where: { userId: req.user.id } });
  if (!wedding) res.status(404).json({ message: "Create your wedding first" });
  return wedding;
}

async function uniqueSlug(base) {
  const root = slugify(base) || "majlis";
  for (let i = 0; i < 20; i += 1) {
    const candidate = i === 0 ? root : `${root.slice(0, 35)}-${Math.random().toString(36).slice(2, 6)}`;
    if (isValidSlug(candidate) && !(await prisma.weddingCard.findUnique({ where: { slug: candidate } }))) return candidate;
  }
  return `majlis-${Date.now().toString(36)}`;
}

function templateTaskData(weddingId, templates) {
  return templates.map((t, i) => ({
    weddingId,
    templateKey: t.key,
    title: t.ms,
    stage: t.stage,
    category: t.category,
    dueOffsetDays: t.dueOffsetDays,
    sortOrder: TEMPLATES.indexOf(t) >= 0 ? TEMPLATES.indexOf(t) : i,
  }));
}

// ---------------------------------------------------------------------------
// Wedding

async function getWedding(req, res) {
  const wedding = await loadWedding(req.user.id);
  res.json({ wedding: wedding ? serializeWedding(wedding) : null, stages: STAGES, categories: CATEGORIES });
}

async function createWedding(req, res) {
  const brideName = str(req.body.brideName, 60);
  const groomName = str(req.body.groomName, 60);
  if (!brideName || !groomName) return res.status(400).json({ message: "Both names are required" });

  const weddingDate = dateOrNull(req.body.weddingDate);
  if (weddingDate === undefined) return res.status(400).json({ message: "weddingDate is invalid" });
  const budget = money(req.body.budget) ?? 0;
  if (budget === undefined) return res.status(400).json({ message: "budget must be a positive number" });

  if (await prisma.wedding.findUnique({ where: { userId: req.user.id } })) {
    return res.status(409).json({ message: "You already have a wedding" });
  }

  const slug = await uniqueSlug(`${groomName}-${brideName}`);
  await prisma.$transaction(async (tx) => {
    const wedding = await tx.wedding.create({ data: { userId: req.user.id, brideName, groomName, weddingDate, budget } });
    if (req.body.includeTemplates !== false) {
      await tx.weddingTask.createMany({ data: templateTaskData(wedding.id, TEMPLATES) });
    }
    await tx.weddingCard.create({
      data: { weddingId: wedding.id, slug, content: defaultContent(wedding) },
    });
  });

  res.status(201).json({ wedding: serializeWedding(await loadWedding(req.user.id)) });
}

async function updateWedding(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;

  const data = {};
  if (req.body.brideName !== undefined) data.brideName = str(req.body.brideName, 60) || wedding.brideName;
  if (req.body.groomName !== undefined) data.groomName = str(req.body.groomName, 60) || wedding.groomName;
  if (req.body.weddingDate !== undefined) {
    const d = dateOrNull(req.body.weddingDate);
    if (d === undefined) return res.status(400).json({ message: "weddingDate is invalid" });
    data.weddingDate = d;
  }
  if (req.body.budget !== undefined) {
    const b = money(req.body.budget);
    if (b === undefined || b === null) return res.status(400).json({ message: "budget must be a positive number" });
    data.budget = b;
  }

  await prisma.wedding.update({ where: { id: wedding.id }, data });
  res.json({ wedding: serializeWedding(await loadWedding(req.user.id)) });
}

// Deletes the wedding and everything under it (tasks, guests, e-kad, wishes,
// gifts, notes and the taaruf notebook).
async function deleteWedding(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  await prisma.wedding.delete({ where: { id: wedding.id } });
  res.json({ message: "Wedding deleted" });
}

// Re-adds any built-in tasks that were deleted.
async function restoreTemplates(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const existing = new Set(
    (await prisma.weddingTask.findMany({ where: { weddingId: wedding.id }, select: { templateKey: true } }))
      .map((t) => t.templateKey)
      .filter(Boolean)
  );
  const missing = TEMPLATES.filter((t) => !existing.has(t.key));
  if (missing.length) await prisma.weddingTask.createMany({ data: templateTaskData(wedding.id, missing) });
  res.json({ added: missing.length, wedding: serializeWedding(await loadWedding(req.user.id)) });
}

// ---------------------------------------------------------------------------
// Tasks

function taskFields(body, { partial }) {
  const data = {};
  const errors = [];
  if (body.title !== undefined || !partial) {
    const title = str(body.title, 160);
    if (!title) errors.push("title is required");
    data.title = title;
  }
  if (body.stage !== undefined || !partial) {
    if (!STAGES.includes(body.stage)) errors.push(`stage must be one of ${STAGES.join(", ")}`);
    data.stage = body.stage;
  }
  if (body.category !== undefined || !partial) {
    if (!CATEGORIES.includes(body.category)) errors.push(`category must be one of ${CATEGORIES.join(", ")}`);
    data.category = body.category;
  }
  if (body.dueDate !== undefined) {
    const d = dateOrNull(body.dueDate);
    if (d === undefined) errors.push("dueDate is invalid");
    data.dueDate = d;
  }
  if (body.assignee !== undefined) {
    if (body.assignee !== null && !SIDES.includes(body.assignee)) errors.push("assignee must be BRIDE, GROOM, BOTH or null");
    data.assignee = body.assignee;
  }
  if (body.cost !== undefined) {
    const c = money(body.cost);
    if (c === undefined) errors.push("cost must be a positive number");
    data.cost = c;
  }
  if (body.paid !== undefined) {
    const p = money(body.paid);
    if (p === undefined || p === null) errors.push("paid must be a positive number");
    data.paid = p ?? 0;
  }
  if (body.notes !== undefined) data.notes = optStr(body.notes, 2000);
  if (body.done !== undefined) {
    data.done = Boolean(body.done);
    data.doneAt = body.done ? new Date() : null;
  }
  return { data, errors };
}

async function createTask(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { data, errors } = taskFields(req.body, { partial: false });
  if (errors.length) return res.status(400).json({ message: errors[0] });
  const last = await prisma.weddingTask.aggregate({ where: { weddingId: wedding.id }, _max: { sortOrder: true } });
  const task = await prisma.weddingTask.create({
    data: { ...data, weddingId: wedding.id, sortOrder: (last._max.sortOrder ?? 0) + 1 },
  });
  res.status(201).json({ task: serializeTask(task) });
}

async function updateTask(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const task = await prisma.weddingTask.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!task) return res.status(404).json({ message: "Task not found" });

  const { data, errors } = taskFields(req.body, { partial: true });
  if (errors.length) return res.status(400).json({ message: errors[0] });
  // A renamed built-in task becomes the user's own wording.
  if (data.title !== undefined && task.templateKey) {
    const template = TEMPLATE_BY_KEY.get(task.templateKey);
    if (!template || (data.title !== template.ms && data.title !== template.en)) data.templateKey = null;
    else delete data.title;
  }
  const updated = await prisma.weddingTask.update({ where: { id: task.id }, data });
  res.json({ task: serializeTask(updated) });
}

async function deleteTask(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.weddingTask.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Task not found" });
  res.json({ message: "Task deleted" });
}

// ---------------------------------------------------------------------------
// Guests

function guestFields(body, { partial }) {
  const data = {};
  const errors = [];
  if (body.name !== undefined || !partial) {
    const name = str(body.name, 80);
    if (!name) errors.push("name is required");
    data.name = name;
  }
  if (body.phone !== undefined) data.phone = optStr(String(body.phone ?? "").replace(/[^\d+]/g, ""), 20);
  if (body.side !== undefined) {
    if (!SIDES.includes(body.side)) errors.push("side must be BRIDE, GROOM or BOTH");
    data.side = body.side;
  }
  if (body.group !== undefined) data.group = optStr(body.group, 40);
  if (body.pax !== undefined) {
    const pax = Number.parseInt(body.pax, 10);
    if (!Number.isFinite(pax) || pax < 1 || pax > 50) errors.push("pax must be between 1 and 50");
    data.pax = pax;
  }
  if (body.rsvpStatus !== undefined) {
    if (!RSVP_STATUSES.includes(body.rsvpStatus)) errors.push("rsvpStatus is invalid");
    data.rsvpStatus = body.rsvpStatus;
    data.rsvpAt = body.rsvpStatus === "PENDING" ? null : new Date();
  }
  if (body.rsvpPax !== undefined) {
    const n = body.rsvpPax === null ? null : Number.parseInt(body.rsvpPax, 10);
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > 50)) errors.push("rsvpPax must be between 0 and 50");
    data.rsvpPax = n;
  }
  if (body.rsvpNote !== undefined) data.rsvpNote = optStr(body.rsvpNote, 300);
  return { data, errors };
}

async function createGuest(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { data, errors } = guestFields(req.body, { partial: false });
  if (errors.length) return res.status(400).json({ message: errors[0] });
  const guest = await prisma.weddingGuest.create({ data: { ...data, weddingId: wedding.id } });
  res.status(201).json({ guest: serializeGuest(guest) });
}

// Paste-in import: [{ name, phone?, pax?, side?, group? }] (up to 500).
async function importGuests(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const rows = Array.isArray(req.body.guests) ? req.body.guests.slice(0, 500) : [];
  const data = [];
  for (const row of rows) {
    const { data: g, errors } = guestFields({ side: req.body.side, group: req.body.group, ...row }, { partial: false });
    if (!errors.length) data.push({ ...g, weddingId: wedding.id });
  }
  if (!data.length) return res.status(400).json({ message: "No valid guests to import" });
  await prisma.weddingGuest.createMany({ data });
  res.status(201).json({ imported: data.length, skipped: rows.length - data.length });
}

async function updateGuest(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const guest = await prisma.weddingGuest.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!guest) return res.status(404).json({ message: "Guest not found" });
  const { data, errors } = guestFields(req.body, { partial: true });
  if (errors.length) return res.status(400).json({ message: errors[0] });
  const updated = await prisma.weddingGuest.update({ where: { id: guest.id }, data });
  res.json({ guest: serializeGuest(updated) });
}

async function deleteGuest(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.weddingGuest.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Guest not found" });
  res.json({ message: "Guest deleted" });
}

// ---------------------------------------------------------------------------
// E-kad

async function updateCard(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const card = await prisma.weddingCard.findUnique({ where: { weddingId: wedding.id } });

  const data = {};
  if (req.body.slug !== undefined) {
    const slug = String(req.body.slug).trim().toLowerCase();
    if (!isValidSlug(slug)) {
      return res.status(400).json({ message: "The link must be 3–40 letters, numbers or dashes" });
    }
    const taken = await prisma.weddingCard.findUnique({ where: { slug } });
    if (taken && taken.weddingId !== wedding.id) return res.status(409).json({ message: "That link is already taken" });
    data.slug = slug;
  }
  if (req.body.theme !== undefined) {
    if (!THEMES.includes(req.body.theme)) return res.status(400).json({ message: `theme must be one of ${THEMES.join(", ")}` });
    data.theme = req.body.theme;
  }
  if (req.body.content !== undefined) data.content = cleanContent(req.body.content);
  if (req.body.status !== undefined) {
    if (!["DRAFT", "PUBLISHED"].includes(req.body.status)) return res.status(400).json({ message: "status must be DRAFT or PUBLISHED" });
    data.status = req.body.status;
    if (req.body.status === "PUBLISHED" && !card?.publishedAt) data.publishedAt = new Date();
  }

  const saved = card
    ? await prisma.weddingCard.update({ where: { id: card.id }, data })
    : await prisma.weddingCard.create({
        data: {
          weddingId: wedding.id,
          slug: data.slug ?? (await uniqueSlug(`${wedding.groomName}-${wedding.brideName}`)),
          content: data.content ?? defaultContent(wedding),
          ...data,
        },
      });
  res.json({ card: serializeCard(saved) });
}

// ---------------------------------------------------------------------------
// Wishes & gifts

async function updateWish(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.weddingWish.updateMany({
    where: { id: req.params.id, weddingId: wedding.id },
    data: { hidden: Boolean(req.body.hidden) },
  });
  if (!count) return res.status(404).json({ message: "Wish not found" });
  res.json({ message: "Updated" });
}

async function deleteWish(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.weddingWish.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Wish not found" });
  res.json({ message: "Wish deleted" });
}

function giftFields(body, { partial }) {
  const data = {};
  if (body.name !== undefined || !partial) data.name = str(body.name, 120);
  if (body.link !== undefined) {
    const link = str(body.link, 500);
    data.link = /^https?:\/\//i.test(link) ? link : null;
  }
  if (body.note !== undefined) data.note = optStr(body.note, 200);
  if (body.claimedBy === null) {
    data.claimedBy = null;
    data.claimedAt = null;
  }
  return data;
}

async function createGift(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const data = giftFields(req.body, { partial: false });
  if (!data.name) return res.status(400).json({ message: "name is required" });
  const gift = await prisma.weddingGift.create({ data: { ...data, weddingId: wedding.id } });
  res.status(201).json({ gift });
}

async function updateGift(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const data = giftFields(req.body, { partial: true });
  if (data.name === "") return res.status(400).json({ message: "name is required" });
  const { count } = await prisma.weddingGift.updateMany({ where: { id: req.params.id, weddingId: wedding.id }, data });
  if (!count) return res.status(404).json({ message: "Gift not found" });
  res.json({ message: "Updated" });
}

async function deleteGift(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.weddingGift.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Gift not found" });
  res.json({ message: "Gift deleted" });
}

// ---------------------------------------------------------------------------
// Notes ("Maklumat"): private, free-form information about the marriage.

function noteFields(body, { partial }) {
  const data = {};
  if (body.category !== undefined || !partial) {
    if (!NOTE_CATEGORIES.includes(body.category)) return { error: `category must be one of ${NOTE_CATEGORIES.join(", ")}` };
    data.category = body.category;
  }
  if (body.title !== undefined || !partial) {
    const title = str(body.title, 120);
    if (!title) return { error: "title is required" };
    data.title = title;
  }
  if (body.body !== undefined) data.body = typeof body.body === "string" ? body.body.slice(0, 5000) : "";
  if (body.link !== undefined) {
    const link = str(body.link, 500);
    if (link && !/^https?:\/\//i.test(link)) return { error: "link must start with http:// or https://" };
    data.link = link || null;
  }
  if (body.pinned !== undefined) data.pinned = Boolean(body.pinned);
  return { data };
}

async function createNote(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { data, error } = noteFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const note = await prisma.weddingNote.create({ data: { ...data, weddingId: wedding.id } });
  res.status(201).json({ note: serializeNote(note) });
}

async function updateNote(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const existing = await prisma.weddingNote.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!existing) return res.status(404).json({ message: "Note not found" });
  const { data, error } = noteFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const note = await prisma.weddingNote.update({ where: { id: existing.id }, data });
  res.json({ note: serializeNote(note) });
}

async function deleteNote(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.weddingNote.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Note not found" });
  res.json({ message: "Note deleted" });
}

module.exports = {
  getWedding,
  createWedding,
  updateWedding,
  deleteWedding,
  restoreTemplates,
  createTask,
  updateTask,
  deleteTask,
  createGuest,
  importGuests,
  updateGuest,
  deleteGuest,
  updateCard,
  updateWish,
  deleteWish,
  createGift,
  updateGift,
  deleteGift,
  createNote,
  updateNote,
  deleteNote,
};
