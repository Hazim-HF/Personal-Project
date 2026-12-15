import type { PaymentMethod, ServiceCategory, ServiceRecord, Vehicle, VehicleType } from "@/lib/api";

export const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: "CAR", label: "Car" },
  { value: "MOTORCYCLE", label: "Motorcycle" },
  { value: "TRUCK", label: "Truck" },
  { value: "VAN", label: "Van" },
  { value: "OTHER", label: "Other" },
];

// `chip` colours a category's pill, `dot` its marker. Kept as whole class
// strings so Tailwind picks them up.
export const SERVICE_CATEGORIES: {
  value: ServiceCategory;
  label: string;
  icon: string;
  chip: string;
  dot: string;
}[] = [
  { value: "OIL_CHANGE", label: "Oil", icon: "🛢️", chip: "border-amber-400/40 bg-amber-400/10 text-amber-300", dot: "bg-amber-400" },
  { value: "FILTER", label: "Filter", icon: "🧽", chip: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300", dot: "bg-emerald-400" },
  { value: "BRAKES", label: "Brake", icon: "🛑", chip: "border-rose-400/40 bg-rose-400/10 text-rose-300", dot: "bg-rose-400" },
  { value: "TIRES", label: "Tyre", icon: "🛞", chip: "border-slate-400/40 bg-slate-400/10 text-slate-200", dot: "bg-slate-300" },
  { value: "BELT", label: "Belt", icon: "➰", chip: "border-violet-400/40 bg-violet-400/10 text-violet-300", dot: "bg-violet-400" },
  { value: "BATTERY", label: "Battery", icon: "🔋", chip: "border-cyan-400/40 bg-cyan-400/10 text-cyan-300", dot: "bg-cyan-400" },
  { value: "AIRCOND", label: "Aircond", icon: "❄️", chip: "border-sky-400/40 bg-sky-400/10 text-sky-300", dot: "bg-sky-400" },
  { value: "INSPECTION", label: "Inspection", icon: "📋", chip: "border-fuchsia-400/40 bg-fuchsia-400/10 text-fuchsia-300", dot: "bg-fuchsia-400" },
  { value: "REPAIR", label: "Repair", icon: "🔧", chip: "border-orange-400/40 bg-orange-400/10 text-orange-300", dot: "bg-orange-400" },
  { value: "OTHER", label: "Other", icon: "🧰", chip: "border-white/15 bg-white/5 text-slate-300", dot: "bg-slate-400" },
];

export const PAYMENT_METHODS: { value: PaymentMethod; label: string; short: string }[] = [
  { value: "CASH", label: "Cash", short: "Cash" },
  { value: "CARD", label: "Debit/Credit Card", short: "Card" },
  { value: "EWALLET", label: "E-Wallet", short: "E-Wallet" },
  { value: "TRANSFER", label: "Online Transfer", short: "Transfer" },
  { value: "OTHER", label: "Other", short: "Other" },
];

export function paymentLabel(method: PaymentMethod | null) {
  return PAYMENT_METHODS.find((m) => m.value === method)?.label ?? null;
}

export function categoryMeta(category: ServiceCategory) {
  return SERVICE_CATEGORIES.find((c) => c.value === category) ?? SERVICE_CATEGORIES[SERVICE_CATEGORIES.length - 1];
}

export function vehicleTypeIcon(type: VehicleType) {
  return { CAR: "🚗", MOTORCYCLE: "🏍️", TRUCK: "🚚", VAN: "🚐", OTHER: "🚙" }[type] ?? "🚙";
}

export function vehicleTypeLabel(type: VehicleType) {
  return VEHICLE_TYPES.find((t) => t.value === type)?.label ?? type;
}

export function formatMoney(amount: number) {
  return new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(amount);
}

export function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}

export function formatLongDate(date: string) {
  return new Date(date).toLocaleDateString("en-MY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatMonthYear(date: string) {
  return new Date(date).toLocaleDateString("en-MY", { month: "short", year: "2-digit" });
}

export function formatMileage(km: number | null) {
  if (km === null) return "Mileage not recorded";
  return `${km.toLocaleString("en-MY")} km`;
}

// How soon a reminder counts as "due soon".
const DUE_SOON_DAYS = 30;
const DUE_SOON_KM = 1000;

export type Reminder = {
  record: ServiceRecord;
  vehicle: Vehicle;
  overdue: boolean;
  dueSoon: boolean;
};

// The latest record per vehicle + category decides what's next; older records
// in the same category have been superseded.
export function upcomingReminders(records: ServiceRecord[], vehicles: Vehicle[]): Reminder[] {
  const latest = new Map<string, ServiceRecord>();
  for (const record of records) {
    const key = `${record.vehicleId}:${record.category}`;
    const current = latest.get(key);
    if (!current || new Date(record.date) > new Date(current.date)) latest.set(key, record);
  }

  const now = Date.now();
  const reminders: Reminder[] = [];

  for (const record of latest.values()) {
    if (!record.nextDueDate && record.nextDueMileage === null) continue;
    const vehicle = vehicles.find((v) => v.id === record.vehicleId);
    if (!vehicle) continue;

    const daysLeft = record.nextDueDate
      ? (new Date(record.nextDueDate).getTime() - now) / 86_400_000
      : Infinity;
    const kmLeft = record.nextDueMileage !== null ? record.nextDueMileage - vehicle.mileage : Infinity;

    reminders.push({
      record,
      vehicle,
      overdue: daysLeft < 0 || kmLeft < 0,
      dueSoon: daysLeft <= DUE_SOON_DAYS || kmLeft <= DUE_SOON_KM,
    });
  }

  return reminders.sort((a, b) => Number(b.overdue) - Number(a.overdue) || Number(b.dueSoon) - Number(a.dueSoon));
}

export function describeDue(reminder: Reminder) {
  const parts: string[] = [];
  if (reminder.record.nextDueDate) parts.push(formatDate(reminder.record.nextDueDate));
  if (reminder.record.nextDueMileage !== null) parts.push(`at ${formatMileage(reminder.record.nextDueMileage)}`);
  return `${reminder.overdue ? "Overdue" : "Due"} ${parts.join(" or ")}`;
}
