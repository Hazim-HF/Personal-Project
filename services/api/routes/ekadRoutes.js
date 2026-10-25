const express = require("express");
const { getCard, submitRsvp, submitWish, claimGift } = require("../controllers/ekadController");

// Public (no login): what guests use from the e-kad link.
const router = express.Router();

router.get("/:slug", getCard);
router.post("/:slug/rsvp", submitRsvp);
router.post("/:slug/wishes", submitWish);
router.post("/:slug/gifts/:giftId/claim", claimGift);

module.exports = router;
