const { prisma, LedgerError, handled, text } = require("../lib/ledger");

const CATEGORY_TYPES = ["INCOME", "EXPENSE"];

async function listCategories(req, res) {
  const categories = await prisma.category.findMany({
    where: {
      OR: [{ userId: null }, { userId: req.user.id }],
    },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });

  res.json({ categories });
}

async function assertNameFree(userId, type, name, exceptId) {
  const taken = await prisma.category.findFirst({
    where: {
      OR: [{ userId: null }, { userId }],
      type,
      name: { equals: name, mode: "insensitive" },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
  if (taken) throw new LedgerError(`There is already a category called ${taken.name}`, 409);
}

// The built-in categories (no owner) are shared, so only your own can change.
async function findOwn(req) {
  const category = await prisma.category.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!category) throw new LedgerError("Only categories you added can be changed", 404);
  return category;
}

const createCategory = handled(async (req, res) => {
  const name = text(req.body.name, 60);
  if (!name) throw new LedgerError("name is required");
  if (!CATEGORY_TYPES.includes(req.body.type)) {
    throw new LedgerError(`type must be one of: ${CATEGORY_TYPES.join(", ")}`);
  }
  await assertNameFree(req.user.id, req.body.type, name);
  const category = await prisma.category.create({
    data: { userId: req.user.id, name, type: req.body.type, icon: text(req.body.icon, 8) },
  });
  res.status(201).json({ category });
});

const updateCategory = handled(async (req, res) => {
  const existing = await findOwn(req);
  const data = {};
  if (req.body.name !== undefined) {
    data.name = text(req.body.name, 60);
    if (!data.name) throw new LedgerError("name is required");
    await assertNameFree(req.user.id, existing.type, data.name, existing.id);
  }
  if (req.body.icon !== undefined) data.icon = text(req.body.icon, 8);
  const category = await prisma.category.update({ where: { id: existing.id }, data });
  res.json({ category });
});

// Its transactions stay, uncategorized. Its budgets go: without a category
// they would turn into overall budgets.
const deleteCategory = handled(async (req, res) => {
  const existing = await findOwn(req);
  await prisma.$transaction([
    prisma.budget.deleteMany({ where: { categoryId: existing.id, userId: req.user.id } }),
    prisma.category.delete({ where: { id: existing.id } }),
  ]);
  res.json({ message: "Category deleted" });
});

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };
