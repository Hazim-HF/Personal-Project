const express = require("express");
const { listAccounts, createAccount, updateAccount, fixBalance } = require("../controllers/accountController");

const router = express.Router();

router.get("/", listAccounts);
router.post("/", createAccount);
router.patch("/:id", updateAccount);
router.post("/:id/balance", fixBalance);

module.exports = router;
