const express = require("express");
const {
  listServiceRecords,
  getServiceRecord,
  createServiceRecord,
  updateServiceRecord,
  deleteServiceRecord,
} = require("../controllers/serviceRecordController");

const router = express.Router();

router.get("/", listServiceRecords);
router.post("/", createServiceRecord);
router.get("/:id", getServiceRecord);
router.put("/:id", updateServiceRecord);
router.delete("/:id", deleteServiceRecord);

module.exports = router;
