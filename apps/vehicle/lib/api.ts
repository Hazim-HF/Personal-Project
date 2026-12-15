// NEXT_PUBLIC_API_URL is baked in when the site is built. If a deploy is ever
// built without it, the live site still uses the hosted API rather than
// localhost (nothing there on a visitor's device or on Vercel's servers):
// in the browser on a *.hazimfitri.com address, and on the server in
// Vercel's production deployment.
function apiUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  const live =
    typeof window === "undefined"
      ? process.env.VERCEL_ENV === "production"
      : /(^|\.)hazimfitri\.com$/.test(window.location.hostname);
  return live ? "https://api.hazimfitri.com" : "http://localhost:5000";
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiUrl()}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(body.message || "Something went wrong", res.status);
  }

  return body as T;
}

export type User = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
};

export type VehicleType = "CAR" | "MOTORCYCLE" | "TRUCK" | "VAN" | "OTHER";

export type Vehicle = {
  id: string;
  name: string;
  type: VehicleType;
  make: string | null;
  model: string | null;
  year: number | null;
  plateNumber: string | null;
  mileage: number;
  _count?: { serviceRecords: number };
};

export type ServiceCategory =
  | "OIL_CHANGE"
  | "FILTER"
  | "BRAKES"
  | "TIRES"
  | "BELT"
  | "BATTERY"
  | "AIRCOND"
  | "INSPECTION"
  | "REPAIR"
  | "OTHER";

export type PaymentMethod = "CASH" | "CARD" | "EWALLET" | "TRANSFER" | "OTHER";

export type ServiceItem = {
  id: string;
  category: ServiceCategory;
  name: string;
  cost: string;
  sortOrder: number;
};

export type ServiceRecord = {
  id: string;
  vehicleId: string;
  category: ServiceCategory;
  title: string;
  date: string;
  mileage: number | null; // null when the reading isn't known
  cost: string;
  workshop: string | null;
  notes: string | null;
  nextDueDate: string | null;
  nextDueMileage: number | null;
  paymentMethod: PaymentMethod | null;
  items: ServiceItem[];
  vehicle: { id: string; name: string; plateNumber: string | null };
};

export function getMe() {
  return apiFetch<{ user: User }>("/api/me");
}

export function login(email: string, password: string) {
  return apiFetch<{ user: User }>("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function register(name: string, email: string, password: string) {
  return apiFetch<{ user: User }>("/api/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
}

export function forgotPassword(email: string) {
  return apiFetch<{ message: string }>("/api/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(token: string, password: string) {
  return apiFetch<{ message: string }>("/api/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

export function logout() {
  return apiFetch<{ message: string }>("/api/logout", { method: "POST" });
}

export function getVehicles() {
  return apiFetch<{ vehicles: Vehicle[] }>("/api/vehicles");
}

export type NewVehicleInput = {
  name: string;
  type: VehicleType;
  make?: string;
  model?: string;
  year?: string;
  plateNumber?: string;
  mileage?: string;
};

export function createVehicle(input: NewVehicleInput) {
  return apiFetch<{ vehicle: Vehicle }>("/api/vehicles", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getServiceRecords() {
  return apiFetch<{ serviceRecords: ServiceRecord[] }>("/api/service-records");
}

export type ServiceItemInput = {
  category: ServiceCategory;
  name: string;
  cost: string;
};

export type ServiceRecordInput = {
  vehicleId: string;
  date: string;
  mileage: string;
  items: ServiceItemInput[];
  workshop?: string;
  notes?: string;
  paymentMethod?: PaymentMethod;
  nextDueDate?: string;
  nextDueMileage?: string;
};

export function getServiceRecord(id: string) {
  return apiFetch<{ serviceRecord: ServiceRecord }>(`/api/service-records/${id}`);
}

export function createServiceRecord(input: ServiceRecordInput) {
  return apiFetch<{ serviceRecord: ServiceRecord }>("/api/service-records", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateServiceRecord(id: string, input: ServiceRecordInput) {
  return apiFetch<{ serviceRecord: ServiceRecord }>(`/api/service-records/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function deleteServiceRecord(id: string) {
  return apiFetch<{ message: string }>(`/api/service-records/${id}`, { method: "DELETE" });
}
