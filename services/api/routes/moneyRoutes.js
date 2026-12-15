const express = require("express");
const money = require("../controllers/moneyController");

const router = express.Router();

router.get("/", money.getMoney);
router.get("/preferences", money.getPreferences);
router.get("/backup", money.getBackup);
router.put("/settings", money.saveSettings);

router.put("/pay-rates", money.savePayRate);
router.delete("/pay-rates/:id", money.deletePayRate);

router.post("/albums", money.saveAlbum);
router.patch("/albums/:id", money.saveAlbum);
router.delete("/albums/:id", money.deleteAlbum);

router.post("/items", money.saveItem);
router.patch("/items/:id", money.saveItem);
router.delete("/items/:id", money.deleteItem);

router.post("/shares", money.createShares);
router.post("/shares/pay", money.payShares);
router.patch("/shares/:id", money.updateShare);
router.delete("/shares/:id", money.deleteShare);

router.post("/plans", money.savePlan);
router.patch("/plans/:id", money.savePlan);
router.delete("/plans/:id", money.deletePlan);

router.post("/planned", money.savePlanned);
router.patch("/planned/:id", money.savePlanned);
router.delete("/planned/:id", money.deletePlanned);

module.exports = router;
