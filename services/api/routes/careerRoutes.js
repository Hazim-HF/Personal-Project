const express = require("express");
const career = require("../controllers/careerController");

const router = express.Router();

router.get("/", career.getCareer);

router.post("/companies", career.createCompany);
router.patch("/companies/:id", career.updateCompany);
router.delete("/companies/:id", career.deleteCompany);

router.post("/perks", career.createPerk);
router.patch("/perks/:id", career.updatePerk);
router.delete("/perks/:id", career.deletePerk);

router.post("/agencies", career.createAgency);
router.patch("/agencies/:id", career.updateAgency);
router.delete("/agencies/:id", career.deleteAgency);

router.post("/sites", career.createSite);
router.patch("/sites/:id", career.updateSite);
router.delete("/sites/:id", career.deleteSite);

router.post("/notes", career.createNote);
router.patch("/notes/:id", career.updateNote);
router.delete("/notes/:id", career.deleteNote);

module.exports = router;
