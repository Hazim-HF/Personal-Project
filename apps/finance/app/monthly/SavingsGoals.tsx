"use client";

import { useState, type FormEvent } from "react";
import {
  ApiError,
  createGoal,
  deleteGoal,
  updateGoal,
  type Account,
  type SavingsGoal,
  type SavingsGoalInput,
  type Transaction,
} from "@/lib/api";
import { monthKey } from "@/lib/finance";
import { formatRM } from "@/app/dashboard/charts";
import { Bar, Panel, keyOf, monthName } from "./monthParts";
import { type Drilldown } from "@/app/dashboard/TransactionsModal";

// Savings goals for the month view, budget-planner style: for each goal, what
// it needs each month to reach its target in time, what actually went in this
// month, and how far along it is. A goal tied to an account (an AEON savings
// pot, say) follows that account's balance; one without keeps a "saved so far"
// figure you update by hand.

// Accounts that can't hold savings.
const NOT_SAVINGS = new Set(["CREDIT_CARD", "LOAN"]);
// Pot names that are the account itself rather than something to save for.
const NOT_A_GOAL = /savings account|current account|master|main/i;

// What a transaction did to one account's balance.
function effectOn(tx: Transaction, accountId: string) {
  const amount = Number(tx.amount);
  let effect = 0;
  if (tx.account.id === accountId) effect += tx.type === "INCOME" ? amount : -amount;
  if (tx.type === "TRANSFER" && tx.transferAccount?.id === accountId) effect += amount;
  return effect;
}

// "AEON Bank - Emergency fund" -> "Emergency fund".
function potName(account: Account) {
  const parts = account.name.split(" - ");
  return parts.length > 1 ? parts.slice(1).join(" - ") : account.name;
}

function monthsBetweenInclusive(fromKey: string, toKey: string) {
  const [fy, fm] = fromKey.split("-").map(Number);
  const [ty, tm] = toKey.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm) + 1;
}

type Draft = {
  id: string | null;
  name: string;
  target: string;
  saved: string;
  accountId: string;
  targetMonth: string;
};

const emptyDraft: Draft = { id: null, name: "", target: "", saved: "", accountId: "", targetMonth: "" };

export default function SavingsGoals({
  month,
  accounts,
  transactions,
  goals,
  onGoalsChange,
  onDrill,
}: {
  month: string;
  accounts: Account[];
  transactions: Transaction[];
  // null = the goals couldn't be loaded.
  goals: SavingsGoal[] | null;
  onGoalsChange?: (goals: SavingsGoal[]) => void;
  onDrill: (drill: Drilldown) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const nowKey = monthKey(new Date());
  const label = monthName(month);
  const short = monthName(month, "short");
  const canEdit = goals !== null && !!onGoalsChange;
  const savingsAccounts = accounts.filter((a) => !NOT_SAVINGS.has(a.type));

  if (goals === null) {
    return (
      <Panel className="lg:col-span-2" title="Savings goals">
        <p className="py-4 text-center text-sm text-slate-400">
          Savings goals couldn&apos;t be loaded. If you run the API yourself, restart it so it picks up goals.
        </p>
      </Panel>
    );
  }

  const rows = goals.map((goal) => {
    const account = goal.account ? accounts.find((a) => a.id === goal.account!.id) ?? null : null;
    let savedEnd = goal.currentAmount;
    let savedStart = goal.currentAmount;
    let putIn: number | null = null;
    const monthTxs: Transaction[] = [];
    if (account) {
      // Rebuild the balance at the start and end of the month from today's.
      let after = 0;
      let during = 0;
      for (const tx of transactions) {
        const k = keyOf(tx);
        if (k < month || (tx.account.id !== account.id && tx.transferAccount?.id !== account.id)) continue;
        const e = effectOn(tx, account.id);
        if (k > month) after += e;
        else {
          during += e;
          monthTxs.push(tx);
        }
      }
      savedEnd = Number(account.balance) - after;
      savedStart = savedEnd - during;
      putIn = during;
    }

    const reached = savedEnd >= goal.targetAmount;
    const targetKey = goal.targetDate ? monthKey(new Date(goal.targetDate)) : null;
    // A hand-kept figure is today's, so its plan runs from this month.
    const fromKey = account ? month : month > nowKey ? month : nowKey;
    const monthsLeft = targetKey ? monthsBetweenInclusive(fromKey, targetKey) : null;
    const remaining = Math.max(goal.targetAmount - savedStart, 0);
    const needed = !reached && monthsLeft !== null && monthsLeft > 0 ? remaining / monthsLeft : null;
    const overdue = !reached && monthsLeft !== null && monthsLeft <= 0;
    return { goal, account, savedEnd, putIn, monthTxs, reached, targetKey, monthsLeft, needed, overdue };
  });

  const totalNeeded = rows.reduce((s, r) => s + (r.needed ?? 0), 0);
  const tracked = rows.filter((r) => r.putIn !== null);
  const totalPutIn = tracked.reduce((s, r) => s + (r.putIn ?? 0), 0);

  // Savings pots not yet tied to a goal, offered as one-click starting points.
  const linked = new Set(goals.map((g) => g.account?.id).filter(Boolean));
  const suggestions = savingsAccounts.filter(
    (a) => a.type === "SAVINGS" && a.name.includes(" - ") && !NOT_A_GOAL.test(potName(a)) && !linked.has(a.id)
  );

  function startNew(account?: Account) {
    setError(null);
    setConfirmDelete(false);
    setDraft(account ? { ...emptyDraft, name: potName(account), accountId: account.id } : { ...emptyDraft });
  }

  function startEdit(goal: SavingsGoal) {
    setError(null);
    setConfirmDelete(false);
    setDraft({
      id: goal.id,
      name: goal.name,
      target: String(goal.targetAmount),
      saved: goal.currentAmount ? String(goal.currentAmount) : "",
      accountId: goal.account?.id ?? "",
      targetMonth: goal.targetDate ? monthKey(new Date(goal.targetDate)) : "",
    });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft || !onGoalsChange) return;
    const input: SavingsGoalInput = {
      name: draft.name.trim(),
      targetAmount: Number(draft.target),
      targetDate: draft.targetMonth || null,
      accountId: draft.accountId || null,
      ...(draft.accountId ? {} : { currentAmount: Number(draft.saved || 0) }),
    };
    setSaving(true);
    setError(null);
    try {
      if (draft.id) {
        const { goal } = await updateGoal(draft.id, input);
        onGoalsChange(goals!.map((g) => (g.id === goal.id ? goal : g)));
      } else {
        const { goal } = await createGoal(input);
        onGoalsChange([...goals!, goal]);
      }
      setDraft(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the goal");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!draft?.id || !onGoalsChange) return;
    setSaving(true);
    setError(null);
    try {
      await deleteGoal(draft.id);
      onGoalsChange(goals!.filter((g) => g.id !== draft.id));
      setDraft(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't delete the goal");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400";

  return (
    <Panel
      className="lg:col-span-2"
      title="Savings goals"
      subtitle={
        goals.length
          ? `What each goal needs a month to land on time, and what went in during ${label}`
          : "Set what you're saving for and by when; goals in a savings pot track themselves"
      }
      actions={
        canEdit && !draft ? (
          <button
            type="button"
            onClick={() => startNew()}
            className="rounded-full border border-cyan-400/40 px-4 py-1.5 text-sm text-cyan-300 transition hover:bg-cyan-400/10"
          >
            + Add goal
          </button>
        ) : undefined
      }
    >
      {draft && (
        <form onSubmit={save} className="mb-5 rounded-3xl border border-cyan-400/20 bg-cyan-400/5 p-4">
          <p className="mb-3 text-sm font-medium text-white">{draft.id ? "Edit goal" : "New goal"}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs text-slate-400">
              Kept in
              <select
                value={draft.accountId}
                onChange={(e) => {
                  const account = savingsAccounts.find((a) => a.id === e.target.value);
                  setDraft({ ...draft, accountId: e.target.value, name: draft.name || (account ? potName(account) : "") });
                }}
                className={inputClass}
              >
                <option value="">No separate account (I&apos;ll update it)</option>
                {savingsAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-slate-400">
              Goal
              <input
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Emergency fund"
                className={inputClass}
              />
            </label>
            <label className="block text-xs text-slate-400">
              Target (RM)
              <input
                required
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={draft.target}
                onChange={(e) => setDraft({ ...draft, target: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs text-slate-400">
              Reach it by <span className="text-slate-500">(optional)</span>
              <input
                type="month"
                value={draft.targetMonth}
                min={nowKey}
                onChange={(e) => setDraft({ ...draft, targetMonth: e.target.value })}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </label>
            {!draft.accountId && (
              <label className="block text-xs text-slate-400">
                Saved so far (RM)
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={draft.saved}
                  onChange={(e) => setDraft({ ...draft, saved: e.target.value })}
                  className={inputClass}
                />
              </label>
            )}
          </div>
          {draft.accountId && (
            <p className="mt-2 text-xs text-slate-500">Progress follows this account&apos;s balance, so there&apos;s nothing to update.</p>
          )}
          {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-cyan-400 px-5 py-2 text-sm font-medium text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {saving ? "Saving..." : draft.id ? "Save changes" : "Add goal"}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-full px-4 py-2 text-sm text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            {draft.id && (
              <button
                type="button"
                disabled={saving}
                onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
                className={`ml-auto rounded-full px-4 py-2 text-sm transition disabled:opacity-50 ${
                  confirmDelete ? "bg-rose-500 font-medium text-white hover:bg-rose-400" : "text-rose-300 hover:text-rose-200"
                }`}
              >
                {confirmDelete ? "Yes, delete this goal" : "Delete goal"}
              </button>
            )}
          </div>
        </form>
      )}

      {goals.length === 0 && !draft ? (
        <div className="py-2 text-center">
          <p className="text-sm text-slate-400">No savings goals yet.</p>
          {canEdit && suggestions.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <span className="w-full text-xs text-slate-500">Your savings pots look like goals already:</span>
              {suggestions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => startNew(a)}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-slate-200 transition hover:border-cyan-400/40 hover:text-white"
                >
                  + {potName(a)}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((r) => {
              const pct = r.goal.targetAmount > 0 ? (Math.max(r.savedEnd, 0) / r.goal.targetAmount) * 100 : 0;
              const onTrack = r.needed !== null && r.putIn !== null ? r.putIn >= r.needed - 0.005 : null;
              return (
                <li key={r.goal.id} className="flex min-w-0 flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">{r.goal.name}</p>
                      <p className="truncate text-xs text-slate-500">{r.account ? `In ${r.account.name}` : "Updated by hand"}</p>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => startEdit(r.goal)}
                        aria-label={`Edit ${r.goal.name}`}
                        className="shrink-0 rounded-full px-2 py-0.5 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  <p className="mt-3 text-xl font-semibold tabular-nums text-white">
                    {formatRM(r.savedEnd)}
                    <span className="text-sm font-normal text-slate-400"> of {formatRM(r.goal.targetAmount)}</span>
                  </p>
                  <Bar value={Math.max(r.savedEnd, 0)} max={r.goal.targetAmount} thick />
                  <p className="mt-1 text-xs text-slate-400">
                    {r.reached ? (
                      <span className="text-emerald-400">✓ Reached</span>
                    ) : (
                      `${pct < 1 && pct > 0 ? "<1" : Math.floor(pct)}% · ${formatRM(r.goal.targetAmount - r.savedEnd)} to go`
                    )}
                    {r.account && month !== nowKey ? ` · at end of ${short}` : ""}
                  </p>
                  <dl className="mt-3 space-y-1 border-t border-white/10 pt-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-400">Needed per month</dt>
                      <dd className="tabular-nums text-slate-200">
                        {r.reached ? "—" : r.needed !== null ? formatRM(r.needed) : r.overdue ? <span className="text-amber-300">Date passed</span> : "No deadline"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-400">Put in during {short}</dt>
                      <dd>
                        {r.putIn === null ? (
                          <span className="text-slate-500">Not tracked</span>
                        ) : r.monthTxs.length ? (
                          <button
                            type="button"
                            onClick={() =>
                              onDrill({
                                title: `${r.goal.name} in ${label}`,
                                subtitle: `Money in and out of ${r.account!.name}`,
                                transactions: r.monthTxs,
                              })
                            }
                            className={`tabular-nums underline decoration-dotted underline-offset-4 hover:decoration-solid ${
                              r.putIn > 0 ? "text-emerald-400" : r.putIn < 0 ? "text-rose-400" : "text-slate-300"
                            }`}
                          >
                            {r.putIn < 0 ? `−${formatRM(-r.putIn)}` : formatRM(r.putIn)}
                          </button>
                        ) : (
                          <span className="tabular-nums text-slate-400">{formatRM(0)}</span>
                        )}
                      </dd>
                    </div>
                    {r.targetKey && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-400">Target date</dt>
                        <dd className="text-slate-200">
                          {monthName(r.targetKey, "short")}
                          {!r.reached && r.monthsLeft !== null && r.monthsLeft > 0 && (
                            <span className="text-slate-500"> · {r.monthsLeft} mo left</span>
                          )}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {onTrack !== null && (
                    <p
                      className={`mt-2 text-xs ${
                        onTrack ? "text-emerald-400" : month === nowKey ? "text-slate-400" : "text-amber-300"
                      }`}
                    >
                      {onTrack
                        ? `✓ On track in ${short}`
                        : month === nowKey
                          ? `${formatRM(r.needed! - r.putIn!)} still to put in this month`
                          : `${formatRM(r.needed! - r.putIn!)} short in ${short}`}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {(totalNeeded > 0 || tracked.length > 0) && (
            <p className="mt-4 text-sm text-slate-400">
              {tracked.length > 0 && (
                <>
                  Into goals during {short}:{" "}
                  <span className="font-medium tabular-nums text-white">
                    {totalPutIn < 0 ? `−${formatRM(-totalPutIn)}` : formatRM(totalPutIn)}
                  </span>
                </>
              )}
              {tracked.length > 0 && totalNeeded > 0 && " · "}
              {totalNeeded > 0 && (
                <>
                  your goals need <span className="font-medium tabular-nums text-white">{formatRM(totalNeeded)}</span> a month
                </>
              )}
            </p>
          )}
        </>
      )}
    </Panel>
  );
}
