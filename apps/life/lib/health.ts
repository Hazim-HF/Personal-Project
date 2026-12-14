import type { Weight } from "@/lib/api";
import { addDays } from "@/lib/life";

export const formatKg = (kg: number) => `${kg % 1 === 0 ? kg : kg.toFixed(1)} kg`;

// "+0.4 kg", "−1.2 kg", "±0 kg"
export function signedKg(diff: number) {
  const r = Math.round(diff * 10) / 10;
  if (r === 0) return "±0 kg";
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(1)} kg`;
}

export function toGoLabel(weight: number, target: number) {
  const diff = Math.round((weight - target) * 10) / 10;
  if (diff === 0) return "On target";
  return diff > 0 ? `${diff.toFixed(1)} kg to lose` : `${Math.abs(diff).toFixed(1)} kg to gain`;
}

// Share of the way from the first weigh-in to the target, 0 to 1.
export function targetProgress(weights: Weight[], target: number) {
  if (weights.length < 1) return null;
  const start = weights[0].weight;
  const now = weights[weights.length - 1].weight;
  if (start === target) return now === target ? 1 : 0;
  return Math.min(Math.max((start - now) / (start - target), 0), 1);
}

// The latest weigh-in on or before a day.
export function weightOn(weights: Weight[], day: string) {
  let found: Weight | null = null;
  for (const w of weights) if (w.day <= day) found = w;
  return found;
}

export const weightDaysAgo = (weights: Weight[], today: string, days: number) => weightOn(weights, addDays(today, -days));

export function bmi(weight: number, heightCm: number) {
  const m = heightCm / 100;
  return weight / (m * m);
}

// Malaysian (Asian) adult cut-offs, lower than WHO's 25 and 30.
export function bmiLabel(value: number) {
  if (value < 18.5) return "Underweight";
  if (value < 23) return "Healthy";
  if (value < 27.5) return "Overweight";
  return "Obese";
}

// The weights with a healthy BMI (18.5 up to, not including, 23) at a height,
// rounded inwards to 0.1 kg.
export function healthyRange(heightCm: number) {
  const m2 = (heightCm / 100) ** 2;
  return { low: Math.ceil(18.5 * m2 * 10) / 10, high: Math.floor(22.99 * m2 * 10) / 10 };
}
