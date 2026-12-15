const prisma = require("../prisma/client");

// Tax relief claims: money spent on something LHDN gives relief for. The relief
// list and its limits live in the finance app (they change every year), so the
// API only checks a key looks like one and leaves the limits to the app.

const KEY = /^[A-Z0-9_]{2,40}$/;

const transactionSelect = {
  select: {
    id: true,
    date: true,
    description: true,
    merchant: true,
    amount: true,
    account: { select: { id: true, name: true } },
  },
};

function toClaim(claim) {
  const tx = claim.transaction;
  return {
    id: claim.id,
    year: claim.year,
    relief: claim.relief,
    part: claim.part,
    amount: Number(claim.amount),
    date: claim.date,
    description: claim.description,
    receipt: claim.receipt,
    transaction: tx
      ? {
          id: tx.id,
          date: tx.date,
          description: tx.description,
          merchant: tx.merchant,
          amount: Number(tx.amount),
          account: tx.account,
        }
      : null,
  };
}

// "YYYY-MM-DD" is read as that day in Malaysia; anything else must be a full
// ISO date. Returns the date and its year of assessment (the Malaysian year).
function parseDate(value) {
  const text = String(value ?? "");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00+08:00`) : new Date(text);
  if (!text || Number.isNaN(date.getTime())) return { error: "date must be a valid date" };
  const year = new Date(date.getTime() + 8 * 3600 * 1000).getUTCFullYear();
  if (year < 2000 || year > 2100) return { error: "date is out of range" };
  return { date, year };
}

function parseAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 1e10 ? Math.round(n * 100) / 100 : null;
}

function parsePart(value) {
  if (value === null || value === undefined || value === "") return { value: null };
  return KEY.test(String(value)) ? { value: String(value) } : { error: "part is not a valid key" };
}

async function checkTransaction(transactionId, userId) {
  if (!transactionId) return null;
  const tx = await prisma.transaction.findFirst({ where: { id: String(transactionId), userId }, select: { id: true } });
  return tx ? null : "Transaction not found";
}

async function listClaims(req, res) {
  const userId = req.user.id;
  const where = { userId };
  if (req.query.year !== undefined) {
    const year = Number(req.query.year);
    if (!Number.isInteger(year)) return res.status(400).json({ message: "year must be a whole number" });
    where.year = year;
  }
  const [claims, years] = await Promise.all([
    prisma.taxClaim.findMany({
      where,
      include: { transaction: transactionSelect },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
    prisma.taxClaim.findMany({ where: { userId }, distinct: ["year"], select: { year: true } }),
  ]);
  res.json({ claims: claims.map(toClaim), years: years.map((y) => y.year).sort((a, b) => b - a) });
}

async function createClaim(req, res) {
  const userId = req.user.id;
  const relief = String(req.body.relief ?? "");
  if (!KEY.test(relief)) return res.status(400).json({ message: "relief is required" });

  const part = parsePart(req.body.part);
  if (part.error) return res.status(400).json({ message: part.error });

  const amount = parseAmount(req.body.amount);
  if (amount === null) return res.status(400).json({ message: "amount must be a positive number" });

  const date = parseDate(req.body.date);
  if (date.error) return res.status(400).json({ message: date.error });

  const transactionId = req.body.transactionId || null;
  const problem = await checkTransaction(transactionId, userId);
  if (problem) return res.status(400).json({ message: problem });

  const claim = await prisma.taxClaim.create({
    data: {
      userId,
      relief,
      part: part.value,
      amount,
      date: date.date,
      year: date.year,
      description: String(req.body.description ?? "").trim().slice(0, 300),
      receipt: Boolean(req.body.receipt),
      transactionId,
    },
    include: { transaction: transactionSelect },
  });
  res.status(201).json({ claim: toClaim(claim) });
}

async function updateClaim(req, res) {
  const userId = req.user.id;
  const existing = await prisma.taxClaim.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) return res.status(404).json({ message: "Claim not found" });

  const data = {};
  if (req.body.relief !== undefined) {
    const relief = String(req.body.relief);
    if (!KEY.test(relief)) return res.status(400).json({ message: "relief is not a valid key" });
    data.relief = relief;
  }
  if (req.body.part !== undefined) {
    const part = parsePart(req.body.part);
    if (part.error) return res.status(400).json({ message: part.error });
    data.part = part.value;
  }
  if (req.body.amount !== undefined) {
    const amount = parseAmount(req.body.amount);
    if (amount === null) return res.status(400).json({ message: "amount must be a positive number" });
    data.amount = amount;
  }
  if (req.body.date !== undefined) {
    const date = parseDate(req.body.date);
    if (date.error) return res.status(400).json({ message: date.error });
    data.date = date.date;
    data.year = date.year;
  }
  if (req.body.description !== undefined) data.description = String(req.body.description).trim().slice(0, 300);
  if (req.body.receipt !== undefined) data.receipt = Boolean(req.body.receipt);
  if (req.body.transactionId !== undefined) {
    const transactionId = req.body.transactionId || null;
    const problem = await checkTransaction(transactionId, userId);
    if (problem) return res.status(400).json({ message: problem });
    data.transactionId = transactionId;
  }

  const claim = await prisma.taxClaim.update({
    where: { id: existing.id },
    data,
    include: { transaction: transactionSelect },
  });
  res.json({ claim: toClaim(claim) });
}

async function deleteClaim(req, res) {
  const existing = await prisma.taxClaim.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!existing) return res.status(404).json({ message: "Claim not found" });
  await prisma.taxClaim.delete({ where: { id: existing.id } });
  res.json({ message: "Claim deleted" });
}

module.exports = { listClaims, createClaim, updateClaim, deleteClaim };
