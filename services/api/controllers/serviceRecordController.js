const prisma = require("../prisma/client");

const SERVICE_CATEGORIES = [
  "OIL_CHANGE",
  "FILTER",
  "BRAKES",
  "TIRES",
  "BELT",
  "BATTERY",
  "AIRCOND",
  "INSPECTION",
  "REPAIR",
  "OTHER",
];
const PAYMENT_METHODS = ["CASH", "CARD", "EWALLET", "TRANSFER", "OTHER"];
const MAX_ITEMS = 50;

const includeRelations = {
  vehicle: { select: { id: true, name: true, plateNumber: true } },
  items: { orderBy: { sortOrder: "asc" } },
};

function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

// Turns a request body into the fields of a visit and its items, or throws a
// 400. A body without `items` is the old single-job shape (category, title,
// cost) and becomes a one-item visit.
function parseVisit(body) {
  const { date, mileage, workshop, notes, nextDueDate, nextDueMileage, paymentMethod } = body;

  // Blank is allowed: old receipts don't always show the odometer.
  const mileageNum = mileage === undefined || mileage === "" || mileage === null ? null : Number(mileage);
  if (mileageNum !== null && (!Number.isInteger(mileageNum) || mileageNum < 0)) {
    throw badRequest("mileage must be a whole number");
  }

  const rawItems = Array.isArray(body.items)
    ? body.items
    : body.title || body.category
      ? [{ category: body.category, name: body.title, cost: body.cost }]
      : [];

  if (rawItems.length === 0) throw badRequest("Add at least one item");
  if (rawItems.length > MAX_ITEMS) throw badRequest(`A visit can have at most ${MAX_ITEMS} items`);

  const items = rawItems.map((item, index) => {
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    if (!name) throw badRequest(`Item ${index + 1} needs a name`);
    if (!SERVICE_CATEGORIES.includes(item.category)) {
      throw badRequest(`Item ${index + 1}: category must be one of: ${SERVICE_CATEGORIES.join(", ")}`);
    }
    const cost = item.cost === undefined || item.cost === "" || item.cost === null ? 0 : Number(item.cost);
    if (!Number.isFinite(cost) || cost < 0) throw badRequest(`Item ${index + 1}: cost must be zero or more`);
    return { category: item.category, name, cost: Math.round(cost * 100) / 100, sortOrder: index };
  });

  const serviceDate = date ? parseDate(date) : new Date();
  if (!serviceDate) throw badRequest("date is invalid");

  const nextDate = nextDueDate ? parseDate(nextDueDate) : null;
  if (nextDueDate && !nextDate) throw badRequest("nextDueDate is invalid");

  const nextMileage =
    nextDueMileage === undefined || nextDueMileage === "" || nextDueMileage === null ? null : Number(nextDueMileage);
  if (nextMileage !== null && (!Number.isInteger(nextMileage) || nextMileage < 0)) {
    throw badRequest("nextDueMileage must be a whole number");
  }

  if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod)) {
    throw badRequest(`paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}`);
  }

  const total = items.reduce((sum, item) => sum + item.cost, 0);

  return {
    record: {
      // The first item and the joined names stand in for the visit wherever a
      // single category / title is shown (reminders, dashboard).
      category: items[0].category,
      title: items.map((item) => item.name).join(", ").slice(0, 500),
      date: serviceDate,
      mileage: mileageNum,
      cost: Math.round(total * 100) / 100,
      workshop: workshop ? String(workshop).trim() || null : null,
      notes: notes ? String(notes) : null,
      nextDueDate: nextDate,
      nextDueMileage: nextMileage,
      paymentMethod: paymentMethod || null,
    },
    items,
  };
}

function handleError(res, err) {
  if (err.status === 400) return res.status(400).json({ message: err.message });
  throw err;
}

async function listServiceRecords(req, res) {
  const where = { userId: req.user.id };
  if (req.query.vehicleId) where.vehicleId = req.query.vehicleId;

  const serviceRecords = await prisma.serviceRecord.findMany({
    where,
    include: includeRelations,
    orderBy: { date: "desc" },
    take: 500,
  });

  res.json({ serviceRecords });
}

async function getServiceRecord(req, res) {
  const serviceRecord = await prisma.serviceRecord.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: includeRelations,
  });
  if (!serviceRecord) return res.status(404).json({ message: "Service record not found" });
  res.json({ serviceRecord });
}

// Keep the vehicle's odometer at the highest reading we've seen.
async function bumpMileage(tx, vehicle, mileage) {
  if (mileage !== null && mileage > vehicle.mileage) {
    await tx.vehicle.update({ where: { id: vehicle.id }, data: { mileage } });
  }
}

async function createServiceRecord(req, res) {
  let visit;
  try {
    visit = parseVisit(req.body);
  } catch (err) {
    return handleError(res, err);
  }

  const { vehicleId } = req.body;
  if (!vehicleId) return res.status(400).json({ message: "vehicleId is required" });

  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, userId: req.user.id } });
  if (!vehicle) return res.status(404).json({ message: "Vehicle not found" });

  const serviceRecord = await prisma.$transaction(async (tx) => {
    const record = await tx.serviceRecord.create({
      data: {
        ...visit.record,
        userId: req.user.id,
        vehicleId,
        items: { create: visit.items },
      },
      include: includeRelations,
    });
    await bumpMileage(tx, vehicle, visit.record.mileage);
    return record;
  });

  res.status(201).json({ serviceRecord });
}

async function updateServiceRecord(req, res) {
  let visit;
  try {
    visit = parseVisit(req.body);
  } catch (err) {
    return handleError(res, err);
  }

  const existing = await prisma.serviceRecord.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: { vehicle: true },
  });
  if (!existing) return res.status(404).json({ message: "Service record not found" });

  const serviceRecord = await prisma.$transaction(async (tx) => {
    await tx.serviceItem.deleteMany({ where: { serviceRecordId: existing.id } });
    const record = await tx.serviceRecord.update({
      where: { id: existing.id },
      data: { ...visit.record, items: { create: visit.items } },
      include: includeRelations,
    });
    await bumpMileage(tx, existing.vehicle, visit.record.mileage);
    return record;
  });

  res.json({ serviceRecord });
}

async function deleteServiceRecord(req, res) {
  const { count } = await prisma.serviceRecord.deleteMany({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (count === 0) return res.status(404).json({ message: "Service record not found" });
  res.json({ message: "Service record deleted" });
}

module.exports = {
  listServiceRecords,
  getServiceRecord,
  createServiceRecord,
  updateServiceRecord,
  deleteServiceRecord,
  SERVICE_CATEGORIES,
  PAYMENT_METHODS,
};
