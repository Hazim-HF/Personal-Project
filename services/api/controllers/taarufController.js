const prisma = require("../prisma/client");

// Taaruf notebook: questions for a prospective spouse, the candidates they are
// asked to, how each answer went, the user's own answers ("persiapan diri")
// and related notes. Private to the planner: nothing here reaches the e-kad.

const PRIORITIES = ["WAJIB", "PENTING", "BONUS"];
const TIMINGS = ["AWAL", "PERTENGAHAN", "SEBELUM_RISIK"];
const SELF_STATUSES = ["READY", "WORK", "UNSURE"];
const ANSWER_STATUSES = ["ASKED", "MATCH", "DISCUSS", "RED_FLAG"];
const NOTE_KINDS = ["NOTE", "CHECKLIST", "AFTER_NIKAH"];
const VERDICTS = ["YES", "NO"];

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

function dateOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

const serializeQuestion = (q) => ({
  id: q.id,
  text: q.text,
  category: q.category,
  priority: q.priority,
  timing: q.timing,
  notRecommended: q.notRecommended,
  selfStatus: q.selfStatus,
  selfAnswer: q.selfAnswer,
  selfPlan: q.selfPlan,
  sortOrder: q.sortOrder,
});

const serializeCandidate = (c) => ({
  id: c.id,
  name: c.name,
  note: c.note,
  checklist: c.checklist && typeof c.checklist === "object" ? c.checklist : {},
  sortOrder: c.sortOrder,
});

const serializeAnswer = (a) => ({
  id: a.id,
  questionId: a.questionId,
  candidateId: a.candidateId,
  status: a.status,
  answer: a.answer,
  note: a.note,
  askedAt: a.askedAt,
  updatedAt: a.updatedAt,
});

const serializeNote = (n) => ({
  id: n.id,
  kind: n.kind,
  title: n.title,
  body: n.body,
  source: n.source,
  noteDate: n.noteDate,
  sortOrder: n.sortOrder,
  updatedAt: n.updatedAt,
});

async function requireWedding(req, res) {
  const wedding = await prisma.wedding.findUnique({ where: { userId: req.user.id }, select: { id: true } });
  if (!wedding) res.status(404).json({ message: "Create your wedding first" });
  return wedding;
}

async function nextSortOrder(model, weddingId) {
  const last = await prisma[model].aggregate({ where: { weddingId }, _max: { sortOrder: true } });
  return (last._max.sortOrder ?? 0) + 1;
}

// ---------------------------------------------------------------------------
// Everything for the notebook page in one call.

async function getTaaruf(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const weddingId = wedding.id;
  const [questions, candidates, answers, notes] = await Promise.all([
    prisma.taarufQuestion.findMany({ where: { weddingId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.taarufCandidate.findMany({ where: { weddingId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.taarufAnswer.findMany({ where: { candidate: { weddingId } } }),
    prisma.taarufNote.findMany({ where: { weddingId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);
  res.json({
    questions: questions.map(serializeQuestion),
    candidates: candidates.map(serializeCandidate),
    answers: answers.map(serializeAnswer),
    notes: notes.map(serializeNote),
  });
}

// ---------------------------------------------------------------------------
// Questions

function questionFields(body, { partial }) {
  const data = {};
  if (body.text !== undefined || !partial) {
    data.text = str(body.text, 500);
    if (!data.text) return { error: "text is required" };
  }
  if (body.category !== undefined || !partial) {
    data.category = str(body.category, 60);
    if (!data.category) return { error: "category is required" };
  }
  if (body.priority !== undefined || !partial) {
    if (!PRIORITIES.includes(body.priority)) return { error: `priority must be one of ${PRIORITIES.join(", ")}` };
    data.priority = body.priority;
  }
  if (body.timing !== undefined || !partial) {
    if (!TIMINGS.includes(body.timing)) return { error: `timing must be one of ${TIMINGS.join(", ")}` };
    data.timing = body.timing;
  }
  if (body.notRecommended !== undefined) data.notRecommended = Boolean(body.notRecommended);
  if (body.selfStatus !== undefined) {
    if (body.selfStatus !== null && !SELF_STATUSES.includes(body.selfStatus)) {
      return { error: `selfStatus must be one of ${SELF_STATUSES.join(", ")} or null` };
    }
    data.selfStatus = body.selfStatus;
  }
  if (body.selfAnswer !== undefined) data.selfAnswer = text(body.selfAnswer, 5000);
  if (body.selfPlan !== undefined) data.selfPlan = text(body.selfPlan, 5000);
  return { data };
}

async function createQuestion(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { data, error } = questionFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const question = await prisma.taarufQuestion.create({
    data: { ...data, weddingId: wedding.id, sortOrder: await nextSortOrder("taarufQuestion", wedding.id) },
  });
  res.status(201).json({ question: serializeQuestion(question) });
}

async function updateQuestion(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const existing = await prisma.taarufQuestion.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!existing) return res.status(404).json({ message: "Question not found" });
  const { data, error } = questionFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const question = await prisma.taarufQuestion.update({ where: { id: existing.id }, data });
  res.json({ question: serializeQuestion(question) });
}

async function deleteQuestion(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.taarufQuestion.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Question not found" });
  res.json({ message: "Question deleted" });
}

// ---------------------------------------------------------------------------
// Candidates

async function candidateFields(body, weddingId, { partial }) {
  const data = {};
  if (body.name !== undefined || !partial) {
    data.name = str(body.name, 60);
    if (!data.name) return { error: "name is required" };
  }
  if (body.note !== undefined) data.note = text(body.note, 2000);
  if (body.checklist !== undefined) {
    if (!body.checklist || typeof body.checklist !== "object" || Array.isArray(body.checklist)) {
      return { error: "checklist must be an object" };
    }
    // Keep only verdicts for this wedding's own checklist criteria.
    const criteria = await prisma.taarufNote.findMany({ where: { weddingId, kind: "CHECKLIST" }, select: { id: true } });
    const ids = new Set(criteria.map((c) => c.id));
    data.checklist = Object.fromEntries(
      Object.entries(body.checklist).filter(([id, verdict]) => ids.has(id) && VERDICTS.includes(verdict))
    );
  }
  return { data };
}

async function createCandidate(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { data, error } = await candidateFields(req.body, wedding.id, { partial: false });
  if (error) return res.status(400).json({ message: error });
  const candidate = await prisma.taarufCandidate.create({
    data: { ...data, weddingId: wedding.id, sortOrder: await nextSortOrder("taarufCandidate", wedding.id) },
  });
  res.status(201).json({ candidate: serializeCandidate(candidate) });
}

async function updateCandidate(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const existing = await prisma.taarufCandidate.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!existing) return res.status(404).json({ message: "Candidate not found" });
  const { data, error } = await candidateFields(req.body, wedding.id, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const candidate = await prisma.taarufCandidate.update({ where: { id: existing.id }, data });
  res.json({ candidate: serializeCandidate(candidate) });
}

// Also removes every answer logged for the candidate.
async function deleteCandidate(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.taarufCandidate.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Candidate not found" });
  res.json({ message: "Candidate deleted" });
}

// ---------------------------------------------------------------------------
// Answers: one per question and candidate. status null clears the entry.

async function saveAnswer(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { questionId, candidateId } = req.body;
  if (typeof questionId !== "string" || typeof candidateId !== "string") {
    return res.status(400).json({ message: "questionId and candidateId are required" });
  }
  const [question, candidate] = await Promise.all([
    prisma.taarufQuestion.findFirst({ where: { id: questionId, weddingId: wedding.id }, select: { id: true } }),
    prisma.taarufCandidate.findFirst({ where: { id: candidateId, weddingId: wedding.id }, select: { id: true } }),
  ]);
  if (!question || !candidate) return res.status(404).json({ message: "Question or candidate not found" });

  const where = { questionId_candidateId: { questionId, candidateId } };
  if (req.body.status === null) {
    await prisma.taarufAnswer.deleteMany({ where: { questionId, candidateId } });
    return res.json({ answer: null });
  }

  const data = {};
  if (req.body.status !== undefined) {
    if (!ANSWER_STATUSES.includes(req.body.status)) {
      return res.status(400).json({ message: `status must be one of ${ANSWER_STATUSES.join(", ")} or null` });
    }
    data.status = req.body.status;
  }
  if (req.body.answer !== undefined) data.answer = text(req.body.answer, 5000);
  if (req.body.note !== undefined) data.note = text(req.body.note, 2000);
  if (req.body.askedAt !== undefined) {
    const d = dateOrNull(req.body.askedAt);
    if (d === undefined) return res.status(400).json({ message: "askedAt is invalid" });
    data.askedAt = d;
  }

  const answer = await prisma.taarufAnswer.upsert({
    where,
    // Recording anything about a question means it has been asked.
    create: { status: "ASKED", askedAt: new Date(), ...data, questionId, candidateId },
    update: data,
  });
  res.json({ answer: serializeAnswer(answer) });
}

// ---------------------------------------------------------------------------
// Notes, checklist criteria and after-nikah references

function noteFields(body, { partial }) {
  const data = {};
  if (body.kind !== undefined || !partial) {
    if (!NOTE_KINDS.includes(body.kind)) return { error: `kind must be one of ${NOTE_KINDS.join(", ")}` };
    data.kind = body.kind;
  }
  if (body.title !== undefined) data.title = str(body.title, 160);
  if (body.body !== undefined) data.body = text(body.body, 5000);
  if (body.source !== undefined) data.source = str(body.source, 200) || null;
  if (body.noteDate !== undefined) {
    const d = dateOrNull(body.noteDate);
    if (d === undefined) return { error: "noteDate is invalid" };
    data.noteDate = d;
  }
  return { data };
}

async function createNote(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { data, error } = noteFields(req.body, { partial: false });
  if (error) return res.status(400).json({ message: error });
  if (!data.title && !data.body?.trim()) return res.status(400).json({ message: "Write a title or some text" });
  const note = await prisma.taarufNote.create({
    data: { ...data, weddingId: wedding.id, sortOrder: await nextSortOrder("taarufNote", wedding.id) },
  });
  res.status(201).json({ note: serializeNote(note) });
}

async function updateNote(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const existing = await prisma.taarufNote.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!existing) return res.status(404).json({ message: "Note not found" });
  const { data, error } = noteFields(req.body, { partial: true });
  if (error) return res.status(400).json({ message: error });
  const title = data.title ?? existing.title;
  const body = data.body ?? existing.body;
  if (!title && !body.trim()) return res.status(400).json({ message: "Write a title or some text" });
  const note = await prisma.taarufNote.update({ where: { id: existing.id }, data });
  res.json({ note: serializeNote(note) });
}

async function deleteNote(req, res) {
  const wedding = await requireWedding(req, res);
  if (!wedding) return;
  const { count } = await prisma.taarufNote.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
  if (!count) return res.status(404).json({ message: "Note not found" });
  res.json({ message: "Note deleted" });
}

module.exports = {
  getTaaruf,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  createCandidate,
  updateCandidate,
  deleteCandidate,
  saveAnswer,
  createNote,
  updateNote,
  deleteNote,
};
