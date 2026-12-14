const prisma = require("../prisma/client");

// Life: personal targets with daily habits, doa and hajat, a wishlist, a
// bucket list and free notes. Everything belongs to one user and is only ever
// read or changed through that user's session.
//
// Calendar days (a check-in's day, a target's start, the day a hajat was
// granted, ...) travel as "YYYY-MM-DD" strings in both directions, so they
// never shift with the time zone of the server or the browser.

const TARGET_STATUSES = ["ACTIVE", "DONE", "DROPPED"];
const DOA_KINDS = ["DOA", "HAJAT"];
const PRIORITIES = ["HIGH", "MEDIUM", "LOW"];
const WISH_STATUSES = ["WANTED", "SAVING", "BOUGHT", "DROPPED"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

// "2026-12-14" -> Date at UTC midnight; "" or null -> null; anything else -> undefined.
function dayOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !DAY_RE.test(value)) return undefined;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? undefined : d;
}

const toDay = (d) => (d ? d.toISOString().slice(0, 10) : null);

// Ringgit with at most two decimals; "" or null -> null; anything else -> undefined.
function moneyOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n < 1e10 ? Math.round(n * 100) / 100 : undefined;
}

const toMoney = (d) => (d === null || d === undefined ? null : Number(d));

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

// Field readers. Each one copies a valid value into `data` and returns an
// error message, or null. With `partial`, a missing field is left alone.

function oneOf(body, key, allowed, data) {
  if (body[key] === undefined) return null;
  if (!allowed.includes(body[key])) return `${key} must be one of ${allowed.join(", ")}`;
  data[key] = body[key];
  return null;
}

function requiredStr(body, key, max, data, partial) {
  if (body[key] === undefined && partial) return null;
  data[key] = str(body[key], max);
  return data[key] ? null : `${key} is required`;
}

function optionalStr(body, key, max, data) {
  if (body[key] !== undefined) data[key] = str(body[key], max);
  return null;
}

function optionalText(body, key, max, data) {
  if (body[key] !== undefined) data[key] = text(body[key], max);
  return null;
}

function optionalBool(body, key, data) {
  if (body[key] === undefined) return null;
  if (typeof body[key] !== "boolean") return `${key} must be true or false`;
  data[key] = body[key];
  return null;
}

function optionalDay(body, key, data) {
  if (body[key] === undefined) return null;
  const day = dayOrNull(body[key]);
  if (day === undefined) return `${key} must be a date (YYYY-MM-DD)`;
  data[key] = day;
  return null;
}

function optionalMoney(body, key, data) {
  if (body[key] === undefined) return null;
  const amount = moneyOrNull(body[key]);
  if (amount === undefined) return `${key} must be an amount in RM`;
  data[key] = amount;
  return null;
}

// A number in [min, max] rounded to `places`, or null when empty.
function optionalNumber(body, key, data, { min, max, places, integer = false }) {
  if (body[key] === undefined) return null;
  if (body[key] === null || body[key] === "") {
    data[key] = null;
    return null;
  }
  const n = Number(body[key]);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
    return `${key} must be ${integer ? "a whole number" : "a number"} from ${min} to ${max}`;
  }
  const f = 10 ** places;
  data[key] = Math.round(n * f) / f;
  return null;
}

// Runs readers in order and stops at the first error.
function read(...checks) {
  for (const check of checks) {
    const error = check();
    if (error) return error;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Serializers

const serializeHabit = (h) => ({ id: h.id, targetId: h.targetId, name: h.name, sortOrder: h.sortOrder });

const serializeTarget = (t) => ({
  id: t.id,
  title: t.title,
  why: t.why,
  startDate: toDay(t.startDate),
  endDate: toDay(t.endDate),
  status: t.status,
  notes: t.notes,
  sortOrder: t.sortOrder,
  habits: (t.habits || []).map(serializeHabit),
  updatedAt: t.updatedAt,
});

const serializeDoa = (d) => ({
  id: d.id,
  kind: d.kind,
  title: d.title,
  arabic: d.arabic,
  rumi: d.rumi,
  meaning: d.meaning,
  source: d.source,
  category: d.category,
  favourite: d.favourite,
  answeredAt: toDay(d.answeredAt),
  sortOrder: d.sortOrder,
  updatedAt: d.updatedAt,
});

const serializeWish = (w) => ({
  id: w.id,
  name: w.name,
  why: w.why,
  price: toMoney(w.price),
  priority: w.priority,
  status: w.status,
  url: w.url,
  boughtAt: toDay(w.boughtAt),
  paid: toMoney(w.paid),
  review: w.review,
  sortOrder: w.sortOrder,
  updatedAt: w.updatedAt,
});

const serializeBucketItem = (b) => ({
  id: b.id,
  title: b.title,
  category: b.category,
  notes: b.notes,
  doneAt: toDay(b.doneAt),
  sortOrder: b.sortOrder,
  updatedAt: b.updatedAt,
});

const serializeNote = (n) => ({
  id: n.id,
  title: n.title,
  body: n.body,
  tag: n.tag,
  pinned: n.pinned,
  sortOrder: n.sortOrder,
  updatedAt: n.updatedAt,
});

const serializeProfile = (p) => ({
  targetWeight: toMoney(p?.targetWeight),
  heightCm: toMoney(p?.heightCm),
  birthDate: toDay(p?.birthDate ?? null),
});

const serializeWeight = (w) => ({ id: w.id, day: toDay(w.day), weight: Number(w.weight), notes: w.notes });

const serializeTest = (t) => ({
  id: t.id,
  day: toDay(t.day),
  pushUps: t.pushUps,
  sitUps: t.sitUps,
  runSeconds: t.runSeconds,
  notes: t.notes,
});

const BY_SORT = [{ sortOrder: "asc" }, { createdAt: "asc" }];
const HABITS = { habits: { orderBy: BY_SORT } };

async function nextSortOrder(model, where) {
  const last = await prisma[model].aggregate({ where, _max: { sortOrder: true } });
  return (last._max.sortOrder ?? 0) + 1;
}

// Finds one of the user's own rows, or answers 404 and returns null.
async function findOwned(res, model, id, where, label) {
  const row = typeof id === "string" && UUID_RE.test(id) ? await prisma[model].findFirst({ where: { id, ...where } }) : null;
  if (!row) res.status(404).json({ message: `${label} not found` });
  return row;
}

const ownTarget = (res, id, userId) => findOwned(res, "lifeTarget", id, { userId }, "Target");
const ownHabit = (res, id, userId) => findOwned(res, "lifeHabit", id, { target: { userId } }, "Habit");

// ---------------------------------------------------------------------------
// Everything for the site in one call. Check-ins are the only rows that grow
// every day: a few thousand a year at most.

async function getLife(req, res) {
  const userId = req.user.id;
  const [targets, checkins, weekNotes, doas, wishes, bucket, notes, profile, weights, tests] = await Promise.all([
    prisma.lifeTarget.findMany({ where: { userId }, include: HABITS, orderBy: BY_SORT }),
    prisma.lifeCheckin.findMany({
      where: { habit: { target: { userId } } },
      select: { habitId: true, day: true },
      orderBy: { day: "asc" },
    }),
    prisma.lifeWeekNote.findMany({
      where: { target: { userId } },
      select: { targetId: true, weekStart: true, note: true },
    }),
    prisma.lifeDoa.findMany({ where: { userId }, orderBy: BY_SORT }),
    prisma.lifeWish.findMany({ where: { userId }, orderBy: BY_SORT }),
    prisma.lifeBucketItem.findMany({ where: { userId }, orderBy: BY_SORT }),
    prisma.lifeNote.findMany({ where: { userId }, orderBy: BY_SORT }),
    prisma.lifeHealthProfile.findUnique({ where: { userId } }),
    prisma.lifeWeight.findMany({ where: { userId }, orderBy: { day: "asc" } }),
    prisma.lifeFitnessTest.findMany({ where: { userId }, orderBy: [{ day: "asc" }, { createdAt: "asc" }] }),
  ]);
  res.json({
    targets: targets.map(serializeTarget),
    checkins: checkins.map((c) => ({ habitId: c.habitId, day: toDay(c.day) })),
    weekNotes: weekNotes.map((w) => ({ targetId: w.targetId, weekStart: toDay(w.weekStart), note: w.note })),
    doas: doas.map(serializeDoa),
    wishes: wishes.map(serializeWish),
    bucket: bucket.map(serializeBucketItem),
    notes: notes.map(serializeNote),
    health: {
      profile: serializeProfile(profile),
      weights: weights.map(serializeWeight),
      tests: tests.map(serializeTest),
    },
  });
}

// ---------------------------------------------------------------------------
// Targets and their habits

function targetFields(body, partial) {
  const data = {};
  const error = read(
    () => requiredStr(body, "title", 200, data, partial),
    () => optionalText(body, "why", 2000, data),
    () => optionalText(body, "notes", 20000, data),
    () => oneOf(body, "status", TARGET_STATUSES, data),
    () => optionalDay(body, "startDate", data),
    () => optionalDay(body, "endDate", data),
    () => (!partial && !data.startDate ? "startDate is required" : null),
    () => (partial && body.startDate !== undefined && !data.startDate ? "startDate is required" : null)
  );
  return error ? { error } : { data };
}

function habitNames(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  return value.map((name) => str(name, 120)).filter(Boolean).slice(0, 30);
}

async function createTarget(req, res) {
  const { data, error } = targetFields(req.body, false);
  if (error) return res.status(400).json({ message: error });
  if (data.endDate && data.endDate < data.startDate) {
    return res.status(400).json({ message: "endDate can't be before startDate" });
  }
  const names = habitNames(req.body.habits);
  if (names === null) return res.status(400).json({ message: "habits must be a list of names" });
  const target = await prisma.lifeTarget.create({
    data: {
      ...data,
      userId: req.user.id,
      sortOrder: await nextSortOrder("lifeTarget", { userId: req.user.id }),
      habits: { create: names.map((name, i) => ({ name, sortOrder: i + 1 })) },
    },
    include: HABITS,
  });
  res.status(201).json({ target: serializeTarget(target) });
}

async function updateTarget(req, res) {
  const existing = await ownTarget(res, req.params.id, req.user.id);
  if (!existing) return;
  const { data, error } = targetFields(req.body, true);
  if (error) return res.status(400).json({ message: error });
  const start = data.startDate ?? existing.startDate;
  const end = data.endDate !== undefined ? data.endDate : existing.endDate;
  if (end && end < start) return res.status(400).json({ message: "endDate can't be before startDate" });
  const target = await prisma.lifeTarget.update({ where: { id: existing.id }, data, include: HABITS });
  res.json({ target: serializeTarget(target) });
}

async function deleteTarget(req, res) {
  const existing = await ownTarget(res, req.params.id, req.user.id);
  if (!existing) return;
  await prisma.lifeTarget.delete({ where: { id: existing.id } });
  res.json({ message: "Target deleted" });
}

async function createHabit(req, res) {
  const target = await ownTarget(res, req.body.targetId, req.user.id);
  if (!target) return;
  const name = str(req.body.name, 120);
  if (!name) return res.status(400).json({ message: "name is required" });
  const habit = await prisma.lifeHabit.create({
    data: { targetId: target.id, name, sortOrder: await nextSortOrder("lifeHabit", { targetId: target.id }) },
  });
  res.status(201).json({ habit: serializeHabit(habit) });
}

async function updateHabit(req, res) {
  const existing = await ownHabit(res, req.params.id, req.user.id);
  if (!existing) return;
  const data = {};
  const error = read(
    () => requiredStr(req.body, "name", 120, data, true),
    () => {
      if (req.body.sortOrder === undefined) return null;
      if (!Number.isInteger(req.body.sortOrder)) return "sortOrder must be a whole number";
      data.sortOrder = req.body.sortOrder;
      return null;
    }
  );
  if (error) return res.status(400).json({ message: error });
  const habit = await prisma.lifeHabit.update({ where: { id: existing.id }, data });
  res.json({ habit: serializeHabit(habit) });
}

async function deleteHabit(req, res) {
  const existing = await ownHabit(res, req.params.id, req.user.id);
  if (!existing) return;
  await prisma.lifeHabit.delete({ where: { id: existing.id } });
  res.json({ message: "Habit deleted" });
}

// Ticks a habit for a day ({ done: true }) or unticks it ({ done: false }).
async function setCheckin(req, res) {
  const habit = await ownHabit(res, req.body.habitId, req.user.id);
  if (!habit) return;
  const day = dayOrNull(req.body.day);
  if (!day) return res.status(400).json({ message: "day must be a date (YYYY-MM-DD)" });
  if (typeof req.body.done !== "boolean") return res.status(400).json({ message: "done must be true or false" });
  if (req.body.done) {
    await prisma.lifeCheckin.upsert({
      where: { habitId_day: { habitId: habit.id, day } },
      create: { habitId: habit.id, day },
      update: {},
    });
  } else {
    await prisma.lifeCheckin.deleteMany({ where: { habitId: habit.id, day } });
  }
  res.json({ habitId: habit.id, day: toDay(day), done: req.body.done });
}

// Saves the note for one week of a target; an empty note removes it.
async function setWeekNote(req, res) {
  const target = await ownTarget(res, req.body.targetId, req.user.id);
  if (!target) return;
  const weekStart = dayOrNull(req.body.weekStart);
  if (!weekStart) return res.status(400).json({ message: "weekStart must be a date (YYYY-MM-DD)" });
  const note = text(req.body.note, 5000);
  if (note.trim()) {
    await prisma.lifeWeekNote.upsert({
      where: { targetId_weekStart: { targetId: target.id, weekStart } },
      create: { targetId: target.id, weekStart, note },
      update: { note },
    });
  } else {
    await prisma.lifeWeekNote.deleteMany({ where: { targetId: target.id, weekStart } });
  }
  res.json({ targetId: target.id, weekStart: toDay(weekStart), note: note.trim() ? note : "" });
}

// ---------------------------------------------------------------------------
// Doa, wishlist, bucket list and notes: plain lists, one row per item.

function list({ model, key, label, fields, serialize, sorted = true }) {
  return {
    async create(req, res) {
      const { data, error } = fields(req.body, false);
      if (error) return res.status(400).json({ message: error });
      const order = sorted ? { sortOrder: await nextSortOrder(model, { userId: req.user.id }) } : {};
      const row = await prisma[model].create({ data: { ...data, userId: req.user.id, ...order } });
      res.status(201).json({ [key]: serialize(row) });
    },
    async update(req, res) {
      const existing = await findOwned(res, model, req.params.id, { userId: req.user.id }, label);
      if (!existing) return;
      const { data, error } = fields(req.body, true);
      if (error) return res.status(400).json({ message: error });
      const row = await prisma[model].update({ where: { id: existing.id }, data });
      res.json({ [key]: serialize(row) });
    },
    async remove(req, res) {
      const existing = await findOwned(res, model, req.params.id, { userId: req.user.id }, label);
      if (!existing) return;
      await prisma[model].delete({ where: { id: existing.id } });
      res.json({ message: `${label} deleted` });
    },
  };
}

const doas = list({
  model: "lifeDoa",
  key: "doa",
  label: "Doa",
  serialize: serializeDoa,
  fields(body, partial) {
    const data = {};
    const error = read(
      () => requiredStr(body, "title", 200, data, partial),
      () => oneOf(body, "kind", DOA_KINDS, data),
      () => optionalText(body, "arabic", 5000, data),
      () => optionalText(body, "rumi", 5000, data),
      () => optionalText(body, "meaning", 5000, data),
      () => optionalStr(body, "source", 300, data),
      () => optionalStr(body, "category", 80, data),
      () => optionalBool(body, "favourite", data),
      () => optionalDay(body, "answeredAt", data)
    );
    return error ? { error } : { data };
  },
});

const wishes = list({
  model: "lifeWish",
  key: "wish",
  label: "Wish",
  serialize: serializeWish,
  fields(body, partial) {
    const data = {};
    const error = read(
      () => requiredStr(body, "name", 200, data, partial),
      () => optionalText(body, "why", 2000, data),
      () => optionalMoney(body, "price", data),
      () => optionalMoney(body, "paid", data),
      () => oneOf(body, "priority", PRIORITIES, data),
      () => oneOf(body, "status", WISH_STATUSES, data),
      () => optionalDay(body, "boughtAt", data),
      () => optionalText(body, "review", 2000, data),
      () => {
        if (body.url === undefined) return null;
        const url = safeUrl(body.url);
        if (url === null) return "url must be a web address";
        data.url = url;
        return null;
      }
    );
    return error ? { error } : { data };
  },
});

const bucket = list({
  model: "lifeBucketItem",
  key: "item",
  label: "Bucket list item",
  serialize: serializeBucketItem,
  fields(body, partial) {
    const data = {};
    const error = read(
      () => requiredStr(body, "title", 300, data, partial),
      () => requiredStr(body, "category", 80, data, partial),
      () => optionalText(body, "notes", 5000, data),
      () => optionalDay(body, "doneAt", data)
    );
    return error ? { error } : { data };
  },
});

const notes = list({
  model: "lifeNote",
  key: "note",
  label: "Note",
  serialize: serializeNote,
  fields(body, partial) {
    const data = {};
    const error = read(
      () => optionalStr(body, "title", 200, data),
      () => optionalText(body, "body", 20000, data),
      () => optionalStr(body, "tag", 60, data),
      () => optionalBool(body, "pinned", data),
      () => (!partial && !data.title && !data.body?.trim() ? "title or body is required" : null)
    );
    return error ? { error } : { data };
  },
});

// ---------------------------------------------------------------------------
// Health: target weight and the rest of the profile, weigh-ins, fitness tests

async function setHealthProfile(req, res) {
  const data = {};
  const error = read(
    () => optionalNumber(req.body, "targetWeight", data, { min: 20, max: 300, places: 1 }),
    () => optionalNumber(req.body, "heightCm", data, { min: 50, max: 250, places: 1 }),
    () => optionalDay(req.body, "birthDate", data)
  );
  if (error) return res.status(400).json({ message: error });
  const profile = await prisma.lifeHealthProfile.upsert({
    where: { userId: req.user.id },
    create: { ...data, userId: req.user.id },
    update: data,
  });
  res.json({ profile: serializeProfile(profile) });
}

// One weigh-in per day: saving a day that already has one replaces it.
async function saveWeight(req, res) {
  const data = {};
  const error = read(
    () => (dayOrNull(req.body.day) ? null : "day must be a date (YYYY-MM-DD)"),
    () => optionalNumber(req.body, "weight", data, { min: 20, max: 300, places: 2 }),
    () => (data.weight == null ? "weight is required" : null),
    () => optionalText(req.body, "notes", 500, data)
  );
  if (error) return res.status(400).json({ message: error });
  const day = dayOrNull(req.body.day);
  const weight = await prisma.lifeWeight.upsert({
    where: { userId_day: { userId: req.user.id, day } },
    create: { ...data, day, userId: req.user.id },
    update: data,
  });
  res.json({ weight: serializeWeight(weight) });
}

async function deleteWeight(req, res) {
  const existing = await findOwned(res, "lifeWeight", req.params.id, { userId: req.user.id }, "Weigh-in");
  if (!existing) return;
  await prisma.lifeWeight.delete({ where: { id: existing.id } });
  res.json({ message: "Weigh-in deleted" });
}

const tests = list({
  model: "lifeFitnessTest",
  key: "test",
  label: "Fitness test",
  serialize: serializeTest,
  sorted: false,
  fields(body, partial) {
    const data = {};
    const error = read(
      () => optionalDay(body, "day", data),
      () => (!partial && !data.day ? "day is required" : null),
      () => (partial && body.day !== undefined && !data.day ? "day is required" : null),
      () => optionalNumber(body, "pushUps", data, { min: 0, max: 500, places: 0, integer: true }),
      () => optionalNumber(body, "sitUps", data, { min: 0, max: 500, places: 0, integer: true }),
      // 2.4 km in seconds: 5 to 60 minutes.
      () => optionalNumber(body, "runSeconds", data, { min: 300, max: 3600, places: 0, integer: true }),
      () => optionalText(body, "notes", 1000, data),
      () =>
        !partial && data.pushUps == null && data.sitUps == null && data.runSeconds == null
          ? "add at least one result"
          : null
    );
    return error ? { error } : { data };
  },
});

module.exports = {
  getLife,
  createTarget,
  updateTarget,
  deleteTarget,
  createHabit,
  updateHabit,
  deleteHabit,
  setCheckin,
  setWeekNote,
  createDoa: doas.create,
  updateDoa: doas.update,
  deleteDoa: doas.remove,
  createWish: wishes.create,
  updateWish: wishes.update,
  deleteWish: wishes.remove,
  createBucketItem: bucket.create,
  updateBucketItem: bucket.update,
  deleteBucketItem: bucket.remove,
  createNote: notes.create,
  updateNote: notes.update,
  deleteNote: notes.remove,
  setHealthProfile,
  saveWeight,
  deleteWeight,
  createFitnessTest: tests.create,
  updateFitnessTest: tests.update,
  deleteFitnessTest: tests.remove,
};
