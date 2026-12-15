const prisma = require("../prisma/client");

// Transactions are stored at local (Malaysia) midnight, so month boundaries
// are computed in UTC+8 to keep the 1st and last day in the right month.
const TZ_OFFSET = "+08:00";

const PERIODS = ["WEEKLY", "MONTHLY", "YEARLY"];
const PERIOD_WORD = { WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" };

// Midnight in Malaysia on a day; days past the month's end roll over.
function localMidnight(year, monthIndex, day) {
  const d = new Date(Date.UTC(year, monthIndex, day));
  return new Date(`${d.toISOString().slice(0, 10)}T00:00:00${TZ_OFFSET}`);
}

// The month that starts on payday: "2026-12" from day 25 runs 25 Dec to
// 24 Jan. A month too short for the day starts on its last day.
function paydayRange(month, startDay) {
  const [year, number] = month.split("-").map(Number);
  const startOf = (y, m) => localMidnight(y, m, Math.min(startDay, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()));
  const next = new Date(Date.UTC(year, number, 1));
  return { start: startOf(year, number - 1), end: startOf(next.getUTCFullYear(), next.getUTCMonth()) };
}

// This week (from Monday) or this calendar year, in Malaysian time.
function currentRange(period) {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const [y, m, d] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
  if (period === "YEARLY") return { start: localMidnight(y, 0, 1), end: localMidnight(y + 1, 0, 1) };
  const monday = d - ((now.getUTCDay() + 6) % 7);
  return { start: localMidnight(y, m, monday), end: localMidnight(y, m, monday + 7) };
}

// Spending by category id (null = uncategorized). Money marked as coming
// back, like a friend's share of a bill, is taken off the category it's in.
async function spendingIn(userId, range) {
  const inRange = { userId, date: { gte: range.start, lt: range.end } };
  const [spent, back] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { ...inRange, type: "EXPENSE" },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { ...inRange, type: "INCOME", isPayback: true },
      _sum: { amount: true },
    }),
  ]);
  const out = new Map(spent.map((g) => [g.categoryId, { spent: Number(g._sum.amount || 0), count: g._count }]));
  for (const g of back) {
    const entry = out.get(g.categoryId) ?? { spent: 0, count: 0 };
    out.set(g.categoryId, { ...entry, spent: entry.spent - Number(g._sum.amount || 0) });
  }
  return out;
}

const totalOf = (spending) => [...spending.values()].reduce((sum, s) => sum + s.spent, 0);

function monthRange(month) {
  const match = /^(\d{4})-(\d{2})$/.exec(month || "");
  if (!match) return null;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return null;

  const pad = (n) => String(n).padStart(2, "0");
  const nextYear = monthIndex === 11 ? year + 1 : year;
  const nextMonth = monthIndex === 11 ? 1 : monthIndex + 2;

  return {
    start: new Date(`${year}-${pad(monthIndex + 1)}-01T00:00:00${TZ_OFFSET}`),
    end: new Date(`${nextYear}-${pad(nextMonth)}-01T00:00:00${TZ_OFFSET}`),
  };
}

const categorySelect = { select: { id: true, name: true, icon: true, color: true } };

async function validateExpenseCategory(categoryId, userId) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, OR: [{ userId: null }, { userId }] },
  });
  if (!category) return "Category not found";
  if (category.type !== "EXPENSE") return "Budgets can only be set on expense categories";
  return null;
}

function parseAmount(amount) {
  const value = Number(amount);
  return Number.isFinite(value) && value > 0 ? value : null;
}

// Budgets are standing monthly limits: each one applies to every month, and
// the month query only decides which month's spending they're compared with.
// ?startDay=25 makes that month start on payday. Weekly and yearly budgets
// come separately, measured against the week or year you're in.
async function listBudgets(req, res) {
  const calendar = monthRange(req.query.month);
  if (!calendar) {
    return res.status(400).json({ message: "month must be in YYYY-MM format" });
  }
  const startDay = Number(req.query.startDay ?? 1);
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 31) {
    return res.status(400).json({ message: "startDay must be from 1 to 31" });
  }
  const range = startDay === 1 ? calendar : paydayRange(req.query.month, startDay);

  const userId = req.user.id;
  const inMonth = { userId, date: { gte: range.start, lt: range.end } };

  const [allBudgets, spending, incomeTotal, categories] = await Promise.all([
    prisma.budget.findMany({
      where: { userId },
      include: { category: categorySelect },
      orderBy: { createdAt: "asc" },
    }),
    spendingIn(userId, range),
    prisma.transaction.aggregate({
      where: { ...inMonth, type: "INCOME", isPayback: false },
      _sum: { amount: true },
    }),
    prisma.category.findMany({
      where: { type: "EXPENSE", OR: [{ userId: null }, { userId }] },
      ...categorySelect,
    }),
  ]);

  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const totalSpent = totalOf(spending);
  const budgets = allBudgets.filter((b) => b.period === "MONTHLY");
  const others = allBudgets.filter((b) => b.period !== "MONTHLY");
  const otherPeriods = [...new Set(others.map((b) => b.period))];
  const otherRanges = new Map(otherPeriods.map((p) => [p, currentRange(p)]));
  const otherSpending = new Map(
    await Promise.all(otherPeriods.map(async (p) => [p, await spendingIn(userId, otherRanges.get(p))]))
  );

  res.json({
    month: req.query.month,
    range: { start: range.start, end: range.end },
    budgets: budgets.map((b) => ({
      id: b.id,
      amount: Number(b.amount),
      category: b.category,
      // An overall budget (no category) is measured against all spending.
      spent: b.categoryId ? spending.get(b.categoryId)?.spent || 0 : totalSpent,
    })),
    otherBudgets: others.map((b) => ({
      id: b.id,
      amount: Number(b.amount),
      category: b.category,
      period: b.period,
      start: otherRanges.get(b.period).start,
      end: otherRanges.get(b.period).end,
      spent: b.categoryId
        ? otherSpending.get(b.period).get(b.categoryId)?.spent || 0
        : totalOf(otherSpending.get(b.period)),
    })),
    spending: [...spending]
      .filter(([, s]) => s.count > 0)
      .map(([categoryId, s]) => ({
        category: categoryId ? categoriesById.get(categoryId) || null : null,
        spent: s.spent,
        count: s.count,
      }))
      .sort((a, b) => b.spent - a.spent),
    totals: {
      spent: totalSpent,
      income: Number(incomeTotal._sum.amount || 0),
    },
  });
}

async function createBudget(req, res) {
  const { categoryId = null, amount, period = "MONTHLY" } = req.body;
  const userId = req.user.id;

  if (!PERIODS.includes(period)) {
    return res.status(400).json({ message: `period must be one of: ${PERIODS.join(", ")}` });
  }

  const value = parseAmount(amount);
  if (value === null) {
    return res.status(400).json({ message: "amount must be a positive number" });
  }

  let name = "Overall";
  if (categoryId) {
    const problem = await validateExpenseCategory(categoryId, userId);
    if (problem) return res.status(400).json({ message: problem });
    name = (await prisma.category.findUnique({ where: { id: categoryId } })).name;
  }

  const duplicate = await prisma.budget.findFirst({
    where: { userId, categoryId, period },
  });
  if (duplicate) {
    const word = PERIOD_WORD[period];
    return res.status(409).json({
      message: categoryId ? `This category already has a ${word} budget` : `An overall ${word} budget already exists`,
    });
  }

  const now = new Date();
  const budget = await prisma.budget.create({
    data: {
      userId,
      categoryId,
      name,
      amount: value,
      period,
      startDate: new Date(now.getFullYear(), now.getMonth(), 1),
    },
    include: { category: categorySelect },
  });

  res.status(201).json({
    budget: { id: budget.id, amount: Number(budget.amount), category: budget.category },
  });
}

// Applies a set of budgets at once (e.g. from a 50/30/20 template): each entry
// updates the existing budget for that category, or creates it. All or nothing.
async function applyBudgets(req, res) {
  const entries = req.body.budgets;
  const userId = req.user.id;

  if (!Array.isArray(entries) || entries.length === 0) {
    return res.status(400).json({ message: "budgets must be a non-empty array" });
  }

  const seen = new Set();
  const cleaned = [];
  for (const entry of entries) {
    const categoryId = entry.categoryId || null;
    const value = parseAmount(entry.amount);
    if (value === null) {
      return res.status(400).json({ message: "Every budget amount must be a positive number" });
    }
    const key = categoryId ?? "overall";
    if (seen.has(key)) {
      return res.status(400).json({ message: "Each category can only appear once" });
    }
    seen.add(key);
    if (categoryId) {
      const problem = await validateExpenseCategory(categoryId, userId);
      if (problem) return res.status(400).json({ message: problem });
    }
    cleaned.push({ categoryId, amount: value });
  }

  const categories = await prisma.category.findMany({
    where: { id: { in: cleaned.map((e) => e.categoryId).filter(Boolean) } },
  });
  const nameById = new Map(categories.map((c) => [c.id, c.name]));
  const now = new Date();

  const budgets = await prisma.$transaction(async (tx) => {
    const results = [];
    for (const { categoryId, amount } of cleaned) {
      const existing = await tx.budget.findFirst({ where: { userId, categoryId, period: "MONTHLY" } });
      const budget = existing
        ? await tx.budget.update({ where: { id: existing.id }, data: { amount }, include: { category: categorySelect } })
        : await tx.budget.create({
            data: {
              userId,
              categoryId,
              name: categoryId ? nameById.get(categoryId) : "Overall",
              amount,
              period: "MONTHLY",
              startDate: new Date(now.getFullYear(), now.getMonth(), 1),
            },
            include: { category: categorySelect },
          });
      results.push({ id: budget.id, amount: Number(budget.amount), category: budget.category });
    }
    return results;
  });

  res.json({ budgets });
}

async function updateBudget(req, res) {
  const value = parseAmount(req.body.amount);
  if (value === null) {
    return res.status(400).json({ message: "amount must be a positive number" });
  }

  const existing = await prisma.budget.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) {
    return res.status(404).json({ message: "Budget not found" });
  }

  const budget = await prisma.budget.update({
    where: { id: existing.id },
    data: { amount: value },
    include: { category: categorySelect },
  });

  res.json({
    budget: { id: budget.id, amount: Number(budget.amount), category: budget.category },
  });
}

async function deleteBudget(req, res) {
  const existing = await prisma.budget.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) {
    return res.status(404).json({ message: "Budget not found" });
  }

  await prisma.budget.delete({ where: { id: existing.id } });
  res.json({ message: "Budget deleted" });
}

module.exports = { listBudgets, createBudget, applyBudgets, updateBudget, deleteBudget };
