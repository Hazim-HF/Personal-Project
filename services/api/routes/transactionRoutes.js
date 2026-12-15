const express = require("express");
const {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  bulkTransactions,
} = require("../controllers/transactionController");

const router = express.Router();

router.get("/", listTransactions);
router.post("/", createTransaction);
router.post("/bulk", bulkTransactions);
router.patch("/:id", updateTransaction);
router.delete("/:id", deleteTransaction);

module.exports = router;
