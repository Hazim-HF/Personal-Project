const { prisma, LedgerError, addTransaction, handled, cents, text } = require("../lib/ledger");

const ACCOUNT_TYPES = ["CHECKING", "SAVINGS", "CASH", "CREDIT_CARD", "INVESTMENT", "LOAN", "OTHER"];

async function listAccounts(req, res) {
  // Archived accounts are left out unless asked for: /api/accounts?archived=1.
  const accounts = await prisma.account.findMany({
    where: { userId: req.user.id, isArchived: req.query.archived === "1" },
    orderBy: { createdAt: "asc" },
  });

  res.json({ accounts });
}

async function createAccount(req, res) {
  const { name, type, institution, currency, balance } = req.body;

  if (!name || !type) {
    return res.status(400).json({ message: "name and type are required" });
  }

  if (!ACCOUNT_TYPES.includes(type)) {
    return res.status(400).json({ message: `type must be one of: ${ACCOUNT_TYPES.join(", ")}` });
  }

  const account = await prisma.account.create({
    data: {
      userId: req.user.id,
      name,
      type,
      institution: institution || null,
      currency: currency || "MYR",
      balance: balance ? Number(balance) : 0,
    },
  });

  res.status(201).json({ account });
}

async function findAccount(req) {
  const account = await prisma.account.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!account) throw new LedgerError("Account not found", 404);
  return account;
}

// A whole number in [min, max], or null when empty.
function dayOrNull(value, name, min, max) {
  if (value === null || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new LedgerError(`${name} must be from ${min} to ${max}`);
  return n;
}

const updateAccount = handled(async (req, res) => {
  const existing = await findAccount(req);
  const { name, type, institution, notes, isArchived, statementDay, dueDay, dueAfterDays } = req.body;
  const data = {};
  if (name !== undefined) {
    data.name = text(name, 120);
    if (!data.name) throw new LedgerError("name is required");
  }
  if (type !== undefined) {
    if (!ACCOUNT_TYPES.includes(type)) throw new LedgerError(`type must be one of: ${ACCOUNT_TYPES.join(", ")}`);
    data.type = type;
  }
  if (institution !== undefined) data.institution = text(institution, 120);
  if (notes !== undefined) data.notes = text(notes, 2000) ?? "";
  if (isArchived !== undefined) data.isArchived = Boolean(isArchived);
  if (statementDay !== undefined) data.statementDay = dayOrNull(statementDay, "Statement day", 1, 31);
  if (dueDay !== undefined) data.dueDay = dayOrNull(dueDay, "Due day", 1, 31);
  if (dueAfterDays !== undefined) data.dueAfterDays = dayOrNull(dueAfterDays, "Days after the statement", 1, 60);

  const account = await prisma.account.update({ where: { id: existing.id }, data });
  res.json({ account });
});

// Sets an account to its real balance. The difference is either a plain
// correction, or logged as money in or out you forgot to record.
const fixBalance = handled(async (req, res) => {
  const existing = await findAccount(req);
  const target = cents(req.body.balance);
  if (req.body.balance === "" || req.body.balance === null || !Number.isFinite(target)) {
    throw new LedgerError("balance must be a number");
  }
  const diff = cents(target - Number(existing.balance));
  if (diff !== 0) {
    await prisma.$transaction(async (db) => {
      if (req.body.log === true) {
        await addTransaction(db, req.user.id, {
          type: diff > 0 ? "INCOME" : "EXPENSE",
          accountId: existing.id,
          amount: Math.abs(diff),
          date: req.body.date,
          description: "Balance correction",
        });
      } else {
        await db.account.update({ where: { id: existing.id }, data: { balance: target } });
      }
    });
  }
  res.json({ account: await prisma.account.findUnique({ where: { id: existing.id } }), difference: diff });
});

module.exports = { listAccounts, createAccount, updateAccount, fixBalance, ACCOUNT_TYPES };
