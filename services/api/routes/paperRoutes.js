const express = require("express");
const {
  getPortfolio,
  createTrade,
  deleteTrade,
  updateAccount,
  getQuotes,
  searchSymbols,
} = require("../controllers/paperController");

const router = express.Router();

router.get("/", getPortfolio);
router.post("/trades", createTrade);
router.delete("/trades/:id", deleteTrade);
router.put("/accounts/:currency", updateAccount);
router.get("/quotes", getQuotes);
router.get("/search", searchSymbols);

module.exports = router;
