const prisma = require("../prisma/client");

// Paper trading: one virtual-cash account per currency. Bursa Malaysia stocks
// (".KL") trade from the MYR account, US stocks (no suffix) from USD.
const CURRENCIES = ["MYR", "USD"];
const DEFAULT_STARTING_CASH = { MYR: 10000, USD: 10000 };
const SIDES = ["BUY", "SELL"];

// Yahoo Finance's public endpoints (free, unofficial, no key). They reject
// requests without a browser-like User-Agent.
const YAHOO_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
};
const QUOTE_TTL_MS = 60 * 1000;
const quoteCache = new Map(); // symbol -> { at, quote }

const round = (value, dp = 2) => Math.round(value * 10 ** dp) / 10 ** dp;

// "1155" -> "1155.KL" (Bursa stock code), "aapl" -> "AAPL".
function normalizeSymbol(raw) {
  const symbol = String(raw || "").trim().toUpperCase();
  if (/^\d{4}[A-Z0-9]*$/.test(symbol)) return `${symbol}.KL`;
  return symbol;
}

function currencyForSymbol(symbol) {
  if (/^[A-Z0-9]+\.KL$/.test(symbol)) return "MYR";
  if (/^[A-Z][A-Z0-9-]{0,9}$/.test(symbol)) return "USD";
  return null;
}

// Replays trades in date order with average-cost accounting. Returns the
// resulting cash/positions, or an error if the history is impossible (cash
// below zero or selling shares you don't hold at any point).
function replay(startingCash, trades) {
  const ordered = [...trades].sort(
    (a, b) => new Date(a.tradedAt) - new Date(b.tradedAt) || new Date(a.createdAt) - new Date(b.createdAt)
  );

  let cash = Number(startingCash);
  let realizedPnl = 0;
  let totalFees = 0;
  const positions = new Map();
  const tradeRealized = new Map();

  for (const t of ordered) {
    const qty = Number(t.quantity);
    const price = Number(t.price);
    const fee = Number(t.fee || 0);
    const pos = positions.get(t.symbol) || { symbol: t.symbol, name: t.name, quantity: 0, costBasis: 0, realizedPnl: 0 };
    if (t.name) pos.name = t.name;
    totalFees += fee;

    if (t.side === "BUY") {
      cash -= qty * price + fee;
      if (cash < -0.005) {
        return { error: `Not enough cash for the ${t.symbol} buy on ${new Date(t.tradedAt).toLocaleDateString("en-MY")}` };
      }
      pos.quantity += qty;
      pos.costBasis += qty * price + fee;
    } else {
      if (qty > pos.quantity + 1e-9) {
        return { error: `You'd be selling more ${t.symbol} than you hold on ${new Date(t.tradedAt).toLocaleDateString("en-MY")}` };
      }
      const avgCost = pos.quantity > 0 ? pos.costBasis / pos.quantity : 0;
      const realized = qty * price - fee - avgCost * qty;
      cash += qty * price - fee;
      pos.costBasis -= avgCost * qty;
      pos.quantity -= qty;
      pos.realizedPnl += realized;
      realizedPnl += realized;
      if (t.id) tradeRealized.set(t.id, round(realized));
      if (pos.quantity < 1e-9) {
        pos.quantity = 0;
        pos.costBasis = 0;
      }
    }
    positions.set(t.symbol, pos);
  }

  return {
    cash: round(cash),
    realizedPnl: round(realizedPnl),
    totalFees: round(totalFees),
    positions: [...positions.values()]
      .filter((p) => p.quantity > 0)
      .map((p) => ({
        symbol: p.symbol,
        name: p.name,
        quantity: round(p.quantity, 6),
        costBasis: round(p.costBasis),
        avgCost: round(p.costBasis / p.quantity, 4),
        realizedPnl: round(p.realizedPnl),
      })),
    tradeRealized,
  };
}

async function ensureAccounts(userId) {
  for (const currency of CURRENCIES) {
    await prisma.paperAccount.upsert({
      where: { userId_currency: { userId, currency } },
      update: {},
      create: { userId, currency, startingCash: DEFAULT_STARTING_CASH[currency] },
    });
  }
  return prisma.paperAccount.findMany({
    where: { userId },
    include: { trades: true },
    orderBy: { currency: "asc" },
  });
}

function serializeTrade(t, realized) {
  return {
    id: t.id,
    symbol: t.symbol,
    name: t.name,
    side: t.side,
    quantity: Number(t.quantity),
    price: Number(t.price),
    fee: Number(t.fee),
    note: t.note,
    tradedAt: t.tradedAt,
    realizedPnl: realized ?? null,
  };
}

async function getPortfolio(req, res) {
  const accounts = await ensureAccounts(req.user.id);

  res.json({
    accounts: accounts.map((account) => {
      const state = replay(account.startingCash, account.trades);
      return {
        id: account.id,
        currency: account.currency,
        startingCash: Number(account.startingCash),
        cash: state.cash,
        realizedPnl: state.realizedPnl,
        totalFees: state.totalFees,
        positions: state.positions,
        trades: [...account.trades]
          .sort((a, b) => new Date(b.tradedAt) - new Date(a.tradedAt) || new Date(b.createdAt) - new Date(a.createdAt))
          .map((t) => serializeTrade(t, state.tradeRealized?.get(t.id))),
      };
    }),
  });
}

async function createTrade(req, res) {
  const { side, quantity, price, fee, note, tradedAt, name } = req.body;
  const symbol = normalizeSymbol(req.body.symbol);

  const currency = currencyForSymbol(symbol);
  if (!currency) {
    return res.status(400).json({
      message: "Only Bursa Malaysia (e.g. 1155.KL) and US stocks (e.g. AAPL) are supported",
    });
  }
  if (!SIDES.includes(side)) {
    return res.status(400).json({ message: "side must be BUY or SELL" });
  }

  const qty = Number(quantity);
  const px = Number(price);
  const feeNum = fee === undefined || fee === "" ? 0 : Number(fee);
  if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ message: "quantity must be a positive number" });
  if (!Number.isFinite(px) || px <= 0) return res.status(400).json({ message: "price must be a positive number" });
  if (!Number.isFinite(feeNum) || feeNum < 0) return res.status(400).json({ message: "fee can't be negative" });

  const when = tradedAt ? new Date(tradedAt) : new Date();
  if (Number.isNaN(when.getTime())) return res.status(400).json({ message: "tradedAt is invalid" });
  if (when.getTime() > Date.now() + 60 * 1000) return res.status(400).json({ message: "A trade can't be in the future" });

  const [account] = (await ensureAccounts(req.user.id)).filter((a) => a.currency === currency);

  const draft = {
    symbol,
    name: name ? String(name).slice(0, 120) : null,
    side,
    quantity: qty,
    price: px,
    fee: feeNum,
    tradedAt: when,
    createdAt: new Date(),
  };
  const check = replay(account.startingCash, [...account.trades, draft]);
  if (check.error) return res.status(400).json({ message: check.error });

  const trade = await prisma.paperTrade.create({
    data: {
      userId: req.user.id,
      paperAccountId: account.id,
      symbol,
      name: draft.name,
      side,
      quantity: qty,
      price: px,
      fee: feeNum,
      note: note ? String(note).slice(0, 500) : null,
      tradedAt: when,
    },
  });

  res.status(201).json({ trade: serializeTrade(trade) });
}

async function deleteTrade(req, res) {
  const trade = await prisma.paperTrade.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: { paperAccount: { include: { trades: true } } },
  });
  if (!trade) return res.status(404).json({ message: "Trade not found" });

  const remaining = trade.paperAccount.trades.filter((t) => t.id !== trade.id);
  const check = replay(trade.paperAccount.startingCash, remaining);
  if (check.error) {
    return res.status(409).json({ message: `Can't delete this trade: ${check.error.charAt(0).toLowerCase()}${check.error.slice(1)}` });
  }

  await prisma.paperTrade.delete({ where: { id: trade.id } });
  res.json({ message: "Trade deleted" });
}

// Change a market's starting cash, or reset it (delete all its trades).
async function updateAccount(req, res) {
  const currency = String(req.params.currency || "").toUpperCase();
  if (!CURRENCIES.includes(currency)) return res.status(400).json({ message: "currency must be MYR or USD" });

  const startingCash = Number(req.body.startingCash);
  if (!Number.isFinite(startingCash) || startingCash <= 0) {
    return res.status(400).json({ message: "startingCash must be a positive number" });
  }

  const [account] = (await ensureAccounts(req.user.id)).filter((a) => a.currency === currency);

  if (req.body.reset) {
    await prisma.$transaction([
      prisma.paperTrade.deleteMany({ where: { paperAccountId: account.id } }),
      prisma.paperAccount.update({ where: { id: account.id }, data: { startingCash } }),
    ]);
    return res.json({ message: `${currency} portfolio reset` });
  }

  const check = replay(startingCash, account.trades);
  if (check.error) {
    return res.status(400).json({ message: `That starting cash is too low for your trades: ${check.error}` });
  }
  await prisma.paperAccount.update({ where: { id: account.id }, data: { startingCash } });
  res.json({ message: "Starting cash updated" });
}

async function fetchQuote(symbol) {
  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.at < QUOTE_TTL_MS) return cached.quote;

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`;
  const response = await fetch(url, { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json();
  const meta = body.chart?.result?.[0]?.meta;
  if (!meta || typeof meta.regularMarketPrice !== "number") throw new Error("No price");

  const previousClose = meta.chartPreviousClose ?? meta.previousClose ?? null;
  const quote = {
    symbol,
    name: meta.longName || meta.shortName || symbol,
    price: meta.regularMarketPrice,
    previousClose,
    change: previousClose ? round(meta.regularMarketPrice - previousClose, 4) : null,
    changePct: previousClose ? round(((meta.regularMarketPrice - previousClose) / previousClose) * 100, 2) : null,
    currency: meta.currency,
    exchange: meta.exchangeName,
    marketTime: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
  };
  quoteCache.set(symbol, { at: Date.now(), quote });
  return quote;
}

async function getQuotes(req, res) {
  const symbols = [...new Set(String(req.query.symbols || "").split(",").map(normalizeSymbol).filter(Boolean))].slice(0, 30);
  if (symbols.length === 0) return res.status(400).json({ message: "symbols is required" });

  const results = await Promise.allSettled(symbols.map(fetchQuote));
  const quotes = {};
  const errors = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") quotes[symbols[i]] = result.value;
    else errors.push(symbols[i]);
  });
  res.json({ quotes, errors });
}

async function searchSymbols(req, res) {
  const q = String(req.query.q || "").trim();
  if (q.length < 1) return res.json({ results: [] });

  try {
    const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`;
    const response = await fetch(url, { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    const results = (body.quotes || [])
      .filter((item) => ["EQUITY", "ETF"].includes(item.quoteType) && currencyForSymbol(item.symbol))
      .map((item) => ({
        symbol: item.symbol,
        name: item.longname || item.shortname || item.symbol,
        exchange: item.exchDisp || item.exchange,
        currency: currencyForSymbol(item.symbol),
      }))
      .slice(0, 8);
    res.json({ results });
  } catch {
    // Search is a convenience; the ticket still accepts a typed symbol.
    res.json({ results: [], unavailable: true });
  }
}

module.exports = {
  getPortfolio,
  createTrade,
  deleteTrade,
  updateAccount,
  getQuotes,
  searchSymbols,
  // exported for tests
  replay,
  normalizeSymbol,
  currencyForSymbol,
};
