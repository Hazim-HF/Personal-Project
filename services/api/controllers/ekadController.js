const prisma = require("../prisma/client");
const { rsvpOpen } = require("../lib/ekadContent");

// Public e-kad endpoints: no login. Only PUBLISHED cards are visible, the
// guest list and phone numbers are never exposed, and writes are rate-limited
// per visitor with a honeypot field ("website") to turn away simple bots.

const WRITE_LIMIT = 20;
const WRITE_WINDOW_MS = 10 * 60 * 1000;
const writes = new Map(); // `${ip}|${slug}` -> timestamps

function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.ip || "unknown";
}

function rateLimited(req) {
  const key = `${clientIp(req)}|${req.params.slug}`;
  const now = Date.now();
  const recent = (writes.get(key) || []).filter((t) => now - t < WRITE_WINDOW_MS);
  recent.push(now);
  writes.set(key, recent);
  if (writes.size > 10000) writes.clear();
  return recent.length > WRITE_LIMIT;
}

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const isUuid = (value) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);

async function findPublishedCard(slug) {
  const card = await prisma.weddingCard.findUnique({ where: { slug: String(slug || "").toLowerCase() } });
  return card && card.status === "PUBLISHED" ? card : null;
}

function guardWrite(req, res) {
  if (req.body.website) {
    // Honeypot filled in: pretend it worked.
    res.status(201).json({ ok: true });
    return false;
  }
  if (rateLimited(req)) {
    res.status(429).json({ message: "Too many submissions, please try again later" });
    return false;
  }
  return true;
}

async function getCard(req, res) {
  const card = await findPublishedCard(req.params.slug);
  if (!card) return res.status(404).json({ message: "Invitation not found" });

  const [wedding, wishes, gifts, guest] = await Promise.all([
    prisma.wedding.findUnique({ where: { id: card.weddingId } }),
    card.content.wishesEnabled
      ? prisma.weddingWish.findMany({
          where: { weddingId: card.weddingId, hidden: false },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : [],
    card.content.giftsEnabled
      ? prisma.weddingGift.findMany({ where: { weddingId: card.weddingId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })
      : [],
    isUuid(req.query.g)
      ? prisma.weddingGuest.findFirst({ where: { inviteToken: req.query.g, weddingId: card.weddingId } })
      : null,
  ]);

  res.json({
    card: { slug: card.slug, theme: card.theme, content: card.content },
    couple: { brideName: wedding.brideName, groomName: wedding.groomName, weddingDate: wedding.weddingDate },
    wishes: wishes.map((w) => ({ id: w.id, guestName: w.guestName, message: w.message, createdAt: w.createdAt })),
    gifts: gifts.map((g) => ({ id: g.id, name: g.name, link: g.link, note: g.note, claimed: Boolean(g.claimedBy) })),
    guest: guest && { name: guest.name, pax: guest.pax, rsvpStatus: guest.rsvpStatus, rsvpPax: guest.rsvpPax },
    rsvpOpen: rsvpOpen(card.content),
  });
}

async function submitRsvp(req, res) {
  const card = await findPublishedCard(req.params.slug);
  if (!card) return res.status(404).json({ message: "Invitation not found" });
  if (!guardWrite(req, res)) return;
  if (!rsvpOpen(card.content)) return res.status(400).json({ message: "RSVP is closed" });

  const status = req.body.status;
  if (!["ATTENDING", "DECLINED"].includes(status)) return res.status(400).json({ message: "Choose whether you're attending" });
  const maxPax = card.content.rsvp?.maxPax ?? 5;
  const pax = status === "ATTENDING" ? Number.parseInt(req.body.pax, 10) : 0;
  if (status === "ATTENDING" && (!Number.isFinite(pax) || pax < 1 || pax > maxPax)) {
    return res.status(400).json({ message: `Number of guests must be between 1 and ${maxPax}` });
  }
  const note = str(req.body.note, 300) || null;
  const phone = str(req.body.phone, 20).replace(/[^\d+]/g, "") || null;
  const rsvp = { rsvpStatus: status, rsvpPax: pax, rsvpNote: note, rsvpAt: new Date() };

  // Personal link: answer for that invited guest.
  if (isUuid(req.body.token)) {
    const invited = await prisma.weddingGuest.findFirst({ where: { inviteToken: req.body.token, weddingId: card.weddingId } });
    if (invited) {
      await prisma.weddingGuest.update({ where: { id: invited.id }, data: { ...rsvp, phone: phone ?? invited.phone } });
      return res.status(201).json({ ok: true, name: invited.name });
    }
  }

  const name = str(req.body.name, 80);
  if (!name) return res.status(400).json({ message: "Please enter your name" });

  // Public link: a repeat answer (same phone, or same name from the e-kad)
  // updates the earlier one instead of adding a duplicate guest.
  const existing = await prisma.weddingGuest.findFirst({
    where: {
      weddingId: card.weddingId,
      OR: [
        ...(phone ? [{ phone }] : []),
        { source: "EKAD", name: { equals: name, mode: "insensitive" } },
      ],
    },
  });
  if (existing) {
    await prisma.weddingGuest.update({ where: { id: existing.id }, data: { ...rsvp, phone: phone ?? existing.phone } });
  } else {
    await prisma.weddingGuest.create({
      data: { weddingId: card.weddingId, name, phone, pax: Math.max(pax, 1), source: "EKAD", ...rsvp },
    });
  }
  res.status(201).json({ ok: true, name });
}

async function submitWish(req, res) {
  const card = await findPublishedCard(req.params.slug);
  if (!card) return res.status(404).json({ message: "Invitation not found" });
  if (!card.content.wishesEnabled) return res.status(400).json({ message: "Wishes are turned off" });
  if (!guardWrite(req, res)) return;

  const guestName = str(req.body.name, 60);
  const message = str(req.body.message, 500);
  if (!guestName || !message) return res.status(400).json({ message: "Please enter your name and a message" });

  const wish = await prisma.weddingWish.create({ data: { weddingId: card.weddingId, guestName, message } });
  res.status(201).json({ wish: { id: wish.id, guestName, message, createdAt: wish.createdAt } });
}

async function claimGift(req, res) {
  const card = await findPublishedCard(req.params.slug);
  if (!card) return res.status(404).json({ message: "Invitation not found" });
  if (!card.content.giftsEnabled) return res.status(400).json({ message: "The gift list is turned off" });
  if (!guardWrite(req, res)) return;

  const name = str(req.body.name, 60);
  if (!name) return res.status(400).json({ message: "Please enter your name" });
  if (!isUuid(req.params.giftId)) return res.status(404).json({ message: "Gift not found" });

  // Only claims an unclaimed gift, so two guests can't both take it.
  const { count } = await prisma.weddingGift.updateMany({
    where: { id: req.params.giftId, weddingId: card.weddingId, claimedBy: null },
    data: { claimedBy: name, claimedAt: new Date() },
  });
  if (!count) return res.status(409).json({ message: "Someone has already chosen this gift" });
  res.status(201).json({ ok: true });
}

module.exports = { getCard, submitRsvp, submitWish, claimGift };
