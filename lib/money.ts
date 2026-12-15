"use client";

import { useEffect, useState } from "react";
import type { Currency, Expense, ExpenseCategory, Trip } from "./types";

export const CURRENCIES: Currency[] = ["TRY", "USD", "EUR"];

export const CURRENCY_LABELS: Record<string, string> = { TRY: "₺ TL", USD: "$ USD", EUR: "€ EUR" };

export const CATEGORIES: { id: ExpenseCategory; label: string; icon: string }[] = [
  { id: "transport", label: "Ulaşım", icon: "✈️" },
  { id: "stay", label: "Konaklama", icon: "🏨" },
  { id: "food", label: "Yeme içme", icon: "🍽️" },
  { id: "activity", label: "Gezi ve etkinlik", icon: "🎟️" },
  { id: "shopping", label: "Alışveriş", icon: "🛍️" },
  { id: "other", label: "Diğer", icon: "💳" },
];

export function formatMoney(amount: number, currency = "TRY") {
  try {
    return amount.toLocaleString("tr-TR", { style: "currency", currency, maximumFractionDigits: amount % 1 ? 2 : 0 });
  } catch {
    return `${amount} ${currency}`;
  }
}

/** Planlanan bütçe (eski kayıtlarda hayal seyahatinin "expense" alanı bütçeydi). */
export function tripBudget(t: Trip): { amount: number; currency: string } | null {
  if (t.budget != null) return { amount: t.budget, currency: t.budgetCurrency ?? t.currency ?? "TRY" };
  if (t.kind === "dream" && t.expense) return { amount: t.expense, currency: t.currency ?? "TRY" };
  return null;
}

/** Harcama kalemleri (eski kayıtlarda gerçekleşmiş seyahatin "expense" alanı tek kalem sayılır). */
export function tripExpenses(t: Trip): Expense[] {
  if (t.expenses) return t.expenses;
  if (t.kind !== "dream" && t.expense)
    return [{ id: "legacy", title: "Toplam harcama", amount: t.expense, currency: t.currency ?? "TRY", category: "other" }];
  return [];
}

/** 1 EUR karşılığı kurlar. */
export type Rates = Record<string, number>;

const RATES_KEY = "tripPin.fxRates.v1";
const RATES_TTL = 12 * 3600_000;

/**
 * Güncel kurlar: Frankfurter (Avrupa Merkez Bankası ve TCMB verisi, ücretsiz, anahtarsız).
 * Günde iki kez yenilenir; çevrimdışıyken son alınan kurlar kullanılır.
 */
export function useRates() {
  const [rates, setRates] = useState<{ rates: Rates; date: string } | null>(null);
  useEffect(() => {
    let cached: { rates: Rates; date: string; at: number } | null = null;
    try {
      cached = JSON.parse(localStorage.getItem(RATES_KEY) ?? "null");
    } catch {
      cached = null;
    }
    if (cached) setRates(cached);
    if (cached && Date.now() - cached.at < RATES_TTL) return;
    let cancelled = false;
    fetch("https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,TRY")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: { date: string; rates: Rates }) => {
        if (cancelled || !j.rates?.USD || !j.rates?.TRY) return;
        const v = { rates: { EUR: 1, ...j.rates }, date: j.date, at: Date.now() };
        localStorage.setItem(RATES_KEY, JSON.stringify(v));
        setRates(v);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return rates;
}

/** Tutarı başka para birimine çevirir; kur bilinmiyorsa null. */
export function convert(amount: number, from: string, to: string, rates: Rates | undefined) {
  if (from === to) return amount;
  const a = rates?.[from];
  const b = rates?.[to];
  if (!a || !b) return null;
  return (amount / a) * b;
}

/** Para birimine göre toplamlar. */
export function sumByCurrency(items: { amount: number; currency: string }[]) {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.currency, (m.get(i.currency) ?? 0) + i.amount);
  return m;
}

/** Toplamları tek para birimine çevirir; çevrilemeyen varsa null. */
export function totalIn(byCur: Map<string, number>, to: string, rates: Rates | undefined) {
  let sum = 0;
  for (const [c, a] of byCur) {
    const v = convert(a, c, to, rates);
    if (v == null) return null;
    sum += v;
  }
  return sum;
}
