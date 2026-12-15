"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { deleteMoney, getAccounts, getMoney, getTransactions, updateShare, type OwedShare } from "@/lib/api";
import { daysBetween, shortDay, today } from "@/lib/commitments";
import { balancesByPerson, knownPeople, leftOn, type PersonBalance } from "@/lib/shares";
import { formatMYR } from "@/lib/preferences";
import { downloadText } from "@/lib/export";
import { Bar, ConfirmButton, Empty, FormError, Modal, Page, ghostClass, messageOf, primaryClass, smallClass, usePageData } from "@/app/components/ui";
import { CopyButton, Figure, Segmented } from "@/app/tax/ui";
import { ClaimForm, SettleForm, SplitForm } from "./ShareForms";

// Money coming back: bills shared with friends, and expenses claimed from work
// or an insurer.

type Tab = "friends" | "claims" | "settled";
const SETTLED_SHOWN = 60;

async function load() {
  const [money, accounts, transactions] = await Promise.all([getMoney(), getAccounts(), getTransactions({ all: true })]);
  return { shares: money.shares, accounts: accounts.accounts, transactions: transactions.transactions };
}

// A short message to send someone: what they owe, bill by bill.
function reminder(b: PersonBalance) {
  const lines = b.shares.map((s) => `${s.direction === "IN" ? "" : "Less "}${s.title} (${shortDay(s.date)}): ${formatMYR(leftOn(s))}`);
  return [`Hi ${b.person}, here's what we have open:`, ...lines, `Total: ${formatMYR(Math.abs(b.net))}${b.net < 0 ? " from me to you" : ""}`].join("\n");
}

const csvCell = (v: string | number) => {
  const text = String(v);
  // A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export default function OwedPage() {
  const { data, setData, error } = usePageData(load);
  const [tab, setTab] = useState<Tab>("friends");
  const [adding, setAdding] = useState<"split" | "claim" | null>(null);
  const [settling, setSettling] = useState<{ title: string; shares: OwedShare[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const shares = useMemo(() => data?.shares ?? [], [data]);
  const people = useMemo(() => balancesByPerson(shares), [shares]);
  const claims = shares.filter((s) => s.kind === "CLAIM" && !s.settledAt);
  const settled = shares.filter((s) => s.settledAt);
  const owedToYou = people.reduce((s, p) => s + Math.max(p.net, 0), 0);
  const youOwe = people.reduce((s, p) => s + Math.max(-p.net, 0), 0);
  const claiming = claims.reduce((s, c) => s + leftOn(c), 0);

  const merge = (next: OwedShare[]) =>
    setData((d) => d && { ...d, shares: [...next, ...d.shares.filter((s) => !next.some((n) => n.id === s.id))].sort((a, b) => b.date.localeCompare(a.date)) });

  async function refresh() {
    // Paying can add a transaction, so the list offered next time is read again.
    const transactions = await getTransactions({ all: true }).catch(() => null);
    if (transactions) setData((d) => d && { ...d, transactions: transactions.transactions });
  }

  async function remove(s: OwedShare) {
    setProblem(null);
    try {
      await deleteMoney("shares", s.id);
      setData((d) => d && { ...d, shares: d.shares.filter((x) => x.id !== s.id) });
    } catch (err) {
      setProblem(messageOf(err));
    }
  }

  async function reopen(s: OwedShare) {
    setProblem(null);
    try {
      merge([(await updateShare(s.id, { paid: 0 })).share]);
    } catch (err) {
      setProblem(messageOf(err));
    }
  }

  function exportClaims() {
    const rows = [
      ["Date", "What for", "Claimed from", "Amount (RM)", "Received (RM)", "Still owed (RM)"],
      ...[...claims].reverse().map((c) => [c.date, c.title, c.person, c.amount.toFixed(2), c.paid.toFixed(2), leftOn(c).toFixed(2)]),
      ["", "Total", "", "", "", claiming.toFixed(2)],
    ];
    downloadText(rows.map((r) => r.map(csvCell).join(",")).join("\r\n"), `claims-${today()}.csv`, "text/csv;charset=utf-8;");
  }

  return (
    <Page
      title="Split bills & claims"
      subtitle="Money that's coming back to you, and what you owe friends."
      loading={!data}
      error={error}
      actions={
        <div className="flex gap-2">
          <button onClick={() => setAdding("claim")} className={ghostClass}>
            + Claim
          </button>
          <button onClick={() => setAdding("split")} className={primaryClass}>
            + Split a bill
          </button>
        </div>
      }
    >
      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-3 rounded-[2rem] border border-white/10 bg-white/5 p-5">
            <Figure label="Friends owe you" value={formatMYR(owedToYou)} tone={owedToYou > 0 ? "good" : undefined} />
            <Figure label="You owe" value={formatMYR(youOwe)} tone={youOwe > 0 ? "warn" : undefined} />
            <Figure label="Claims waiting" value={formatMYR(claiming)} />
          </div>

          <Segmented
            label="Show"
            options={[
              { id: "friends", label: `Friends${people.length ? ` ${people.length}` : ""}` },
              { id: "claims", label: `Claims${claims.length ? ` ${claims.length}` : ""}` },
              { id: "settled", label: "Settled" },
            ]}
            value={tab}
            onChange={setTab}
          />
          <FormError>{problem}</FormError>

          {tab === "friends" &&
            (people.length === 0 ? (
              <Empty>
                All square. Split a bill here, or open a purchase on the{" "}
                <Link href="/transactions" className="text-cyan-300 hover:underline">
                  Transactions page
                </Link>{" "}
                and choose “Split with friends”.
              </Empty>
            ) : (
              <ul className="space-y-4">
                {people.map((p) => (
                  <li key={p.person} className="rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate font-semibold">{p.person}</h2>
                        <p className={`text-sm ${p.net > 0 ? "text-emerald-400" : p.net < 0 ? "text-amber-300" : "text-slate-400"}`}>
                          {Math.abs(p.net) < 0.005 ? "Evens out" : p.net > 0 ? `Owes you ${formatMYR(p.net)}` : `You owe ${formatMYR(-p.net)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <CopyButton text={reminder(p)} label="Copy message" what={`for ${p.person}`} />
                        <button onClick={() => setSettling({ title: `Settle up with ${p.person}`, shares: p.shares })} className={smallClass}>
                          Settle up
                        </button>
                      </div>
                    </div>
                    <ul className="mt-3 divide-y divide-white/5">
                      {p.shares.map((s) => (
                        <ShareRow key={s.id} share={s} onPay={() => setSettling({ title: s.title, shares: [s] })} onDelete={() => remove(s)} />
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ))}

          {tab === "claims" &&
            (claims.length === 0 ? (
              <Empty>No claims waiting. Add one for anything your employer or insurer will pay back.</Empty>
            ) : (
              <section className="rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">Waiting to be paid back</h2>
                  <button onClick={exportClaims} className={smallClass}>
                    Export for your claim form
                  </button>
                </div>
                <ul className="divide-y divide-white/5">
                  {claims.map((s) => (
                    <ShareRow key={s.id} share={s} showPerson onPay={() => setSettling({ title: s.title, shares: [s] })} onDelete={() => remove(s)} />
                  ))}
                </ul>
              </section>
            ))}

          {tab === "settled" &&
            (settled.length === 0 ? (
              <Empty>Nothing settled yet.</Empty>
            ) : (
              <section className="rounded-[2rem] border border-white/10 bg-white/5 p-4 sm:p-6">
                <ul className="divide-y divide-white/5">
                  {settled.slice(0, SETTLED_SHOWN).map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-3 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-slate-200">{s.title}</span>
                        <span className="block truncate text-xs text-slate-400">
                          {s.person} · settled {shortDay(s.settledAt!, true)}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-slate-300">{formatMYR(s.amount)}</span>
                      <button onClick={() => reopen(s)} className={smallClass}>
                        Reopen
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-slate-400">Reopening doesn&apos;t touch any transaction that was added or marked when it was paid.</p>
              </section>
            ))}

          <p className="text-sm text-slate-400">
            Money you lent outright is on{" "}
            <Link href="/plan?tab=owe" className="text-cyan-300 hover:underline">
              Plan → Owe
            </Link>
            .
          </p>

          {adding && (
            <Modal title={adding === "split" ? "Split a bill" : "Claim something back"} onClose={() => setAdding(null)}>
              {adding === "split" ? (
                <SplitForm
                  people={knownPeople(shares, "SPLIT")}
                  onSaved={(next) => {
                    merge(next);
                    setTab("friends");
                    setAdding(null);
                  }}
                />
              ) : (
                <ClaimForm
                  people={knownPeople(shares, "CLAIM")}
                  onSaved={(next) => {
                    merge(next);
                    setTab("claims");
                    setAdding(null);
                  }}
                />
              )}
            </Modal>
          )}
          {settling && (
            <Modal title={settling.title} onClose={() => setSettling(null)}>
              <SettleForm
                shares={settling.shares}
                accounts={data.accounts}
                transactions={data.transactions}
                onDone={(next, ledgerChanged) => {
                  merge(next);
                  setSettling(null);
                  if (ledgerChanged) refresh();
                }}
              />
            </Modal>
          )}
        </div>
      )}
    </Page>
  );
}

function ShareRow({ share, showPerson = false, onPay, onDelete }: { share: OwedShare; showPerson?: boolean; onPay: () => void; onDelete: () => void }) {
  const left = leftOn(share);
  const days = daysBetween(share.date, today());
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate text-sm font-medium text-white">{share.title}</p>
        <p className="truncate text-xs text-slate-400">
          {showPerson && `${share.person} · `}
          {shortDay(share.date, true)}
          {days > 0 && ` · ${days} ${days === 1 ? "day" : "days"} ago`}
          {share.direction === "OUT" && " · they paid"}
        </p>
        {share.paid > 0 && (
          <div className="mt-1.5 max-w-60">
            <Bar pct={(share.paid / share.amount) * 100} label={`${formatMYR(share.paid)} of ${formatMYR(share.amount)} paid`} />
            <p className="mt-1 text-xs text-slate-400">
              {formatMYR(share.paid)} of {formatMYR(share.amount)} paid
            </p>
          </div>
        )}
      </div>
      <p className={`shrink-0 text-sm font-semibold tabular-nums ${share.direction === "IN" ? "text-emerald-400" : "text-amber-300"}`}>
        {share.direction === "IN" ? "+" : "-"}
        {formatMYR(left)}
      </p>
      <div className="flex shrink-0 gap-2">
        <button onClick={onPay} className={smallClass}>
          Paid
        </button>
        <ConfirmButton label="Delete" onConfirm={onDelete} />
      </div>
    </li>
  );
}
