const express = require("express");
const life = require("../controllers/lifeController");

const router = express.Router();

router.get("/", life.getLife);

router.post("/targets", life.createTarget);
router.patch("/targets/:id", life.updateTarget);
router.delete("/targets/:id", life.deleteTarget);

router.post("/habits", life.createHabit);
router.patch("/habits/:id", life.updateHabit);
router.delete("/habits/:id", life.deleteHabit);

router.put("/checkins", life.setCheckin);
router.put("/week-notes", life.setWeekNote);

router.post("/doas", life.createDoa);
router.patch("/doas/:id", life.updateDoa);
router.delete("/doas/:id", life.deleteDoa);

router.post("/wishes", life.createWish);
router.patch("/wishes/:id", life.updateWish);
router.delete("/wishes/:id", life.deleteWish);

router.post("/bucket", life.createBucketItem);
router.patch("/bucket/:id", life.updateBucketItem);
router.delete("/bucket/:id", life.deleteBucketItem);

router.post("/notes", life.createNote);
router.patch("/notes/:id", life.updateNote);
router.delete("/notes/:id", life.deleteNote);

router.put("/health", life.setHealthProfile);
router.put("/weights", life.saveWeight);
router.delete("/weights/:id", life.deleteWeight);

router.post("/fitness-tests", life.createFitnessTest);
router.patch("/fitness-tests/:id", life.updateFitnessTest);
router.delete("/fitness-tests/:id", life.deleteFitnessTest);

module.exports = router;
