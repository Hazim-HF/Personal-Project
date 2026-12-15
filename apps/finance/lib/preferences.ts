import { useSyncExternalStore } from "react";
import { getPreferences, type PayRate } from "@/lib/api";
import { monthKey } from "@/lib/finance";

// Prices as hours of work: what you take home for an hour, after the unpaid
// time and costs the job brings, and a switch that turns every amount in the
// app into hours. Also holds the day your month starts on.

const MODE_KEY = "finance:show-hours";
const WEEKS_PER_MONTH = 52 / 12;

export type Preferences = {
  // Showing hours right now (only ever true once there's a pay rate).
  hours: boolean;
  payRates: PayRate[];
  monthStartDay: number;
  loaded: boolean;
  // formatRM as a fresh function after every change, so memos that build text
  // with it know to run again.
  format: (value: number, date?: string) => string;
};

// Always money: tax, loans and anything you'd copy into a form.
export function formatMYR(value: number) {
  return new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(value);
}

const EMPTY: Preferences = { hours: false, payRates: [], monthStartDay: 1, loaded: false, format: (v) => formatMYR(v) };
let state = EMPTY;
let request: Promise<void> | null = null;
const listeners = new Set<() => void>();

function update(next: Partial<Preferences>) {
  state = { ...state, ...next, format: (value, date) => hoursText(value, date) ?? formatMYR(value) };
  listeners.forEach((l) => l());
}

const wantsHours = () => {
  try {
    return localStorage.getItem(MODE_KEY) === "1";
  } catch {
    return false;
  }
};

// Read once per visit; pages that change them call setPayRates / setMonthStartDay.
export function loadPreferences() {
  request ??= getPreferences()
    .then((p) =>
      update({ payRates: p.payRates, monthStartDay: p.monthStartDay, hours: wantsHours() && p.payRates.length > 0, loaded: true })
    )
    .catch(() => {
      // Signed out, or an API without this yet: amounts simply stay in RM.
      request = null;
    });
  return request;
}

export function setPayRates(payRates: PayRate[]) {
  update({ payRates, hours: payRates.length > 0 && wantsHours() });
}

export function setMonthStartDay(monthStartDay: number) {
  update({ monthStartDay });
}

export function setHours(on: boolean) {
  try {
    localStorage.setItem(MODE_KEY, on ? "1" : "0");
  } catch {
    // Private browsing: it still works until the page is closed.
  }
  update({ hours: on && state.payRates.length > 0 });
}

// On sign-out, so the next person doesn't see the last one's pay.
export function clearPreferences() {
  request = null;
  update(EMPTY);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

// Re-renders the component when the switch or the pay changes.
export function usePreferences(): Preferences {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY
  );
}

// ---------------------------------------------------------------------------
// Months that start on payday

// The month `offset` from `month` (0 = January), starting on `startDay`, or
// on its last day when it's shorter. The end is the next one's start.
export function monthRange(year: number, month: number, startDay: number) {
  const startOf = (m: number) => new Date(year, m, Math.min(startDay, new Date(year, m + 1, 0).getDate()));
  return { start: startOf(month), end: startOf(month + 1) };
}

// The month we're in, as "YYYY-MM". Named after the month it starts in, so
// with payday on the 25th, 3 March is still February's.
export function currentMonth(startDay: number, now = new Date()) {
  const started = now >= monthRange(now.getFullYear(), now.getMonth(), startDay).start;
  return monthKey(new Date(now.getFullYear(), now.getMonth() - (started ? 0 : 1), 1));
}

// ---------------------------------------------------------------------------
// The maths

type PayFigures = Omit<PayRate, "id" | "fromMonth">;

export function monthlyPay(r: PayFigures) {
  if (r.period === "HOUR") return r.amount * r.hoursPerWeek * WEEKS_PER_MONTH;
  return r.period === "YEAR" ? r.amount / 12 : r.amount;
}

// Pay for an hour of work on paper.
export function plainHourly(r: PayFigures) {
  return r.hoursPerWeek > 0 ? monthlyPay(r) / (r.hoursPerWeek * WEEKS_PER_MONTH) : 0;
}

// What an hour of your life brings in: pay less what the job costs you,
// spread over the paid hours and the unpaid ones around them.
export function trueHourly(r: PayFigures) {
  const hours = (r.hoursPerWeek + r.extraHoursPerWeek) * WEEKS_PER_MONTH;
  return hours > 0 ? Math.max(monthlyPay(r) - r.extraCostsPerMonth, 0) / hours : 0;
}

// The rate that applied on a date: the latest one set up to that month, or
// the first one for anything before it. No date means now.
export function hourlyOn(payRates: PayRate[], date?: string | Date) {
  if (!payRates.length) return 0;
  const key = monthKey(date ? new Date(date) : new Date());
  const sorted = [...payRates].sort((a, b) => a.fromMonth.localeCompare(b.fromMonth));
  return trueHourly(sorted.filter((r) => r.fromMonth <= key).pop() ?? sorted[0]);
}

export function formatHours(hours: number) {
  const sign = hours < 0 ? "-" : "";
  const minutes = Math.round(Math.abs(hours) * 60);
  if (minutes === 0) return hours === 0 ? "0 min" : `${sign}<1 min`;
  if (minutes < 60) return `${sign}${minutes} min`;
  if (minutes < 600) {
    const rest = minutes % 60;
    return `${sign}${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
  }
  return `${sign}${Math.round(minutes / 60).toLocaleString("en-MY")} h`;
}

// An amount as hours when the switch is on; null means show money as usual.
export function hoursText(value: number, date?: string | Date) {
  if (!state.hours) return null;
  const rate = hourlyOn(state.payRates, date);
  return rate > 0 ? formatHours(value / rate) : null;
}

export function compactHoursText(value: number) {
  if (!state.hours) return null;
  const rate = hourlyOn(state.payRates);
  if (rate <= 0) return null;
  const h = value / rate;
  return Math.abs(h) >= 1 || h === 0 ? `${Math.round(h).toLocaleString("en-MY")}h` : `${Math.round(h * 60)}m`;
}
