const express = require("express");
const c = require("../controllers/weddingController");
const taaruf = require("../controllers/taarufController");

const router = express.Router();

router.get("/", c.getWedding);
router.post("/", c.createWedding);
router.put("/", c.updateWedding);
router.delete("/", c.deleteWedding);
router.post("/templates", c.restoreTemplates);

router.post("/tasks", c.createTask);
router.patch("/tasks/:id", c.updateTask);
router.delete("/tasks/:id", c.deleteTask);

router.post("/guests", c.createGuest);
router.post("/guests/import", c.importGuests);
router.patch("/guests/:id", c.updateGuest);
router.delete("/guests/:id", c.deleteGuest);

router.put("/card", c.updateCard);

router.patch("/wishes/:id", c.updateWish);
router.delete("/wishes/:id", c.deleteWish);

router.post("/gifts", c.createGift);
router.patch("/gifts/:id", c.updateGift);
router.delete("/gifts/:id", c.deleteGift);

router.post("/notes", c.createNote);
router.patch("/notes/:id", c.updateNote);
router.delete("/notes/:id", c.deleteNote);

// Taaruf notebook (private to the planner)
router.get("/taaruf", taaruf.getTaaruf);
router.post("/taaruf/questions", taaruf.createQuestion);
router.patch("/taaruf/questions/:id", taaruf.updateQuestion);
router.delete("/taaruf/questions/:id", taaruf.deleteQuestion);
router.post("/taaruf/candidates", taaruf.createCandidate);
router.patch("/taaruf/candidates/:id", taaruf.updateCandidate);
router.delete("/taaruf/candidates/:id", taaruf.deleteCandidate);
router.put("/taaruf/answers", taaruf.saveAnswer);
router.post("/taaruf/notes", taaruf.createNote);
router.patch("/taaruf/notes/:id", taaruf.updateNote);
router.delete("/taaruf/notes/:id", taaruf.deleteNote);

module.exports = router;
