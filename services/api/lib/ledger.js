const prisma = require("../prisma/client");

// Writing transactions and keeping account balances in step with them. Every
// place that adds, changes or removes a transaction goes through here.

const TRANSACTION_TYPES = ["INCOME", "EXPENSE", "TRANSFER"];
const FEELINGS = ["GOOD", "OKAY", "REGRET"];

const includeRelations = {
  account: { select: { id: true, name: true, type: true, currency: true } },
  transferAccount: { select: { id: true, name: true, type: true } },
  category: { select: { id: true, name: true, type: true, icon: true, color: true } },
  album: { select: { id: true, name: true, icon: true } },
  owedShares: {
    select: { id: true, kind: true, direction: true, person: true, amount: true, paid: true, settledAt: true },
    orderBy: { createdAt: "asc" },
  },
};

// A mistake in the request, answered with its status instead of a 500.
class LedgerError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const text = (value, max) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const cents = (value) => Math.round(Number(value) * 100) / 100;

function positive(value, name) {
  const n = cents(value);
  if (!Number.isFinite(n) || n <= 0 || n >= 1e12) throw new LedgerError(`${name} must be a positive number`);
  return n;
}

// How a transaction changes each account it touches.
function effectsOf({ type, accountId, transferAccountId, amount }) {
  const value = Number(amount);
  if (type === "INCOME") return [[accountId, value]];
  if (type === "EXPENSE") return [[accountId, -value]];
  return [[accountId, -value], ...(transferAccountId ? [[transferAccountId, value]] : [])];
}

// Applies (sign 1) or undoes (sign -1) the effect of some transactions.
async function applyEffects(db, changes) {
  const totals = new Map();
  for (const { sign, row } of changes) {
    for (const [id, value] of effectsOf(row)) totals.set(id, (totals.get(id) ?? 0) + sign * value);
  }
  for (const [id, value] of totals) {
    const delta = cents(value);
    if (delta !== 0) await db.account.update({ where: { id }, data: { balance: { increment: delta } } });
  }
}

// Checks a transaction as it would be saved: `body` over the saved row
// `base` (null for a new one). Returns the data to write.
async function readTransaction(db, userId, body, base = null) {
  const pick = (key, fallback) => (body[key] === undefined ? (base ? base[key] : fallback) : body[key]);

  const type = pick("type");
  if (!TRANSACTION_TYPES.includes(type)) {
    throw new LedgerError(`type must be one of: ${TRANSACTION_TYPES.join(", ")}`);
  }
  const amount = positive(pick("amount"), "amount");

  const rawDate = pick("date", new Date());
  const date = new Date(rawDate);
  if (!rawDate || Number.isNaN(date.getTime())) throw new LedgerError("date is invalid");

  const accountId = pick("accountId");
  if (!accountId) throw new LedgerError("accountId is required");
  const account = await db.account.findFirst({ where: { id: accountId, userId } });
  if (!account) throw new LedgerError("Account not found", 404);

  let transferAccountId = null;
  if (type === "TRANSFER") {
    transferAccountId = pick("transferAccountId");
    if (!transferAccountId || transferAccountId === accountId) {
      throw new LedgerError("transferAccountId is required and must differ from accountId");
    }
    const destination = await db.account.findFirst({ where: { id: transferAccountId, userId } });
    if (!destination) throw new LedgerError("Transfer destination account not found", 404);
  }

  const isPayback = type === "INCOME" && Boolean(pick("isPayback", false));

  let categoryId = pick("categoryId") || null;
  if (categoryId) {
    const category = await db.category.findFirst({
      where: { id: categoryId, OR: [{ userId: null }, { userId }] },
    });
    if (!category) throw new LedgerError("Category not found", 404);
    // Money coming back sits in the category it was spent in.
    const fits = category.type === type || (isPayback && category.type === "EXPENSE");
    if (!fits) {
      // Changing the type drops a category that no longer fits; picking one that doesn't is an error.
      if (body.categoryId) {
        throw new LedgerError(
          type === "TRANSFER" ? "Transfers can't have a category" : `Category must be an ${type} category`
        );
      }
      categoryId = null;
    }
  }

  const albumId = pick("albumId") || null;
  if (albumId && !(await db.album.findFirst({ where: { id: albumId, userId } }))) {
    throw new LedgerError("Album not found", 404);
  }

  const feeling = pick("feeling") || null;
  if (feeling && !FEELINGS.includes(feeling)) {
    throw new LedgerError(`feeling must be one of: ${FEELINGS.join(", ")}`);
  }

  const rawOriginal = pick("originalAmount");
  const hasOriginal = rawOriginal !== null && rawOriginal !== undefined && rawOriginal !== "";
  const originalCurrency = hasOriginal ? text(pick("originalCurrency"), 3)?.toUpperCase() ?? null : null;
  if (hasOriginal && !/^[A-Z]{3}$/.test(originalCurrency ?? "")) {
    throw new LedgerError("originalCurrency must be a 3-letter code");
  }

  return {
    type,
    amount,
    date,
    accountId,
    transferAccountId,
    categoryId,
    currency: account.currency,
    // Imported text is left exactly as it came unless it's being changed.
    description: base && body.description === undefined ? base.description : text(body.description, 500),
    merchant: base && body.merchant === undefined ? base.merchant : text(body.merchant, 300),
    feeling: type === "TRANSFER" ? null : feeling,
    isPayback,
    albumId,
    originalAmount: hasOriginal ? positive(rawOriginal, "originalAmount") : null,
    originalCurrency,
  };
}

// Adds a transaction and moves the balances. `db` is a prisma.$transaction client.
async function addTransaction(db, userId, body, extra = {}) {
  const data = await readTransaction(db, userId, body);
  const created = await db.transaction.create({ data: { userId, ...data, ...extra }, include: includeRelations });
  await applyEffects(db, [{ sign: 1, row: data }]);
  return created;
}

// Wraps a handler so a LedgerError becomes its own response.
const handled = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    res.status(error.status).json({ message: error.message });
  }
};

module.exports = {
  prisma,
  TRANSACTION_TYPES,
  FEELINGS,
  LedgerError,
  includeRelations,
  applyEffects,
  readTransaction,
  addTransaction,
  handled,
  positive,
  cents,
  text,
};
