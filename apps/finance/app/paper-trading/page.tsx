"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ApiError,
  createPaperTrade,
  deletePaperTrade,
  getMe,
  getPaperPortfolio,
  getQuotes,
  searchSymbols,
  updatePaperAccount,
  type PaperAccount,
  type PaperCurrency,
  type Quote,
  type SymbolMatch,
} from "@/lib/api";
import AppNav from "@/app/components/AppNav";
import { BarList } from "@/app/dashboard/charts";

const MARKETS: { currency: PaperCurrency; label: string; example: string }[] = [
  { currency: "MYR", label: "Bursa Malaysia", example: "e.g. Maybank, 1155, CIMB" },
  { currency: "USD", label: "US stocks", example: "e.g. AAPL, NVDA, Tesla" },
];

const QUOTE_REFRESH_MS = 60 * 1000;

// Mirrors the API: "1155" -> "1155.KL", "aapl" -> "AAPL".
function normalizeSymbol(raw: string) {
  const symbol = raw.trim().toUpperCase();
  return /^\d{4}[A-Z0-9]*$/.test(symbol) ? `${symbol}.KL` : symbol;
}

function marketOf(symbol: string): PaperCurrency | null {
  if (/^[A-Z0-9]+\.KL$/.test(symbol)) return "MYR";
  if (/^[A-Z][A-Z0-9-]{0,9}$/.test(symbol)) return "USD";
  return null;
}

function money(value: number, currency: PaperCurrency) {
  return new Intl.NumberFormat("en-MY", { style: "currency", currency }).format(value);
}

function signedMoney(value: number, currency: PaperCurrency) {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${money(Math.abs(value), currency)}`;
}

function pct(value: number) {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(2)}%`;
}

function pnlClass(value: number) {
  return value > 0 ? "text-emerald-400" : value < 0 ? "text-rose-400" : "text-slate-300";
}

// Typical Bursa online-broker charges: brokerage 0.08% (min RM8),
// clearing fee 0.03% (max RM1,000), stamp duty RM1.50 per RM1,000 or part
// (max RM1,000). US brokers are mostly commission-free.
function estimateFee(currency: PaperCurrency, value: number) {
  if (currency === "USD" || value <= 0) return 0;
  const brokerage = Math.max(8, value * 0.0008);
  const clearing = Math.min(value * 0.0003, 1000);
  const stamp = Math.min(Math.ceil(value / 1000) * 1.5, 1000);
  return Math.round((brokerage + clearing + stamp) * 100) / 100;
}

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/50 disabled:opacity-50";
const cardClass = "rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6";
const tileClass = "rounded-3xl border border-white/10 bg-white/5 p-5";

export default function PaperTradingPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<PaperAccount[]>([]);
  const [market, setMarket] = useState<PaperCurrency>("MYR");
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [quotesAt, setQuotesAt] = useState<Date | null>(null);
  const [quoteErrors, setQuoteErrors] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ symbol: string; name: string | null; side: "BUY" | "SELL"; quantity: number; key: number } | null>(null);

  const loadPortfolio = useCallback(async () => {
    const res = await getPaperPortfolio();
    setAccounts(res.accounts);
    return res.accounts;
  }, []);

  const refreshQuotes = useCallback(async (symbols: string[]) => {
    if (symbols.length === 0) return;
    setRefreshing(true);
    try {
      const res = await getQuotes(symbols);
      setQuotes((prev) => ({ ...prev, ...res.quotes }));
      setQuoteErrors(res.errors);
      setQuotesAt(new Date());
    } catch {
      setQuoteErrors(symbols);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      try {
        await getMe();
        await loadPortfolio();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "Failed to load your paper portfolio");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [router, loadPortfolio]);

  const account = accounts.find((a) => a.currency === market) ?? null;
  const heldSymbols = useMemo(
    () => accounts.flatMap((a) => a.positions.map((p) => p.symbol)).sort().join(","),
    [accounts]
  );

  // Live prices for everything you hold, refreshed every minute while the tab is visible.
  useEffect(() => {
    const symbols = heldSymbols ? heldSymbols.split(",") : [];
    if (symbols.length === 0) return;
    refreshQuotes(symbols);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refreshQuotes(symbols);
    }, QUOTE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [heldSymbols, refreshQuotes]);

  const summary = useMemo(() => {
    if (!account) return null;
    let marketValue = 0;
    let costBasis = 0;
    let dayChange = 0;
    const rows = account.positions.map((p) => {
      const q = quotes[p.symbol];
      const last = q?.price ?? p.avgCost;
      const value = p.quantity * last;
      const unrealized = value - p.costBasis;
      marketValue += value;
      costBasis += p.costBasis;
      if (q?.change != null) dayChange += q.change * p.quantity;
      return { ...p, quote: q ?? null, last, value, unrealized, unrealizedPct: p.costBasis > 0 ? (unrealized / p.costBasis) * 100 : 0 };
    });
    const total = account.cash + marketValue;
    const totalReturn = total - account.startingCash;
    return {
      rows: rows.sort((a, b) => b.value - a.value),
      marketValue,
      unrealized: marketValue - costBasis,
      dayChange,
      total,
      totalReturn,
      totalReturnPct: account.startingCash > 0 ? (totalReturn / account.startingCash) * 100 : 0,
    };
  }, [account, quotes]);

  async function afterTrade(currency: PaperCurrency) {
    const updated = await loadPortfolio();
    const symbols = updated.find((a) => a.currency === currency)?.positions.map((p) => p.symbol) ?? [];
    await refreshQuotes(symbols);
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 pt-6 pb-tabbar text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <AppNav />

        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-400">Practice with virtual cash, using real prices</p>
            <h1 className="text-2xl font-semibold">Paper Trading</h1>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            {quotesAt && (
              <span>
                Prices updated {quotesAt.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit" })} · delayed
              </span>
            )}
            <button
              onClick={() => account && refreshQuotes(account.positions.map((p) => p.symbol))}
              disabled={refreshing || !account?.positions.length}
              className="rounded-full border border-white/10 px-3 py-1.5 text-slate-200 hover:bg-white/10 disabled:opacity-50"
            >
              {refreshing ? "Refreshing…" : "↻ Refresh prices"}
            </button>
          </div>
        </div>

        {/* Market tabs scope everything below. */}
        <div className="mt-6 flex rounded-full border border-white/10 bg-white/5 p-1 text-sm sm:inline-flex">
          {MARKETS.map((m) => (
            <button
              key={m.currency}
              onClick={() => setMarket(m.currency)}
              className={`flex-1 rounded-full px-5 py-2 transition sm:flex-none ${
                market === m.currency ? "bg-white font-medium text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              {m.label} <span className="opacity-60">({m.currency})</span>
            </button>
          ))}
        </div>

        {loading && <p className="mt-8 text-slate-400">Loading...</p>}
        {error && <p className="mt-8 text-rose-400">{error}</p>}

        {!loading && !error && account && summary && (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className={tileClass}>
                <p className="text-xs uppercase tracking-wide text-slate-400">Portfolio value</p>
                <p className="mt-2 text-3xl font-semibold">{money(summary.total, market)}</p>
                <p className={`mt-1 text-xs ${pnlClass(summary.totalReturn)}`}>
                  {signedMoney(summary.totalReturn, market)} ({pct(summary.totalReturnPct)}) since start
                </p>
              </div>
              <div className={tileClass}>
                <p className="text-xs uppercase tracking-wide text-slate-400">Today</p>
                <p className={`mt-2 text-2xl font-semibold ${pnlClass(summary.dayChange)}`}>
                  {signedMoney(summary.dayChange, market)}
                </p>
                <p className="mt-1 text-xs text-slate-400">Change in your holdings since yesterday&apos;s close</p>
              </div>
              <div className={tileClass}>
                <p className="text-xs uppercase tracking-wide text-slate-400">Cash</p>
                <p className="mt-2 text-2xl font-semibold">{money(account.cash, market)}</p>
                <p className="mt-1 text-xs text-slate-400">of {money(account.startingCash, market)} starting cash</p>
              </div>
              <div className={tileClass}>
                <p className="text-xs uppercase tracking-wide text-slate-400">Profit / loss</p>
                <p className={`mt-2 text-2xl font-semibold ${pnlClass(summary.unrealized)}`}>
                  {signedMoney(summary.unrealized, market)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  unrealised · <span className={pnlClass(account.realizedPnl)}>{signedMoney(account.realizedPnl, market)}</span> realised
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
              <TradeTicket
                key={`${market}-${prefill?.key ?? 0}`}
                account={account}
                quotes={quotes}
                prefill={prefill?.symbol && marketOf(prefill.symbol) === market ? prefill : null}
                onQuote={(q) => setQuotes((prev) => ({ ...prev, [q.symbol]: q }))}
                onTraded={() => afterTrade(market)}
              />

              <section className={cardClass}>
                <h2 className="mb-4 font-semibold">Holdings</h2>
                {summary.rows.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    No holdings yet. Search for a stock in the trade ticket to place your first buy.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="py-2 pr-3 font-medium">Stock</th>
                          <th className="hidden sm:table-cell py-2 pr-3 text-right font-medium">Qty</th>
                          <th className="hidden sm:table-cell py-2 pr-3 text-right font-medium">Avg cost</th>
                          <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">Last</th>
                          <th className="hidden sm:table-cell py-2 pr-3 text-right font-medium">Value</th>
                          <th className="py-2 pr-3 text-right font-medium">P/L</th>
                          <th className="py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {summary.rows.map((r) => (
                          <tr key={r.symbol}>
                            <td className="py-2.5 pr-3">
                              <p className="font-medium">{r.symbol.replace(/\.KL$/, "")}</p>
                              <p className="max-w-[11rem] truncate text-xs text-slate-400" title={r.quote?.name ?? r.name ?? ""}>
                                {r.quote?.name ?? r.name}
                              </p>
                              {/* Phones: quantity, average cost and value under the name. */}
                              <p className="text-xs text-slate-500 sm:hidden">
                                {r.quantity.toLocaleString()} @ {r.avgCost.toFixed(3)} · {money(r.value, market)}
                              </p>
                              {r.quote && (
                                <p className="text-xs text-slate-500 sm:hidden">
                                  Now {r.last.toFixed(market === "MYR" ? 3 : 2)}
                                  {r.quote.changePct != null && <span className={`ml-1 ${pnlClass(r.quote.changePct)}`}>{pct(r.quote.changePct)}</span>}
                                </p>
                              )}
                            </td>
                            <td className="hidden sm:table-cell py-2.5 pr-3 text-right tabular-nums">{r.quantity.toLocaleString()}</td>
                            <td className="hidden sm:table-cell py-2.5 pr-3 text-right tabular-nums text-slate-300">{r.avgCost.toFixed(3)}</td>
                            <td className="hidden py-2.5 pr-3 text-right tabular-nums sm:table-cell">
                              {r.quote ? (
                                <>
                                  {r.last.toFixed(market === "MYR" ? 3 : 2)}
                                  {r.quote.changePct != null && (
                                    <span className={`block text-xs ${pnlClass(r.quote.changePct)}`}>{pct(r.quote.changePct)}</span>
                                  )}
                                </>
                              ) : (
                                <span className="text-xs text-amber-300" title="No live price: valued at your average cost">
                                  no price
                                </span>
                              )}
                            </td>
                            <td className="hidden sm:table-cell py-2.5 pr-3 text-right tabular-nums">{money(r.value, market)}</td>
                            <td className={`py-2.5 pr-3 text-right tabular-nums ${pnlClass(r.unrealized)}`}>
                              {signedMoney(r.unrealized, market)}
                              <span className="block text-xs">{pct(r.unrealizedPct)}</span>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                onClick={() => {
                                  setPrefill({ symbol: r.symbol, name: r.quote?.name ?? r.name, side: "SELL", quantity: r.quantity, key: Date.now() });
                                  // On phones the ticket sits above the holdings; bring it into view.
                                  document.getElementById("trade-ticket")?.scrollIntoView({ behavior: "smooth", block: "start" });
                                }}
                                className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                              >
                                Sell
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {quoteErrors.length > 0 && (
                  <p className="mt-3 text-xs text-amber-300">
                    Couldn&apos;t fetch live prices for {quoteErrors.join(", ")}. They&apos;re valued at your average cost.
                  </p>
                )}

                {summary.rows.length > 0 && (
                  <div className="mt-6 border-t border-white/10 pt-5">
                    <h3 className="mb-3 text-sm font-medium text-slate-300">Allocation</h3>
                    <BarList
                      format={(v) => money(v, market)}
                      items={[
                        ...summary.rows.map((r) => ({ label: r.symbol.replace(/\.KL$/, ""), value: r.value })),
                        { label: "Cash", value: account.cash },
                      ]}
                    />
                  </div>
                )}
              </section>
            </div>

            <TradeHistory account={account} onChanged={() => afterTrade(market)} />
            <PortfolioSettings account={account} onChanged={() => afterTrade(market)} />
          </>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function TradeTicket({
  account,
  quotes,
  prefill,
  onQuote,
  onTraded,
}: {
  account: PaperAccount;
  quotes: Record<string, Quote>;
  prefill: { symbol: string; name: string | null; side: "BUY" | "SELL"; quantity: number } | null;
  onQuote: (q: Quote) => void;
  onTraded: () => Promise<void>;
}) {
  const currency = account.currency;
  const marketInfo = MARKETS.find((m) => m.currency === currency)!;

  const [query, setQuery] = useState(prefill ? prefill.symbol.replace(/\.KL$/, "") : "");
  const [symbol, setSymbol] = useState<string | null>(prefill?.symbol ?? null);
  const [name, setName] = useState<string | null>(prefill?.name ?? null);
  const [matches, setMatches] = useState<SymbolMatch[]>([]);
  const [showMatches, setShowMatches] = useState(false);
  const [side, setSide] = useState<"BUY" | "SELL">(prefill?.side ?? "BUY");
  const [quantity, setQuantity] = useState(prefill ? String(prefill.quantity) : "");
  const [price, setPrice] = useState(prefill && quotes[prefill.symbol] ? String(quotes[prefill.symbol].price) : "");
  const [fee, setFee] = useState("");
  const [autoFee, setAutoFee] = useState(currency === "MYR");
  const [date, setDate] = useState(todayLocal());
  const [note, setNote] = useState("");
  const [quoteState, setQuoteState] = useState<"idle" | "loading" | "failed">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const searchSeq = useRef(0);

  // Debounced symbol search, limited to this tab's market.
  useEffect(() => {
    const q = query.trim();
    if (!q || (symbol && normalizeSymbol(q) === symbol)) return;
    const seq = ++searchSeq.current;
    const timer = setTimeout(async () => {
      try {
        const res = await searchSymbols(q);
        if (seq === searchSeq.current) setMatches(res.results.filter((r) => r.currency === currency));
      } catch {
        if (seq === searchSeq.current) setMatches([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, symbol, currency]);

  async function choose(sym: string, displayName?: string | null) {
    const normalized = normalizeSymbol(sym);
    const m = marketOf(normalized);
    setShowMatches(false);
    setMessage(null);
    if (m !== currency) {
      setMessage({
        ok: false,
        text: m ? `${normalized} trades in ${m}. Switch to the ${MARKETS.find((x) => x.currency === m)!.label} tab.` : "Use a Bursa code (e.g. 1155) or a US ticker (e.g. AAPL).",
      });
      return;
    }
    setSymbol(normalized);
    setQuery(normalized.replace(/\.KL$/, ""));
    setName(displayName ?? null);
    setQuoteState("loading");
    try {
      const res = await getQuotes([normalized]);
      const q = res.quotes[normalized];
      if (q) {
        onQuote(q);
        setPrice(String(q.price));
        setName(displayName ?? q.name);
        setQuoteState("idle");
      } else {
        setQuoteState("failed");
      }
    } catch {
      setQuoteState("failed");
    }
  }

  const qty = Number(quantity) || 0;
  const px = Number(price) || 0;
  const value = qty * px;
  const feeValue = autoFee ? estimateFee(currency, value) : Number(fee) || 0;
  const held = symbol ? account.positions.find((p) => p.symbol === symbol)?.quantity ?? 0 : 0;
  const cashAfter = side === "BUY" ? account.cash - value - feeValue : account.cash + value - feeValue;
  const live = symbol ? quotes[symbol] : undefined;

  let problem: string | null = null;
  if (!symbol) problem = "Choose a stock";
  else if (qty <= 0) problem = "Enter a quantity";
  else if (px <= 0) problem = "Enter a price";
  else if (side === "BUY" && cashAfter < 0) problem = `Not enough cash: short by ${money(-cashAfter, currency)}`;
  else if (side === "SELL" && qty > held) problem = held > 0 ? `You only hold ${held.toLocaleString()} shares` : "You don't hold this stock";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (problem || !symbol) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await createPaperTrade({
        symbol,
        name: name ?? undefined,
        side,
        quantity: qty,
        price: px,
        fee: feeValue,
        note: note || undefined,
        // Backdated trades are recorded at midday local time on that day.
        tradedAt: date === todayLocal() ? undefined : new Date(`${date}T12:00:00`).toISOString(),
      });
      setMessage({
        ok: true,
        text: `${side === "BUY" ? "Bought" : "Sold"} ${qty.toLocaleString()} ${symbol.replace(/\.KL$/, "")} at ${px}`,
      });
      setQuantity("");
      setNote("");
      await onTraded();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : "Trade failed" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form id="trade-ticket" onSubmit={submit} className={`${cardClass} h-fit scroll-mt-4 space-y-4`}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Trade ticket</h2>
        <div className="flex rounded-full border border-white/10 p-0.5 text-xs">
          {(["BUY", "SELL"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSide(s)}
              className={`rounded-full px-4 py-1 font-semibold transition ${
                side === s ? (s === "BUY" ? "bg-emerald-500 text-slate-950" : "bg-rose-500 text-white") : "text-slate-300"
              }`}
            >
              {s === "BUY" ? "Buy" : "Sell"}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <label htmlFor="ticket-stock" className="mb-1 block text-xs text-slate-300">Stock</label>
        <input
          id="ticket-stock"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSymbol(null);
            setShowMatches(true);
          }}
          onFocus={() => setShowMatches(true)}
          onBlur={() => setTimeout(() => setShowMatches(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (matches[0] && showMatches) choose(matches[0].symbol, matches[0].name);
              else if (query.trim()) choose(query);
            }
          }}
          placeholder={marketInfo.example}
          className={inputClass}
          autoComplete="off"
        />
        {showMatches && query.trim() && !symbol && matches.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-white/10 bg-slate-900 py-1 shadow-xl">
            {matches.map((m) => (
              <li key={m.symbol}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(m.symbol, m.name)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-white/10"
                >
                  <span className="truncate">{m.name}</span>
                  <span className="shrink-0 text-xs text-slate-400">{m.symbol.replace(/\.KL$/, "")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {symbol && (
          <p className="mt-1.5 text-xs text-slate-400">
            {name ?? symbol}
            {quoteState === "loading" && " · fetching price…"}
            {quoteState === "failed" && <span className="text-amber-300"> · no live price, enter it manually</span>}
            {live && quoteState === "idle" && (
              <>
                {" · "}
                <span className="text-slate-200">{live.price}</span>{" "}
                {live.changePct != null && <span className={pnlClass(live.changePct)}>{pct(live.changePct)}</span>}
              </>
            )}
            {held > 0 && ` · you hold ${held.toLocaleString()}`}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="ticket-qty" className="mb-1 block text-xs text-slate-300">Quantity</label>
          <input id="ticket-qty" type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass} />
          {side === "SELL" && held > 0 && (
            <button type="button" onClick={() => setQuantity(String(held))} className="mt-1 text-xs text-cyan-300 hover:text-cyan-200">
              Sell all ({held.toLocaleString()})
            </button>
          )}
        </div>
        <div>
          <label htmlFor="ticket-price" className="mb-1 block text-xs text-slate-300">Price ({currency})</label>
          <input id="ticket-price" type="number" min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
          {live && Number(price) !== live.price && (
            <button type="button" onClick={() => setPrice(String(live.price))} className="mt-1 text-xs text-cyan-300 hover:text-cyan-200">
              Use live {live.price}
            </button>
          )}
        </div>
      </div>
      {currency === "MYR" && qty > 0 && qty % 100 !== 0 && (
        <p className="-mt-2 text-xs text-amber-300">Bursa trades in board lots of 100 shares.</p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="ticket-fee" className="mb-1 block text-xs text-slate-300">Fees ({currency})</label>
          <input
            id="ticket-fee"
            type="number"
            min="0"
            step="any"
            value={autoFee ? feeValue.toFixed(2) : fee}
            disabled={autoFee}
            onChange={(e) => setFee(e.target.value)}
            className={inputClass}
          />
          {currency === "MYR" && (
            <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-xs text-slate-400">
              <input type="checkbox" checked={autoFee} onChange={(e) => setAutoFee(e.target.checked)} className="accent-cyan-400" />
              Estimate Bursa fees
            </label>
          )}
        </div>
        <div>
          <label htmlFor="ticket-date" className="mb-1 block text-xs text-slate-300">Date</label>
          <input id="ticket-date" type="date" max={todayLocal()} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </div>
      </div>

      <div>
        <label htmlFor="ticket-note" className="mb-1 block text-xs text-slate-300">Note (why this trade?)</label>
        <input id="ticket-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" className={inputClass} maxLength={500} />
      </div>

      <div className="space-y-1 rounded-xl bg-slate-900/60 p-3 text-sm">
        <div className="flex justify-between text-slate-300">
          <span>{side === "BUY" ? "Total cost" : "Proceeds"}</span>
          <span className="tabular-nums text-white">{money(side === "BUY" ? value + feeValue : value - feeValue, currency)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>Cash after</span>
          <span className={`tabular-nums ${cashAfter < 0 ? "text-rose-400" : ""}`}>{money(cashAfter, currency)}</span>
        </div>
      </div>

      {problem && symbol && <p className="text-xs text-amber-300">{problem}</p>}
      {message && <p className={`text-sm ${message.ok ? "text-emerald-400" : "text-rose-400"}`}>{message.text}</p>}

      <button
        type="submit"
        disabled={!!problem || submitting}
        className={`w-full rounded-2xl px-6 py-3 font-semibold transition hover:scale-[1.01] disabled:opacity-50 disabled:hover:scale-100 ${
          side === "BUY" ? "bg-emerald-500 text-slate-950" : "bg-rose-500 text-white"
        }`}
      >
        {submitting ? "Placing…" : `${side === "BUY" ? "Buy" : "Sell"}${symbol ? ` ${symbol.replace(/\.KL$/, "")}` : ""}`}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------

function TradeHistory({ account, onChanged }: { account: PaperAccount; onChanged: () => Promise<void> }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const currency = account.currency;

  async function remove(id: string) {
    if (!window.confirm("Delete this trade? Your cash and holdings will be recalculated.")) return;
    setBusyId(id);
    setError(null);
    try {
      await deletePaperTrade(id);
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete trade");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className={`${cardClass} mt-6`}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Trade history</h2>
        {account.trades.length > 0 && (
          <p className="text-xs text-slate-400">
            {account.trades.length} trades · {money(account.totalFees, currency)} in fees
          </p>
        )}
      </div>
      {error && <p className="mb-3 text-sm text-rose-400">{error}</p>}
      {account.trades.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Your trades will appear here.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="hidden py-2 pr-3 font-medium md:table-cell">Date</th>
                <th className="hidden py-2 pr-3 font-medium md:table-cell">Side</th>
                <th className="py-2 pr-3 font-medium">Stock</th>
                <th className="hidden py-2 pr-3 text-right font-medium md:table-cell">Qty</th>
                <th className="hidden py-2 pr-3 text-right font-medium md:table-cell">Price</th>
                <th className="hidden py-2 pr-3 text-right font-medium md:table-cell">Fees</th>
                <th className="py-2 pr-3 text-right font-medium">Total</th>
                <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">Realised P/L</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {account.trades.map((t) => {
                const gross = t.quantity * t.price;
                return (
                  <tr key={t.id} className="align-top">
                    <td className="hidden py-2 pr-3 text-slate-400 md:table-cell">
                      {new Date(t.tradedAt).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })}
                    </td>
                    <td className="hidden py-2 pr-3 md:table-cell">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          t.side === "BUY" ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {t.side === "BUY" ? "Buy" : "Sell"}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <p className="font-medium">
                        {t.symbol.replace(/\.KL$/, "")}
                        <span className={`ml-2 text-xs font-semibold md:hidden ${t.side === "BUY" ? "text-emerald-300" : "text-rose-300"}`}>
                          {t.side === "BUY" ? "Buy" : "Sell"}
                        </span>
                      </p>
                      {/* Phones: date, quantity, price and fees under the stock. */}
                      <p className="text-xs text-slate-500 md:hidden">
                        {new Date(t.tradedAt).toLocaleDateString("en-MY", { day: "numeric", month: "short" })} · {t.quantity.toLocaleString()} @ {t.price}
                        {t.fee > 0 ? ` · fee ${t.fee.toFixed(2)}` : ""}
                      </p>
                      {t.note && <p className="max-w-[14rem] text-xs text-slate-400">{t.note}</p>}
                    </td>
                    <td className="hidden py-2 pr-3 text-right tabular-nums md:table-cell">{t.quantity.toLocaleString()}</td>
                    <td className="hidden py-2 pr-3 text-right tabular-nums md:table-cell">{t.price}</td>
                    <td className="hidden py-2 pr-3 text-right tabular-nums text-slate-400 md:table-cell">{t.fee.toFixed(2)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {money(t.side === "BUY" ? gross + t.fee : gross - t.fee, currency)}
                      {t.realizedPnl != null && (
                        <span className={`block text-xs sm:hidden ${pnlClass(t.realizedPnl)}`}>{signedMoney(t.realizedPnl, currency)}</span>
                      )}
                    </td>
                    <td className={`hidden py-2 pr-3 text-right tabular-nums sm:table-cell ${t.realizedPnl != null ? pnlClass(t.realizedPnl) : "text-slate-500"}`}>
                      {t.realizedPnl != null ? signedMoney(t.realizedPnl, currency) : "—"}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() => remove(t.id)}
                        disabled={busyId === t.id}
                        className="-my-1 rounded-full px-2 py-1.5 text-xs text-slate-400 hover:text-rose-300 disabled:opacity-50"
                        aria-label={`Delete ${t.side} ${t.symbol} trade`}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function PortfolioSettings({ account, onChanged }: { account: PaperAccount; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [startingCash, setStartingCash] = useState(String(account.startingCash));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const label = MARKETS.find((m) => m.currency === account.currency)!.label;

  async function save(reset: boolean) {
    const amount = Number(startingCash);
    if (reset && !window.confirm(`Reset your ${label} portfolio? All its trades will be deleted.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await updatePaperAccount(account.currency, amount, reset);
      setMessage({ ok: true, text: res.message });
      await onChanged();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : "Failed to update" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${cardClass} mt-6`}>
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
        <h2 className="font-semibold">Portfolio settings · {label}</h2>
        <span className="text-sm text-slate-400">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="paper-starting-cash" className="mb-1 block text-xs text-slate-300">Starting cash ({account.currency})</label>
            <input
              id="paper-starting-cash"
              type="number"
              min="1"
              step="100"
              value={startingCash}
              onChange={(e) => setStartingCash(e.target.value)}
              className={`${inputClass} w-44`}
            />
          </div>
          <button
            onClick={() => save(false)}
            disabled={busy}
            className="rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
          >
            Save starting cash
          </button>
          <button
            onClick={() => save(true)}
            disabled={busy}
            className="rounded-full border border-rose-400/40 px-4 py-2 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
          >
            Reset portfolio
          </button>
          {message && <p className={`w-full text-sm ${message.ok ? "text-emerald-400" : "text-rose-400"}`}>{message.text}</p>}
        </div>
      )}
    </section>
  );
}
