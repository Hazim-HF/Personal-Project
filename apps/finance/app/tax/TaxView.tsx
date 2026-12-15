"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { ApiError, updateTaxClaim, type TaxClaim, type Transaction } from "@/lib/api";
import { formatMYR as formatRM } from "@/app/dashboard/charts";
import {
  GROUPS,
  SKIPPED_KEY,
  epfContributions,
  estimateTax,
  findRelief,
  partLabel,
  readSkippedSuggestions,
  reliefsFor,
  suggestClaims,
  sumReliefs,
  totalRelief,
  type ReliefGroup,
  type ReliefTotal,
  type Suggestion,
} from "@/lib/taxRelief";
import {
  eaFigures,
  incomeFromEpf,
  readEa,
  readSource,
  savingsByRelief,
  sourceKey,
  workTax,
  writeEa,
  type EaForm,
  type IncomeSource,
} from "@/lib/taxFiling";
import ClaimForm, { type ClaimDraft } from "./ClaimForm";
import FilingPanel from "./FilingPanel";
import IncomePanel from "./IncomePanel";
import { Card, Figure, Segmented } from "./ui";

// The estimate's income and PCB stay on this device only.
const incomeKey = (year: number) => `finance:tax-income:${year}`;
const pcbKey = (year: number) => `finance:tax-pcb:${year}`;
const SUGGESTIONS_SHOWN = 5;

type Tab = "reliefs" | "tax" | "filing";
const TABS: { id: Tab; label: string }[] = [
  { id: "reliefs", label: "Reliefs" },
  { id: "tax", label: "Your tax" },
  { id: "filing", label: "Filing" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const localDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-MY", { day: "numeric", month: "short" });
// Card statements put the shop in `merchant`, bank transfers in `description`.
const txText = (tx: { description: string | null; merchant: string | null }) =>
  [tx.description, tx.merchant].filter(Boolean).join(" ");
const stored = (key: string) => (typeof window === "undefined" ? "" : (localStorage.getItem(key) ?? ""));
// /tax?tab=filing opens that tab.
const tabFromUrl = (): Tab => {
  if (typeof window === "undefined") return "reliefs";
  const tab = new URLSearchParams(window.location.search).get("tab");
  return TABS.some((t) => t.id === tab) ? (tab as Tab) : "reliefs";
};

export default function TaxView({
  transactions,
  claims,
  years,
  initialYear,
  onClaimsChange,
}: {
  transactions: Transaction[];
  claims: TaxClaim[];
  years: number[];
  initialYear: number;
  onClaimsChange: (claims: TaxClaim[]) => void;
}) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const [year, setYear] = useState(initialYear);
  const [tab, setTab] = useState<Tab>(tabFromUrl);
  const [income, setIncome] = useState(() => stored(incomeKey(initialYear)));
  const [pcb, setPcb] = useState(() => stored(pcbKey(initialYear)));
  const [source, setSource] = useState<IncomeSource>(() => readSource(initialYear));
  const [ea, setEa] = useState<EaForm>(() => readEa(initialYear));
  const [skipped, setSkipped] = useState<string[]>(readSkippedSuggestions);
  const [draft, setDraft] = useState<ClaimDraft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [moreGroups, setMoreGroups] = useState<ReliefGroup[]>([]);
  const [allSuggestions, setAllSuggestions] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeForm = useCallback(() => setDraft(null), []);

  const { reliefs, listYear } = reliefsFor(year);
  const eaFig = useMemo(() => eaFigures(ea), [ea]);
  const usingEa = source === "ea";
  const incomeValue = usingEa ? (eaFig.income > 0 ? eaFig.income : null) : Number(income) > 0 ? Number(income) : null;
  const paid = usingEa
    ? eaFig.pcb + eaFig.cp38 > 0
      ? { pcb: eaFig.pcb, cp38: eaFig.cp38 }
      : null
    : Number(pcb) > 0
      ? { pcb: Number(pcb), cp38: 0 }
      : null;
  const paidTotal = paid ? paid.pcb + paid.cp38 : null;

  const yearClaims = useMemo(() => claims.filter((c) => c.year === year), [claims, year]);
  const totals = useMemo(
    () => reliefs.map((r) => totalRelief(r, yearClaims.filter((c) => c.relief === r.key), incomeValue)),
    [reliefs, yearClaims, incomeValue],
  );
  const strays = yearClaims.filter((c) => !findRelief(reliefs, c.relief));
  const { offIncome: reliefSum, zakat } = sumReliefs(totals);
  const automatic = reliefs.find((r) => r.automatic)?.cap ?? 0;
  const estimate = incomeValue ? estimateTax(incomeValue, reliefSum, zakat, automatic) : null;
  const working = incomeValue ? workTax(incomeValue, totals) : null;
  const savings = useMemo(() => (incomeValue ? savingsByRelief(incomeValue, totals) : []), [incomeValue, totals]);
  const savesBy = new Map(savings.map((s) => [s.total.relief.key, s.saves]));
  const noReceipt = yearClaims.filter((c) => !c.receipt).length;
  const overLimit = totals
    .filter((t) => !t.relief.automatic)
    .reduce((s, t) => s + Math.max(0, t.spent - t.counted), 0);

  const suggestions = useMemo(
    () => suggestClaims(transactions, claims, year, usingEa ? eaFig : null),
    [transactions, claims, year, usingEa, eaFig],
  );
  const skippedSet = new Set(skipped);
  const fresh = suggestions.filter((s) => !skippedSet.has(s.key));
  const hidden = suggestions.filter((s) => skippedSet.has(s.key));
  const shown = allSuggestions ? fresh : fresh.slice(0, SUGGESTIONS_SHOWN);
  const eaSuggestions = suggestions.filter((s) => s.key.startsWith("ea-"));

  const takeHome = useMemo(
    () =>
      transactions
        .filter((tx) => tx.type === "INCOME" && tx.category?.name === "Salary" && new Date(tx.date).getFullYear() === year)
        .reduce((s, tx) => s + Number(tx.amount), 0),
    [transactions, year],
  );
  const epfGuess = useMemo(() => {
    const epf = epfContributions(transactions, year);
    return epf ? incomeFromEpf(epf) : null;
  }, [transactions, year]);
  const daysLeft = year === currentYear ? Math.ceil((new Date(year, 11, 31, 23, 59, 59).getTime() - now.getTime()) / 86_400_000) : null;
  const yearOptions = [...new Set([currentYear, ...years])].sort((a, b) => b - a);

  function changeYear(next: number) {
    setYear(next);
    setIncome(stored(incomeKey(next)));
    setPcb(stored(pcbKey(next)));
    setSource(readSource(next));
    setEa(readEa(next));
    setOpen(null);
    setAllSuggestions(false);
  }

  function changeTab(next: Tab) {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "reliefs") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  function remember(key: string, value: string, set: (v: string) => void) {
    set(value);
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  }

  function chooseSource(next: IncomeSource) {
    setSource(next);
    localStorage.setItem(sourceKey(year), next);
  }

  function setEaLine(key: string, value: string) {
    const next = { ...ea, [key]: value };
    setEa(next);
    writeEa(year, next);
  }

  function setSkips(next: string[]) {
    setSkipped(next);
    localStorage.setItem(SKIPPED_KEY, JSON.stringify(next));
  }

  const defaultDate = year === currentYear ? localDay(now) : `${year}-12-31`;

  function openNew(reliefKey = "MEDICAL") {
    const relief = findRelief(reliefs, reliefKey);
    setDraft({
      relief: reliefKey,
      part: relief?.parts?.[0]?.key ?? null,
      amount: "",
      date: defaultDate,
      description: "",
      receipt: false,
      transactionId: null,
    });
  }

  function openClaim(claim: TaxClaim, changes: Partial<ClaimDraft> = {}) {
    const tx = claim.transaction;
    setDraft({
      id: claim.id,
      relief: claim.relief,
      part: claim.part,
      amount: String(claim.amount),
      date: localDay(new Date(claim.date)),
      description: claim.description,
      receipt: claim.receipt,
      transactionId: tx?.id ?? null,
      source: tx ? `${txText(tx) || "Transaction"} · ${tx.account.name} · ${formatRM(tx.amount)}` : undefined,
      ...changes,
    });
  }

  function openSuggestion(s: Suggestion) {
    const fields = { amount: String(s.amount), date: localDay(new Date(s.date)), description: s.description, hint: s.hint };
    if (s.updates) return openClaim(s.updates, fields);
    setDraft({
      ...fields,
      relief: s.relief,
      part: s.part,
      receipt: false,
      transactionId: s.transactionId,
      source: `${s.description}${s.account ? ` · ${s.account}` : ""} · ${formatRM(s.amount)}`,
    });
  }

  function saved(claim: TaxClaim) {
    const exists = claims.some((c) => c.id === claim.id);
    onClaimsChange(exists ? claims.map((c) => (c.id === claim.id ? claim : c)) : [...claims, claim]);
    if (claim.year !== year) changeYear(claim.year);
    setOpen(claim.relief);
    setDraft(null);
  }

  function deleted(id: string) {
    onClaimsChange(claims.filter((c) => c.id !== id));
    setDraft(null);
  }

  async function toggleReceipt(claim: TaxClaim) {
    const flip = (receipt: boolean) => claims.map((c) => (c.id === claim.id ? { ...c, receipt } : c));
    onClaimsChange(flip(!claim.receipt));
    setError(null);
    try {
      await updateTaxClaim(claim.id, { receipt: !claim.receipt });
    } catch (err) {
      onClaimsChange(flip(claim.receipt));
      setError(err instanceof ApiError ? err.message : "Couldn't update the receipt");
    }
  }

  const receiptsStatus = noReceipt
    ? { text: `! ${noReceipt} ${noReceipt === 1 ? "receipt" : "receipts"} missing`, tone: "warn" as const }
    : yearClaims.length
      ? { text: "✓ All receipts kept", tone: "good" as const }
      : null;

  return (
    <div className="mt-8 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Tax</h1>
          <p className="mt-1 text-sm text-slate-400">
            Year of assessment {year}: what you earned and spent in {year}, filed with LHDN by 30 April {year + 1}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {yearOptions.length > 1 &&
            yearOptions.map((y) => (
              <button
                key={y}
                onClick={() => changeYear(y)}
                aria-pressed={y === year}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  y === year ? "bg-white text-slate-950" : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                YA {y}
              </button>
            ))}
          <button
            onClick={() => openNew()}
            className="rounded-full border border-cyan-400/40 px-4 py-1.5 text-sm text-cyan-300 transition hover:bg-cyan-400/10"
          >
            + Add claim
          </button>
        </div>
      </header>

      {listYear !== year && (
        <p className="rounded-2xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-200">
          ! LHDN hasn&apos;t published the YA {year} limits yet, so these are YA {listYear}&apos;s. Some may change.
        </p>
      )}
      {error && <p className="text-sm text-rose-400">{error}</p>}

      {/* Where the tax stands: the refund or balance once income is in, else the relief so far */}
      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-400">Your tax · YA {year}</p>
          {working && (
            <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-xs text-slate-400">
              {usingEa ? "From your EA form" : "Estimate"}
            </span>
          )}
        </div>

        {working ? (
          <>
            <Headline year={year} payable={working.payable} paid={paidTotal} />
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-sm">
              {paidTotal !== null ? (
                <>
                  <Figure label={`Tax for ${year}`} value={formatRM(working.payable)} />
                  <Figure label="Already paid" value={formatRM(paidTotal)} />
                </>
              ) : (
                <>
                  <Figure label="Chargeable income" value={formatRM(working.chargeable)} />
                  <Figure label="Tax band" value={`${Math.round(working.rate * 100)}%`} />
                </>
              )}
              <Figure label="Reliefs" value={formatRM(reliefSum)} />
            </div>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {estimate && estimate.saved > 0 && (
                <span className="text-emerald-400">✓ Your claims save about {formatRM(estimate.saved)}</span>
              )}
              {receiptsStatus && (
                <span className={receiptsStatus.tone === "warn" ? "text-amber-300" : "text-emerald-400"}>{receiptsStatus.text}</span>
              )}
              {daysLeft !== null && (
                <span className={daysLeft <= 31 ? "text-amber-300" : "text-slate-400"}>
                  {daysLeft <= 31 && "! "}
                  {daysLeft} {daysLeft === 1 ? "day" : "days"} left to spend for YA {year}
                </span>
              )}
            </p>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm text-slate-400">Relief so far</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{formatRM(reliefSum)}</p>
            <p className="mt-2 text-sm text-slate-400">
              {formatRM(automatic)} automatic · {formatRM(reliefSum - automatic)} from {yearClaims.length}{" "}
              {yearClaims.length === 1 ? "claim" : "claims"}
              {zakat > 0 && <> · {formatRM(zakat)} zakat off your tax</>}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-sm">
              <Figure label="Tax saved" value="Add income" />
              <Figure
                label="Receipts"
                value={receiptsStatus?.text ?? "None yet"}
                tone={receiptsStatus?.tone}
              />
              {daysLeft !== null ? (
                <Figure label={`Days left in ${year}`} value={String(daysLeft)} tone={daysLeft <= 31 ? "warn" : undefined} />
              ) : (
                <Figure label="Claims" value={String(yearClaims.length)} />
              )}
            </div>
            <button
              onClick={() => changeTab("tax")}
              className="mt-4 rounded-full bg-cyan-400 px-4 py-1.5 text-sm font-medium text-slate-950 transition hover:bg-cyan-300"
            >
              Work out your tax →
            </button>
          </>
        )}
      </section>

      <Segmented label="Tax sections" options={TABS} value={tab} onChange={changeTab} />

      {tab === "reliefs" && (
        <>
          {/* Claimable spending found in the bank statements */}
          {(fresh.length > 0 || hidden.length > 0) && (
            <Card
              title={`Found in your ${year} records`}
              subtitle={
                fresh.length
                  ? `${fresh.length} ${fresh.length === 1 ? "payment looks" : "payments look"} claimable. Add the ones that are; skip the rest.`
                  : "Nothing new to look at."
              }
              right={
                hidden.length > 0 ? (
                  <button onClick={() => setShowSkipped((v) => !v)} className="shrink-0 text-xs text-slate-400 hover:text-white">
                    {showSkipped ? "Hide skipped" : `${hidden.length} skipped`}
                  </button>
                ) : undefined
              }
            >
              <ul className="divide-y divide-white/10">
                {shown.map((s) => (
                  <SuggestionRow key={s.key} suggestion={s} reliefs={reliefs} onAdd={() => openSuggestion(s)} onSkip={() => setSkips([...skipped, s.key])} />
                ))}
              </ul>
              {fresh.length > SUGGESTIONS_SHOWN && (
                <button onClick={() => setAllSuggestions((v) => !v)} className="mt-3 text-sm text-cyan-300 hover:text-cyan-200">
                  {allSuggestions ? "Show fewer" : `Show all ${fresh.length}`}
                </button>
              )}
              {showSkipped && hidden.length > 0 && (
                <div className="mt-4 border-t border-white/10 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-500">Skipped</p>
                  <ul className="mt-1 divide-y divide-white/5">
                    {hidden.map((s) => (
                      <li key={s.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-slate-400">
                          {shortDate(s.date)} · {s.description}
                        </span>
                        <span className="flex shrink-0 items-center gap-3">
                          <span className="tabular-nums text-slate-400">{formatRM(s.amount)}</span>
                          <button onClick={() => setSkips(skipped.filter((k) => k !== s.key))} className="text-xs text-cyan-300 hover:text-cyan-200">
                            Restore
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            {GROUPS.map((group) => {
              const inGroup = totals.filter((t) => t.relief.group === group.id);
              const visible = inGroup.filter((t) => t.relief.common || t.claims.length > 0);
              const extra = inGroup.filter((t) => !visible.includes(t));
              const expanded = moreGroups.includes(group.id);
              const groupTotal = inGroup.filter((t) => t.relief.kind !== "rebate").reduce((s, t) => s + t.counted, 0);
              return (
                <Card
                  key={group.id}
                  title={group.label}
                  right={
                    group.id !== "rebates" && groupTotal > 0 ? (
                      <span className="text-sm font-semibold tabular-nums text-white">{formatRM(groupTotal)}</span>
                    ) : undefined
                  }
                >
                  <ul className="divide-y divide-white/10">
                    {(expanded ? [...visible, ...extra] : visible).map((t) => (
                      <ReliefRow
                        key={t.relief.key}
                        total={t}
                        saves={savesBy.get(t.relief.key)}
                        open={open === t.relief.key}
                        onToggle={() => setOpen(open === t.relief.key ? null : t.relief.key)}
                        onAdd={() => openNew(t.relief.key)}
                        onEdit={(c) => openClaim(c)}
                        onReceipt={toggleReceipt}
                      />
                    ))}
                  </ul>
                  {extra.length > 0 && (
                    <button
                      onClick={() => setMoreGroups(expanded ? moreGroups.filter((g) => g !== group.id) : [...moreGroups, group.id])}
                      className="mt-3 text-sm text-cyan-300 hover:text-cyan-200"
                    >
                      {expanded ? "Show fewer" : `${extra.length} more ${extra.length === 1 ? "relief" : "reliefs"}`}
                    </button>
                  )}
                </Card>
              );
            })}

            {strays.length > 0 && (
              <Card title="Other claims" subtitle={`These don't match a YA ${listYear} relief; edit them to pick one.`}>
                <ClaimList claims={strays} onEdit={(c) => openClaim(c)} onReceipt={toggleReceipt} />
              </Card>
            )}
          </div>
        </>
      )}

      {tab === "tax" && (
        <IncomePanel
          year={year}
          source={source}
          onSource={chooseSource}
          income={income}
          onIncome={(v) => remember(incomeKey(year), v, setIncome)}
          pcb={pcb}
          onPcb={(v) => remember(pcbKey(year), v, setPcb)}
          ea={ea}
          onEaLine={setEaLine}
          eaIncome={eaFig.income}
          epfGuess={epfGuess}
          takeHome={takeHome}
          eaSuggestions={eaSuggestions}
          reliefs={reliefs}
          onSuggestion={openSuggestion}
          working={working}
          paid={paid}
          saved={estimate?.saved ?? 0}
          savings={savings}
        />
      )}

      {tab === "filing" && (
        <FilingPanel
          year={year}
          reliefs={reliefs}
          totals={totals}
          claims={yearClaims}
          working={working}
          paid={paid}
          source={source}
          eaFilled={eaFig.filled}
          noReceipt={noReceipt}
          overLimit={overLimit}
          pending={fresh.length}
          onTab={changeTab}
        />
      )}

      <p className="text-xs leading-relaxed text-slate-500">
        Limits are from HASiL&apos;s e-Newsletter 3/2026 for YA 2026; who qualifies and what proof you need follow Public
        Ruling No. 5/2026. Ask for an e-invoice when you pay: LHDN is piloting pre-filled reliefs from e-invoices for YA 2026.
        Keep receipts for seven years. The estimate uses the resident tax rates and is a guide, not tax advice.
      </p>

      {draft && (
        <ClaimForm draft={draft} reliefs={reliefs} year={year} onSaved={saved} onDeleted={deleted} onClose={closeForm} />
      )}
    </div>
  );
}

// The one figure that matters: the refund or balance, or the tax until the
// PCB paid is known. Its status is said in words and an icon, not colour alone.
function Headline({ year, payable, paid }: { year: number; payable: number; paid: number | null }) {
  let label: ReactNode = `Tax for ${year}`;
  let value = payable;
  let tone = "text-slate-400";
  if (paid !== null) {
    const diff = paid - payable;
    if (diff >= 1) {
      label = "↓ Likely refund";
      value = diff;
      tone = "text-emerald-300";
    } else if (diff <= -1) {
      label = "! Likely to pay";
      value = -diff;
      tone = "text-amber-300";
    } else {
      label = `✓ Tax for ${year}, covered by what you've paid`;
      tone = "text-emerald-300";
    }
  }
  return (
    <>
      <p className={`mt-3 text-sm font-medium ${tone}`}>{label}</p>
      <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{formatRM(value)}</p>
    </>
  );
}

function SuggestionRow({
  suggestion: s,
  reliefs,
  onAdd,
  onSkip,
}: {
  suggestion: Suggestion;
  reliefs: ReturnType<typeof reliefsFor>["reliefs"];
  onAdd: () => void;
  onSkip: () => void;
}) {
  const relief = findRelief(reliefs, s.relief);
  const part = partLabel(relief, s.part);
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-cyan-300">
          {relief?.label ?? s.relief}
          {part && <span className="text-slate-400"> · {part}</span>}
        </p>
        <p className="truncate text-sm text-white">{s.description}</p>
        <p className="text-xs text-slate-500">
          {shortDate(s.date)}
          {s.account && <> · {s.account}</>}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className="mr-auto font-semibold tabular-nums sm:mr-2">{formatRM(s.amount)}</span>
        <button
          onClick={onAdd}
          className="rounded-full bg-cyan-400 px-4 py-1.5 text-sm font-medium text-slate-950 transition hover:bg-cyan-300"
        >
          {s.updates ? "Update" : "Add"}
        </button>
        <button onClick={onSkip} className="rounded-full px-3 py-1.5 text-sm text-slate-400 transition hover:bg-white/10 hover:text-white">
          Skip
        </button>
      </div>
    </li>
  );
}

function ReliefRow({
  total,
  saves,
  open,
  onToggle,
  onAdd,
  onEdit,
  onReceipt,
}: {
  total: ReliefTotal;
  saves?: number;
  open: boolean;
  onToggle: () => void;
  onAdd: () => void;
  onEdit: (claim: TaxClaim) => void;
  onReceipt: (claim: TaxClaim) => void;
}) {
  const { relief, counted, spent, limit, claims, parts } = total;
  const cap = limit ?? 0;
  const capped = cap > 0 && !relief.automatic;
  const full = capped && counted >= cap - 0.005;
  const over = spent - counted;
  const share = capped ? Math.min(1, counted / cap) : 0;
  const missing = claims.filter((c) => !c.receipt).length;

  let right: ReactNode;
  if (relief.automatic) {
    right = (
      <>
        <p className="font-semibold tabular-nums text-emerald-400">✓ {formatRM(counted)}</p>
        <p className="text-xs text-slate-500">Automatic</p>
      </>
    );
  } else if (relief.kind === "rebate") {
    right = (
      <>
        <p className="font-semibold tabular-nums">{formatRM(counted)}</p>
        <p className="text-xs text-slate-500">off your tax</p>
      </>
    );
  } else {
    right = (
      <>
        <p className="font-semibold tabular-nums">{formatRM(counted)}</p>
        <p className="text-xs text-slate-500">
          {limit !== null
            ? `of ${formatRM(limit)}${relief.perPerson ? ` (${formatRM(relief.cap ?? 0)} each)` : ""}`
            : relief.kind === "deduction"
              ? "up to 10% of income"
              : ""}
        </p>
      </>
    );
  }

  return (
    <li className="py-3">
      <button onClick={onToggle} aria-expanded={open} className="w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-white">
              {relief.label}
              {relief.isNew && (
                <span className="ml-2 rounded-full bg-cyan-400/15 px-2 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                  New
                </span>
              )}
            </p>
            <p className="text-xs text-slate-500">
              {relief.who}
              {claims.length > 0 && ` · ${claims.length} ${claims.length === 1 ? "claim" : "claims"}`}
              {missing > 0 && <span className="text-amber-300"> · ! {missing} without receipt</span>}
              {saves !== undefined && saves >= 1 && <span className="text-slate-400"> · saves {formatRM(saves)}</span>}
            </p>
          </div>
          <div className="shrink-0 text-right">{right}</div>
        </div>
        {capped && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <div className={`h-full rounded-full ${full ? "bg-emerald-400" : "bg-cyan-400"}`} style={{ width: `${share * 100}%` }} />
          </div>
        )}
        {capped && claims.length > 0 && (
          <p className={`mt-1 text-xs ${over > 0.005 ? "text-amber-300" : full ? "text-emerald-400" : "text-slate-400"}`}>
            {over > 0.005
              ? `! ${formatRM(over)} is over the limit and won't count`
              : full
                ? "✓ Full"
                : `${formatRM(cap - counted)} left${share >= 0.8 ? ", nearly full" : ""}`}
          </p>
        )}
      </button>

      {open && (
        <div className="mt-3 space-y-3 rounded-2xl border border-white/10 bg-slate-950/40 p-3 sm:p-4">
          <p className="text-xs leading-relaxed text-slate-400">{relief.covers}</p>
          {parts.some((p) => p.spent > 0) && (
            <dl className="space-y-1 text-xs">
              {parts
                .filter((p) => p.spent > 0)
                .map((p) => (
                  <div key={p.part.key} className="flex justify-between gap-3">
                    <dt className="text-slate-400">{p.part.label}</dt>
                    <dd className="tabular-nums text-slate-200">
                      {formatRM(p.spent)}
                      {p.part.cap !== undefined && <span className="text-slate-500"> / {formatRM(p.part.cap)}</span>}
                    </dd>
                  </div>
                ))}
            </dl>
          )}
          {claims.length > 0 && <ClaimList claims={claims} onEdit={onEdit} onReceipt={onReceipt} />}
          {!relief.automatic && (
            <button onClick={onAdd} className="text-sm text-cyan-300 hover:text-cyan-200">
              + Add a {relief.label.toLowerCase()} claim
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function ClaimList({
  claims,
  onEdit,
  onReceipt,
}: {
  claims: TaxClaim[];
  onEdit: (claim: TaxClaim) => void;
  onReceipt: (claim: TaxClaim) => void;
}) {
  return (
    <ul className="divide-y divide-white/5">
      {claims.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
          <button onClick={() => onEdit(c)} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-white">{c.description || (c.transaction && txText(c.transaction)) || "Claim"}</span>
            <span className="block text-xs text-slate-500">
              {shortDate(c.date)}
              {c.transaction && <> · {c.transaction.account.name}</>}
            </span>
          </button>
          <span className="font-semibold tabular-nums">{formatRM(c.amount)}</span>
          <button
            onClick={() => onReceipt(c)}
            aria-pressed={c.receipt}
            title={c.receipt ? "Receipt kept" : "Mark the receipt as kept"}
            className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
              c.receipt
                ? "border-emerald-400/40 text-emerald-300 hover:bg-emerald-400/10"
                : "border-amber-300/40 text-amber-200 hover:bg-amber-300/10"
            }`}
          >
            {c.receipt ? "✓ Receipt" : "! No receipt"}
          </button>
        </li>
      ))}
    </ul>
  );
}
