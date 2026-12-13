const prisma = require("../prisma/client");

// Savings goals. A goal can point at the account its money sits in (e.g. an
// AEON savings pot), and then its progress comes from that account's balance;
// otherwise `currentAmount` is what you've put aside, updated by hand.

const accountSelect = { select: { id: true, name: true, type: true } };

function toGoal(goal) {
  return {
    id: goal.id,
    name: goal.name,
    targetAmount: Number(goal.targetAmount),
    currentAmount: Number(goal.currentAmount),
    targetDate: goal.targetDate,
    status: goal.status,
    account: goal.account,
  };
}

function parseTarget(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseCurrent(value) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// "YYYY-MM" or a full date; stored as the last day of that month (Malaysia
// time) so "by March 2027" counts March as a month to save in. null clears it.
function parseTargetDate(value) {
  if (value === null || value === "" || value === undefined) return { value: null };
  const match = /^(\d{4})-(\d{2})/.exec(String(value));
  if (!match) return { error: "targetDate must be in YYYY-MM format" };
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return { error: "targetDate must be in YYYY-MM format" };
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { value: new Date(`${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}T00:00:00+08:00`) };
}

async function checkAccount(accountId, userId) {
  if (!accountId) return null;
  const account = await prisma.account.findFirst({ where: { id: accountId, userId } });
  if (!account) return "Account not found";
  if (account.type === "CREDIT_CARD" || account.type === "LOAN") return "A goal's money can't sit in a credit card or loan";
  return null;
}

const STATUSES = new Set(["ACTIVE", "COMPLETED", "ARCHIVED"]);

async function listGoals(req, res) {
  const goals = await prisma.savingsGoal.findMany({
    where: { userId: req.user.id, status: { not: "ARCHIVED" } },
    include: { account: accountSelect },
    orderBy: { createdAt: "asc" },
  });
  res.json({ goals: goals.map(toGoal) });
}

async function createGoal(req, res) {
  const userId = req.user.id;
  const name = String(req.body.name ?? "").trim();
  if (!name) return res.status(400).json({ message: "name is required" });

  const targetAmount = parseTarget(req.body.targetAmount);
  if (targetAmount === null) return res.status(400).json({ message: "targetAmount must be a positive number" });

  const currentAmount = parseCurrent(req.body.currentAmount);
  if (currentAmount === null) return res.status(400).json({ message: "currentAmount can't be negative" });

  const targetDate = parseTargetDate(req.body.targetDate);
  if (targetDate.error) return res.status(400).json({ message: targetDate.error });

  const accountId = req.body.accountId || null;
  const problem = await checkAccount(accountId, userId);
  if (problem) return res.status(400).json({ message: problem });

  const goal = await prisma.savingsGoal.create({
    data: { userId, name, targetAmount, currentAmount, targetDate: targetDate.value, accountId },
    include: { account: accountSelect },
  });
  res.status(201).json({ goal: toGoal(goal) });
}

async function updateGoal(req, res) {
  const userId = req.user.id;
  const existing = await prisma.savingsGoal.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) return res.status(404).json({ message: "Goal not found" });

  const data = {};
  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (!name) return res.status(400).json({ message: "name can't be empty" });
    data.name = name;
  }
  if (req.body.targetAmount !== undefined) {
    const targetAmount = parseTarget(req.body.targetAmount);
    if (targetAmount === null) return res.status(400).json({ message: "targetAmount must be a positive number" });
    data.targetAmount = targetAmount;
  }
  if (req.body.currentAmount !== undefined) {
    const currentAmount = parseCurrent(req.body.currentAmount);
    if (currentAmount === null) return res.status(400).json({ message: "currentAmount can't be negative" });
    data.currentAmount = currentAmount;
  }
  if (req.body.targetDate !== undefined) {
    const targetDate = parseTargetDate(req.body.targetDate);
    if (targetDate.error) return res.status(400).json({ message: targetDate.error });
    data.targetDate = targetDate.value;
  }
  if (req.body.accountId !== undefined) {
    const accountId = req.body.accountId || null;
    const problem = await checkAccount(accountId, userId);
    if (problem) return res.status(400).json({ message: problem });
    data.accountId = accountId;
  }
  if (req.body.status !== undefined) {
    if (!STATUSES.has(req.body.status)) return res.status(400).json({ message: "Unknown status" });
    data.status = req.body.status;
  }

  const goal = await prisma.savingsGoal.update({
    where: { id: existing.id },
    data,
    include: { account: accountSelect },
  });
  res.json({ goal: toGoal(goal) });
}

async function deleteGoal(req, res) {
  const existing = await prisma.savingsGoal.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!existing) return res.status(404).json({ message: "Goal not found" });
  await prisma.savingsGoal.delete({ where: { id: existing.id } });
  res.json({ message: "Goal deleted" });
}

module.exports = { listGoals, createGoal, updateGoal, deleteGoal };
