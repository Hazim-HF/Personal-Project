import { type OwedShare } from "@/lib/api";

// Splitting a bill and adding up who owes whom.

export type SplitMethod = "EVEN" | "AMOUNT" | "PERCENT" | "PARTS";
export const SPLIT_METHODS: { id: SplitMethod; label: string; unit: string }[] = [
  { id: "EVEN", label: "Evenly", unit: "" },
  { id: "AMOUNT", label: "Amounts", unit: "RM" },
  { id: "PERCENT", label: "Percent", unit: "%" },
  { id: "PARTS", label: "Parts", unit: "parts" },
];

const cents = (v: number) => Math.round(v * 100) / 100;

// What each person owes, and what's left as yours. Rounding always lands on
// your share, so the parts add up to the bill. `extra` (percent) puts tax and
// service on top of typed amounts.
export function splitBill({
  total,
  method,
  values,
  mine,
  extra = 0,
}: {
  total: number;
  method: SplitMethod;
  // One number per person: an amount, a percentage or parts.
  values: number[];
  // Your parts, or 0 when you aren't part of the bill (EVEN, PARTS).
  mine: number;
  extra?: number;
}) {
  let shares: number[] = [];
  if (method === "EVEN") shares = values.map(() => total / (values.length + (mine > 0 ? 1 : 0)));
  else if (method === "AMOUNT") shares = values.map((v) => v * (1 + extra / 100));
  else if (method === "PERCENT") shares = values.map((v) => (total * v) / 100);
  else {
    const parts = values.reduce((s, v) => s + v, mine);
    shares = values.map((v) => (parts > 0 ? (total * v) / parts : 0));
  }
  shares = shares.map(cents);
  const yours = cents(total - shares.reduce((s, v) => s + v, 0));
  // Without you in it, the leftover cents go to the first person.
  if (mine === 0 && method !== "AMOUNT" && method !== "PERCENT" && shares.length && Math.abs(yours) < 0.1) {
    return { shares: shares.map((v, i) => (i === 0 ? cents(v + yours) : v)), yours: 0 };
  }
  return { shares, yours };
}

export const leftOn = (s: OwedShare) => (s.settledAt ? 0 : cents(s.amount - s.paid));
// Positive when they owe you.
export const signedLeft = (s: OwedShare) => (s.direction === "IN" ? leftOn(s) : -leftOn(s));

export type PersonBalance = { person: string; net: number; shares: OwedShare[] };

// Open bills per person, netted into one figure each way.
export function balancesByPerson(shares: OwedShare[]): PersonBalance[] {
  const map = new Map<string, PersonBalance>();
  for (const s of shares) {
    if (s.kind !== "SPLIT" || s.settledAt) continue;
    const key = s.person.trim().toLowerCase();
    const entry = map.get(key) ?? { person: s.person, net: 0, shares: [] };
    entry.net = cents(entry.net + signedLeft(s));
    entry.shares.push(s);
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}

// Names used before, most recent first, to offer while typing.
export function knownPeople(shares: OwedShare[], kind: OwedShare["kind"]) {
  return [...new Map(shares.filter((s) => s.kind === kind).map((s) => [s.person.toLowerCase(), s.person])).values()];
}
