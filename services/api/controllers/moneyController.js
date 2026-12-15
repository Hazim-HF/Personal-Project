const { prisma, LedgerError, addTransaction, handled, positive, cents, text } = require("../lib/ledger");

// Everything around the ledger: pay (for prices in hours), albums, things you
// own, shared bills and claims, instalments, loans and planned payments.
// Calendar days travel as "YYYY-MM-DD" both ways.

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const PAY_PERIODS = ["HOUR", "MONTH", "YEAR"];
const FREQUENCIES = ["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "YEARLY"];
const PLAN_FREQUENCIES = ["WEEKLY", "BIWEEKLY", "MONTHLY"];
const TX_OPTIONS = { timeout: 20000, maxWait: 10000 };

const num = (d) => (d === null || d === undefined ? null : Number(d));
const toDay = (d) => (d ? d.toISOString().slice(0, 10) : null);

function day(value, name) {
  const d = typeof value === "string" && DAY_RE.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || toDay(d) !== value) throw new LedgerError(`${name} must be a date`);
  return d;
}
const dayOrNull = (value, name) => (value === null || value === "" ? null : day(value, name));

function oneOf(value, allowed, name) {
  if (!allowed.includes(value)) throw new LedgerError(`${name} must be one of: ${allowed.join(", ")}`);
  return value;
}

function within(value, name, min, max, whole = false) {
  const n = Number(value);
  if (value === "" || value === null || !Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) {
    throw new LedgerError(`${name} must be ${whole ? "a whole number" : "a number"} from ${min} to ${max}`);
  }
  return n;
}

function required(value, name, max = 120) {
  const out = text(value, max);
  if (!out) throw new LedgerError(`${name} is required`);
  return out;
}

// Reads each field the body has with its reader; on create, missing fields
// are read too, so a required one complains.
function read(body, readers, partial) {
  const data = {};
  for (const [key, reader] of Object.entries(readers)) {
    if (body[key] === undefined && (partial || reader.optional)) continue;
    data[key] = reader.fn ? reader.fn(body[key]) : reader(body[key]);
  }
  return data;
}
const optional = (fn) => ({ optional: true, fn });

async function own(model, req, label) {
  const row = await prisma[model].findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!row) throw new LedgerError(`${label} not found`, 404);
  return row;
}

async function checkAccount(userId, id) {
  if (id && !(await prisma.account.findFirst({ where: { id, userId } }))) throw new LedgerError("Account not found", 404);
}
async function checkCategory(userId, id) {
  if (id && !(await prisma.category.findFirst({ where: { id, OR: [{ userId: null }, { userId }] } }))) {
    throw new LedgerError("Category not found", 404);
  }
}
async function checkTransaction(userId, id) {
  if (id && !(await prisma.transaction.findFirst({ where: { id, userId } }))) {
    throw new LedgerError("Transaction not found", 404);
  }
}

// ---------------------------------------------------------------------------
// Serializers

const accountSelect = { select: { id: true, name: true } };
const categorySelect = { select: { id: true, name: true, icon: true } };
const transactionSelect = {
  select: { id: true, date: true, description: true, merchant: true, amount: true, categoryId: true },
};

const serializeRate = (r) => ({
  id: r.id,
  fromMonth: r.fromMonth,
  amount: num(r.amount),
  period: r.period,
  hoursPerWeek: num(r.hoursPerWeek),
  extraHoursPerWeek: num(r.extraHoursPerWeek),
  extraCostsPerMonth: num(r.extraCostsPerMonth),
});

const serializeAlbum = (a) => ({
  id: a.id,
  name: a.name,
  icon: a.icon,
  place: a.place,
  startDate: toDay(a.startDate),
  endDate: toDay(a.endDate),
  notes: a.notes,
});

const serializeItem = (i) => ({
  id: i.id,
  transactionId: i.transactionId,
  name: i.name,
  icon: i.icon,
  price: num(i.price),
  boughtAt: toDay(i.boughtAt),
  retiredAt: toDay(i.retiredAt),
  soldFor: num(i.soldFor),
  notes: i.notes,
});

const serializeShare = (s) => ({
  id: s.id,
  kind: s.kind,
  direction: s.direction,
  person: s.person,
  title: s.title,
  amount: num(s.amount),
  paid: num(s.paid),
  date: toDay(s.date),
  settledAt: toDay(s.settledAt),
  transaction: s.transaction ? { ...s.transaction, amount: num(s.transaction.amount) } : null,
});

const serializePlan = (p) => ({
  id: p.id,
  kind: p.kind,
  name: p.name,
  principal: num(p.principal),
  fee: num(p.fee),
  rateType: p.rateType,
  rate: num(p.rate),
  payments: p.payments,
  frequency: p.frequency,
  firstDate: toDay(p.firstDate),
  paidCount: p.paidCount,
  extraPaid: num(p.extraPaid),
  closedAt: toDay(p.closedAt),
  notes: p.notes,
  account: p.account,
  category: p.category,
});

const serializePlanned = (p) => ({
  id: p.id,
  kind: p.kind,
  name: p.name,
  amount: num(p.amount),
  frequency: p.frequency,
  interval: p.interval,
  startDate: toDay(p.startDate),
  nextDueDate: toDay(p.nextDueDate),
  endDate: toDay(p.endDate),
  isActive: p.isActive,
  account: p.account,
  category: p.category,
});

const withRefs = { include: { account: accountSelect, category: categorySelect } };
const withTransaction = { include: { transaction: transactionSelect } };

// ---------------------------------------------------------------------------
// Everything at once

async function getMoney(req, res) {
  const where = { userId: req.user.id };
  const [rates, settings, albums, items, shares, plans, planned] = await Promise.all([
    prisma.payRate.findMany({ where, orderBy: { fromMonth: "asc" } }),
    prisma.financeSettings.findUnique({ where }),
    prisma.album.findMany({ where, orderBy: [{ startDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }] }),
    prisma.ownedItem.findMany({ where, orderBy: { boughtAt: "desc" } }),
    prisma.owedShare.findMany({ where, ...withTransaction, orderBy: [{ date: "desc" }, { createdAt: "asc" }] }),
    prisma.paymentPlan.findMany({ where, ...withRefs, orderBy: { createdAt: "asc" } }),
    prisma.recurringTransaction.findMany({ where, ...withRefs, orderBy: { nextDueDate: "asc" } }),
  ]);
  res.json({
    payRates: rates.map(serializeRate),
    monthStartDay: settings?.monthStartDay ?? 1,
    albums: albums.map(serializeAlbum),
    items: items.map(serializeItem),
    shares: shares.map(serializeShare),
    plans: plans.map(serializePlan),
    planned: planned.map(serializePlanned),
  });
}

// Just the pay and settings, for pages that only need those.
async function getPreferences(req, res) {
  const where = { userId: req.user.id };
  const [rates, settings] = await Promise.all([
    prisma.payRate.findMany({ where, orderBy: { fromMonth: "asc" } }),
    prisma.financeSettings.findUnique({ where }),
  ]);
  res.json({ payRates: rates.map(serializeRate), monthStartDay: settings?.monthStartDay ?? 1 });
}

const saveSettings = handled(async (req, res) => {
  const monthStartDay = within(req.body.monthStartDay, "First day of the month", 1, 31, true);
  await prisma.financeSettings.upsert({
    where: { userId: req.user.id },
    create: { userId: req.user.id, monthStartDay },
    update: { monthStartDay },
  });
  res.json({ monthStartDay });
});

// ---------------------------------------------------------------------------
// Pay: one rate per month, saved by month so editing one replaces it.

const savePayRate = handled(async (req, res) => {
  const { fromMonth } = req.body;
  if (!MONTH_RE.test(fromMonth ?? "")) throw new LedgerError("fromMonth must be in YYYY-MM format");
  const data = {
    amount: positive(req.body.amount, "Pay"),
    period: oneOf(req.body.period, PAY_PERIODS, "period"),
    hoursPerWeek: within(req.body.hoursPerWeek, "Hours a week", 0.5, 168),
    extraHoursPerWeek: within(req.body.extraHoursPerWeek ?? 0, "Extra hours a week", 0, 100),
    extraCostsPerMonth: within(req.body.extraCostsPerMonth ?? 0, "Extra costs a month", 0, 1e9),
  };
  const rate = await prisma.payRate.upsert({
    where: { userId_fromMonth: { userId: req.user.id, fromMonth } },
    create: { userId: req.user.id, fromMonth, ...data },
    update: data,
  });
  res.json({ payRate: serializeRate(rate) });
});

// ---------------------------------------------------------------------------
// Albums

const albumReaders = {
  name: (v) => required(v, "name"),
  icon: optional((v) => text(v, 8) ?? ""),
  place: optional((v) => text(v, 120) ?? ""),
  startDate: optional((v) => dayOrNull(v, "startDate")),
  endDate: optional((v) => dayOrNull(v, "endDate")),
  notes: optional((v) => text(v, 2000) ?? ""),
};

const saveAlbum = handled(async (req, res) => {
  const existing = req.params.id ? await own("album", req, "Album") : null;
  const data = read(req.body, albumReaders, Boolean(existing));
  const start = data.startDate === undefined ? existing?.startDate : data.startDate;
  const end = data.endDate === undefined ? existing?.endDate : data.endDate;
  if (start && end && end < start) throw new LedgerError("The end date is before the start date");
  const album = existing
    ? await prisma.album.update({ where: { id: existing.id }, data })
    : await prisma.album.create({ data: { userId: req.user.id, ...data } });
  res.status(existing ? 200 : 201).json({ album: serializeAlbum(album) });
});

// ---------------------------------------------------------------------------
// Things you own

const itemReaders = {
  name: (v) => required(v, "name"),
  price: (v) => positive(v, "price"),
  boughtAt: (v) => day(v, "Date bought"),
  icon: optional((v) => text(v, 8) ?? ""),
  retiredAt: optional((v) => dayOrNull(v, "Date you stopped using it")),
  soldFor: optional((v) => (v === null || v === "" ? null : within(v, "Sold for", 0, 1e11))),
  notes: optional((v) => text(v, 2000) ?? ""),
  transactionId: optional((v) => v || null),
};

const saveItem = handled(async (req, res) => {
  const existing = req.params.id ? await own("ownedItem", req, "Item") : null;
  const data = read(req.body, itemReaders, Boolean(existing));
  await checkTransaction(req.user.id, data.transactionId);
  const bought = data.boughtAt ?? existing?.boughtAt;
  const retired = data.retiredAt === undefined ? existing?.retiredAt : data.retiredAt;
  if (retired && retired < bought) throw new LedgerError("You can't have stopped using it before buying it");
  const item = existing
    ? await prisma.ownedItem.update({ where: { id: existing.id }, data })
    : await prisma.ownedItem.create({ data: { userId: req.user.id, ...data } });
  res.status(existing ? 200 : 201).json({ item: serializeItem(item) });
});

// ---------------------------------------------------------------------------
// Shared bills and claims

// Adds one bill's shares: { kind, direction, title, date, transactionId?,
// shares: [{ person, amount }] }.
const createShares = handled(async (req, res) => {
  const { shares } = req.body;
  if (!Array.isArray(shares) || shares.length === 0 || shares.length > 50) {
    throw new LedgerError("Add at least one person");
  }
  await checkTransaction(req.user.id, req.body.transactionId);
  const common = {
    userId: req.user.id,
    kind: oneOf(req.body.kind, ["SPLIT", "CLAIM"], "kind"),
    direction: oneOf(req.body.direction ?? "IN", ["IN", "OUT"], "direction"),
    title: required(req.body.title, "title", 200),
    date: day(req.body.date, "date"),
    transactionId: req.body.transactionId || null,
  };
  const rows = shares.map((s) => ({
    ...common,
    person: required(s.person, "person", 80),
    amount: positive(s.amount, "amount"),
  }));
  const created = await prisma.$transaction(
    rows.map((data) => prisma.owedShare.create({ data, ...withTransaction }))
  );
  res.status(201).json({ shares: created.map(serializeShare) });
});

const updateShare = handled(async (req, res) => {
  const existing = await own("owedShare", req, "Share");
  const data = read(
    req.body,
    {
      person: (v) => required(v, "person", 80),
      title: (v) => required(v, "title", 200),
      amount: (v) => positive(v, "amount"),
      paid: (v) => within(v, "paid", 0, 1e11),
      date: (v) => day(v, "date"),
    },
    true
  );
  const amount = data.amount ?? Number(existing.amount);
  const paid = data.paid ?? Number(existing.paid);
  if (paid > amount + 0.005) throw new LedgerError("More is marked as paid than is owed");
  // Reopens or closes with the figures.
  data.settledAt = paid >= amount - 0.005 ? existing.settledAt ?? new Date() : null;
  const share = await prisma.owedShare.update({ where: { id: existing.id }, data, ...withTransaction });
  res.json({ share: serializeShare(share) });
});

// Marks shares as paid: all of them in full, or one of them by `amount`.
// Optionally logs the money as a transaction in an account ({ log }), or
// marks one already in the ledger as money coming back ({ paybackId }).
const payShares = handled(async (req, res) => {
  const userId = req.user.id;
  const { ids, amount, log, paybackId } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) throw new LedgerError("ids is required");
  const rows = await prisma.owedShare.findMany({
    where: { id: { in: ids }, userId, settledAt: null },
    ...withTransaction,
  });
  if (rows.length !== new Set(ids).size) throw new LedgerError("Some of these are already settled", 409);

  const left = (s) => cents(Number(s.amount) - Number(s.paid));
  const part = amount === undefined || amount === null || amount === "" ? null : positive(amount, "amount");
  if (part !== null && rows.length !== 1) throw new LedgerError("A part payment goes on one share at a time");
  if (part !== null && part > left(rows[0]) + 0.005) throw new LedgerError("That's more than is owed");

  // What they owe you less what you owe them.
  const net = cents(rows.reduce((s, r) => s + (r.direction === "IN" ? 1 : -1) * (part ?? left(r)), 0));
  const categories = [...new Set(rows.map((r) => r.transaction?.categoryId ?? null))];
  const people = [...new Set(rows.map((r) => r.person))].join(", ");

  const result = await prisma.$transaction(async (db) => {
    for (const row of rows) {
      const paid = cents(Number(row.paid) + (part ?? left(row)));
      await db.owedShare.update({
        where: { id: row.id },
        data: { paid, settledAt: paid >= Number(row.amount) - 0.005 ? new Date() : null },
      });
    }
    if (paybackId) {
      const found = await db.transaction.findFirst({ where: { id: paybackId, userId, type: "INCOME" } });
      if (!found) throw new LedgerError("That transaction was not found", 404);
      await db.transaction.update({
        where: { id: found.id },
        data: { isPayback: true, categoryId: categories.length === 1 ? categories[0] : null },
      });
    } else if (log && net !== 0) {
      await addTransaction(db, userId, {
        type: net > 0 ? "INCOME" : "EXPENSE",
        isPayback: net > 0,
        accountId: log.accountId,
        amount: Math.abs(net),
        date: log.date,
        categoryId: net > 0 && categories.length === 1 ? categories[0] : null,
        description: net > 0 ? `Paid back by ${people}` : `Paid back to ${people}`,
        merchant: rows.length === 1 ? rows[0].title : null,
      });
    }
    return db.owedShare.findMany({ where: { id: { in: ids }, userId }, ...withTransaction });
  }, TX_OPTIONS);

  res.json({ shares: result.map(serializeShare) });
});

// ---------------------------------------------------------------------------
// Instalments and loans

const planReaders = {
  kind: (v) => oneOf(v, ["INSTALMENT", "LOAN"], "kind"),
  name: (v) => required(v, "name"),
  principal: (v) => positive(v, "amount"),
  payments: (v) => within(v, "Number of payments", 1, 600, true),
  firstDate: (v) => day(v, "First payment date"),
  fee: optional((v) => within(v || 0, "fee", 0, 1e11)),
  rateType: optional((v) => oneOf(v, ["FLAT", "REDUCING"], "rateType")),
  rate: optional((v) => within(v || 0, "rate", 0, 100)),
  frequency: optional((v) => oneOf(v, PLAN_FREQUENCIES, "frequency")),
  paidCount: optional((v) => within(v || 0, "Payments made", 0, 600, true)),
  extraPaid: optional((v) => within(v || 0, "Paid extra", 0, 1e11)),
  closedAt: optional((v) => dayOrNull(v, "closedAt")),
  notes: optional((v) => text(v, 2000) ?? ""),
  accountId: optional((v) => v || null),
  categoryId: optional((v) => v || null),
};

// `log` ({ accountId, amount, date }) records the payment as an expense too.
const savePlan = handled(async (req, res) => {
  const userId = req.user.id;
  const existing = req.params.id ? await own("paymentPlan", req, "Plan") : null;
  const data = read(req.body, planReaders, Boolean(existing));
  await checkAccount(userId, data.accountId);
  await checkCategory(userId, data.categoryId);
  const payments = data.payments ?? existing?.payments;
  if ((data.paidCount ?? existing?.paidCount ?? 0) > payments) {
    throw new LedgerError("More payments are marked as made than the plan has");
  }
  const { log } = req.body;
  const plan = await prisma.$transaction(async (db) => {
    const saved = existing
      ? await db.paymentPlan.update({ where: { id: existing.id }, data, ...withRefs })
      : await db.paymentPlan.create({ data: { userId, ...data }, ...withRefs });
    if (log) {
      await addTransaction(db, userId, {
        type: "EXPENSE",
        accountId: log.accountId,
        amount: log.amount,
        date: log.date,
        categoryId: saved.categoryId,
        description: `${saved.name} (${saved.kind === "LOAN" ? "loan" : "instalment"} payment)`,
      });
    }
    return saved;
  }, TX_OPTIONS);
  res.status(existing ? 200 : 201).json({ plan: serializePlan(plan) });
});

// ---------------------------------------------------------------------------
// Planned payments (rent, subscriptions, salary)

const plannedReaders = {
  kind: (v) => oneOf(v, ["BILL", "SUBSCRIPTION", "INCOME"], "kind"),
  name: (v) => required(v, "name"),
  amount: (v) => positive(v, "amount"),
  accountId: (v) => required(v, "account"),
  frequency: (v) => oneOf(v, FREQUENCIES, "frequency"),
  nextDueDate: (v) => day(v, "Next date"),
  interval: optional((v) => within(v, "interval", 1, 24, true)),
  endDate: optional((v) => dayOrNull(v, "End date")),
  isActive: optional(Boolean),
  categoryId: optional((v) => v || null),
};

// `log` ({ amount, date }) records this payment in the ledger as well.
const savePlanned = handled(async (req, res) => {
  const userId = req.user.id;
  const existing = req.params.id ? await own("recurringTransaction", req, "Planned payment") : null;
  const data = read(req.body, plannedReaders, Boolean(existing));
  await checkAccount(userId, data.accountId);
  await checkCategory(userId, data.categoryId);
  const { log } = req.body;
  const planned = await prisma.$transaction(async (db) => {
    const saved = existing
      ? await db.recurringTransaction.update({ where: { id: existing.id }, data, ...withRefs })
      : await db.recurringTransaction.create({ data: { userId, startDate: data.nextDueDate, ...data }, ...withRefs });
    if (log) {
      await addTransaction(
        db,
        userId,
        {
          type: saved.kind === "INCOME" ? "INCOME" : "EXPENSE",
          accountId: saved.accountId,
          amount: log.amount ?? saved.amount,
          date: log.date,
          categoryId: saved.categoryId,
          description: saved.name,
        },
        { recurringTransactionId: saved.id }
      );
    }
    return saved;
  }, TX_OPTIONS);
  res.status(existing ? 200 : 201).json({ planned: serializePlanned(planned) });
});

// ---------------------------------------------------------------------------

const remove = (model, label) =>
  handled(async (req, res) => {
    const existing = await own(model, req, label);
    await prisma[model].delete({ where: { id: existing.id } });
    res.json({ message: `${label} deleted` });
  });

// Everything the finance app holds for you, for a backup file. Nothing about
// the login itself (no email, no password hash).
async function getBackup(req, res) {
  const where = { userId: req.user.id };
  const [
    accounts, categories, transactions, budgets, goals, taxClaims,
    payRates, settings, albums, items, shares, plans, planned,
  ] = await Promise.all([
    prisma.account.findMany({ where }),
    prisma.category.findMany({ where: { OR: [{ userId: null }, where] } }),
    prisma.transaction.findMany({ where, orderBy: { date: "asc" } }),
    prisma.budget.findMany({ where }),
    prisma.savingsGoal.findMany({ where }),
    prisma.taxClaim.findMany({ where }),
    prisma.payRate.findMany({ where }),
    prisma.financeSettings.findUnique({ where }),
    prisma.album.findMany({ where }),
    prisma.ownedItem.findMany({ where }),
    prisma.owedShare.findMany({ where }),
    prisma.paymentPlan.findMany({ where }),
    prisma.recurringTransaction.findMany({ where }),
  ]);
  const clean = (rows) =>
    rows.map((row) => {
      const copy = { ...row };
      delete copy.userId;
      return copy;
    });
  res.json({
    format: "finance-tracker-backup",
    version: 1,
    exportedAt: new Date(),
    settings: { monthStartDay: settings?.monthStartDay ?? 1 },
    accounts: clean(accounts),
    categories: clean(categories),
    transactions: clean(transactions),
    budgets: clean(budgets),
    savingsGoals: clean(goals),
    taxClaims: clean(taxClaims),
    payRates: clean(payRates),
    albums: clean(albums),
    ownedItems: clean(items),
    owedShares: clean(shares),
    paymentPlans: clean(plans),
    plannedPayments: clean(planned),
  });
}

module.exports = {
  getMoney,
  getPreferences,
  saveSettings,
  savePayRate,
  deletePayRate: remove("payRate", "Pay rate"),
  saveAlbum,
  deleteAlbum: remove("album", "Album"),
  saveItem,
  deleteItem: remove("ownedItem", "Item"),
  createShares,
  updateShare,
  payShares,
  deleteShare: remove("owedShare", "Share"),
  savePlan,
  deletePlan: remove("paymentPlan", "Plan"),
  savePlanned,
  deletePlanned: remove("recurringTransaction", "Planned payment"),
  getBackup,
};
