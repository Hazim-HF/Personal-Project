const {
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
  text,
} = require("../lib/ledger");

const BULK_LIMIT = 1000;
// Neon can take a moment to wake up; the default is 5 s.
const TX_OPTIONS = { timeout: 20000, maxWait: 10000 };

async function listTransactions(req, res) {
  // The list page shows the latest 100; analytics passes ?limit=all for the full history.
  const transactions = await prisma.transaction.findMany({
    where: { userId: req.user.id },
    include: includeRelations,
    orderBy: { date: "desc" },
    ...(req.query.limit === "all" ? {} : { take: 100 }),
  });

  res.json({ transactions });
}

const createTransaction = handled(async (req, res) => {
  const { accountId, type, amount, fee } = req.body;
  if (!accountId || !type || amount === undefined) {
    throw new LedgerError("accountId, type and amount are required");
  }

  // A bank's charge on a transfer is spending, so it's saved as its own expense.
  const charge = type === "TRANSFER" && Number(fee) > 0 ? positive(fee, "fee") : null;

  const transaction = await prisma.$transaction(async (db) => {
    const created = await addTransaction(db, req.user.id, req.body);
    if (charge !== null) {
      await addTransaction(db, req.user.id, {
        type: "EXPENSE",
        accountId,
        amount: charge,
        date: created.date,
        description: `Transfer fee (to ${created.transferAccount.name})`,
      });
    }
    return created;
  }, TX_OPTIONS);

  res.status(201).json({ transaction });
});

// Changes any field; what isn't sent stays as it is. Balances follow.
const updateTransaction = handled(async (req, res) => {
  const existing = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new LedgerError("Transaction not found", 404);

  const transaction = await prisma.$transaction(async (db) => {
    const data = await readTransaction(db, req.user.id, req.body, existing);
    const updated = await db.transaction.update({ where: { id: existing.id }, data, include: includeRelations });
    await applyEffects(db, [
      { sign: -1, row: existing },
      { sign: 1, row: data },
    ]);
    return updated;
  }, TX_OPTIONS);

  res.json({ transaction });
});

const deleteTransaction = handled(async (req, res) => {
  const existing = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new LedgerError("Transaction not found", 404);

  await prisma.$transaction(async (db) => {
    await db.transaction.delete({ where: { id: existing.id } });
    await applyEffects(db, [{ sign: -1, row: existing }]);
  }, TX_OPTIONS);

  res.json({ message: "Transaction deleted" });
});

// Deletes or changes many at once: { ids, delete: true } or { ids, set }.
// A category only lands on rows of its own type, and transfers keep their
// account. All or nothing.
const bulkTransactions = handled(async (req, res) => {
  const userId = req.user.id;
  const { ids, set = {} } = req.body;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > BULK_LIMIT) {
    throw new LedgerError(`ids must list 1 to ${BULK_LIMIT} transactions`);
  }
  const rows = await prisma.transaction.findMany({ where: { id: { in: ids }, userId } });
  if (rows.length !== new Set(ids).size) throw new LedgerError("Some transactions were not found", 404);

  if (req.body.delete === true) {
    await prisma.$transaction(async (db) => {
      await db.transaction.deleteMany({ where: { id: { in: ids }, userId } });
      await applyEffects(db, rows.map((row) => ({ sign: -1, row })));
    }, TX_OPTIONS);
    return res.json({ deleted: rows.length, transactions: [] });
  }

  await prisma.$transaction(async (db) => {
    const all = { id: { in: ids }, userId };
    const data = {};
    if (set.date !== undefined) {
      const date = new Date(set.date);
      if (!set.date || Number.isNaN(date.getTime())) throw new LedgerError("date is invalid");
      data.date = date;
    }
    if (set.description !== undefined) data.description = text(set.description, 500);
    if (set.albumId !== undefined) {
      if (set.albumId && !(await db.album.findFirst({ where: { id: set.albumId, userId } }))) {
        throw new LedgerError("Album not found", 404);
      }
      data.albumId = set.albumId || null;
    }
    if (Object.keys(data).length) await db.transaction.updateMany({ where: all, data });

    if (set.feeling !== undefined) {
      if (set.feeling && !FEELINGS.includes(set.feeling)) {
        throw new LedgerError(`feeling must be one of: ${FEELINGS.join(", ")}`);
      }
      await db.transaction.updateMany({
        where: { ...all, type: { not: "TRANSFER" } },
        data: { feeling: set.feeling || null },
      });
    }

    if (set.categoryId !== undefined) {
      let type = null;
      if (set.categoryId) {
        const category = await db.category.findFirst({
          where: { id: set.categoryId, OR: [{ userId: null }, { userId }] },
        });
        if (!category) throw new LedgerError("Category not found", 404);
        type = category.type;
      }
      await db.transaction.updateMany({
        where: { ...all, type: type ?? { not: "TRANSFER" } },
        data: { categoryId: set.categoryId || null },
      });
    }

    if (set.accountId) {
      const account = await db.account.findFirst({ where: { id: set.accountId, userId } });
      if (!account) throw new LedgerError("Account not found", 404);
      const moving = rows.filter((row) => row.type !== "TRANSFER" && row.accountId !== account.id);
      if (moving.length) {
        await db.transaction.updateMany({
          where: { id: { in: moving.map((row) => row.id) }, userId },
          data: { accountId: account.id, currency: account.currency },
        });
        await applyEffects(db, [
          ...moving.map((row) => ({ sign: -1, row })),
          ...moving.map((row) => ({ sign: 1, row: { ...row, accountId: account.id } })),
        ]);
      }
    }
  }, TX_OPTIONS);

  const transactions = await prisma.transaction.findMany({ where: { id: { in: ids }, userId }, include: includeRelations });
  res.json({ deleted: 0, transactions });
});

module.exports = {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  bulkTransactions,
  TRANSACTION_TYPES,
};
