const express = require("express");
const { listClaims, createClaim, updateClaim, deleteClaim } = require("../controllers/taxClaimController");

const router = express.Router();

router.get("/", listClaims);
router.post("/", createClaim);
router.patch("/:id", updateClaim);
router.delete("/:id", deleteClaim);

module.exports = router;
