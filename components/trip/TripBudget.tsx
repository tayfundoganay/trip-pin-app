"use client";

import { useState } from "react";
import {
  CATEGORIES,
  convert,
  CURRENCIES,
  CURRENCY_LABELS,
  formatMoney,
  sumByCurrency,
  totalIn,
  tripBudget,
  tripExpenses,
  type Rates,
} from "@/lib/money";
import { newId } from "@/lib/storage";
import type { Expense, ExpenseCategory, Trip } from "@/lib/types";

interface Props {
  trip: Trip;
  onUpdate: (patch: Partial<Trip>) => void;
  rates: { rates: Rates; date: string } | null;
  /** Toplamların gösterildiği para birimi. */
  displayCurrency: string;
  onDisplayCurrency: (c: string) => void;
}

/** Seyahat bütçesi ve harcama kalemleri (TL, USD, EUR; güncel kurla tek para biriminde toplam). */
export default function TripBudget({ trip, onUpdate, rates, displayCurrency, onDisplayCurrency }: Props) {
  const budget = tripBudget(trip);
  const expenses = tripExpenses(trip);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<string>(budget?.currency ?? trip.currency ?? "TRY");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const r = rates?.rates;

  const curOptions = (cur: string) => (CURRENCIES.includes(cur as never) ? CURRENCIES : [...CURRENCIES, cur]);

  // Eski tek "expense" alanı ilk değişiklikte kalemlere taşınır.
  const setExpenses = (list: Expense[]) => {
    const patch: Partial<Trip> = { expenses: list };
    if (trip.expense != null) {
      patch.expense = undefined;
      if (trip.kind === "dream" && trip.budget == null) {
        patch.budget = trip.expense;
        patch.budgetCurrency = trip.currency;
      }
    }
    onUpdate(patch);
  };
  const setBudget = (amount: number | undefined, cur: string) => {
    const patch: Partial<Trip> = { budget: amount, budgetCurrency: cur };
    if (trip.expense != null) {
      patch.expense = undefined;
      if (trip.kind !== "dream" && !trip.expenses) patch.expenses = expenses;
    }
    onUpdate(patch);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount.replace(",", "."));
    if (!n || n < 0) return;
    const cat = CATEGORIES.find((c) => c.id === category)!;
    setExpenses([
      ...expenses,
      { id: newId(), title: title.trim() || cat.label, amount: n, currency, category, date: new Date().toISOString().slice(0, 10) },
    ]);
    setTitle("");
    setAmount("");
  };

  const byCur = sumByCurrency(expenses);
  const spent = totalIn(byCur, displayCurrency, r);
  const budgetIn = budget ? convert(budget.amount, budget.currency, displayCurrency, r) : null;
  const pct = budgetIn && spent != null ? Math.round((spent / budgetIn) * 100) : null;
  const byCat = CATEGORIES.map((c) => ({
    ...c,
    total: totalIn(sumByCurrency(expenses.filter((x) => x.category === c.id)), displayCurrency, r),
  })).filter((c) => c.total);

  return (
    <div className="budget">
      <div className="budget-head">
        <span className="muted">Toplamları göster:</span>
        <div className="segmented small-seg">
          {CURRENCIES.map((c) => (
            <button key={c} type="button" className={displayCurrency === c ? "on" : ""} onClick={() => onDisplayCurrency(c)}>
              {CURRENCY_LABELS[c]}
            </button>
          ))}
        </div>
      </div>

      <div className="row2">
        <label>
          Bütçe
          <input
            type="number"
            min={0}
            inputMode="decimal"
            value={budget?.amount ?? ""}
            placeholder="0"
            onChange={(e) => setBudget(e.target.value === "" ? undefined : Number(e.target.value), budget?.currency ?? "TRY")}
          />
        </label>
        <label>
          Bütçe para birimi
          <select value={budget?.currency ?? "TRY"} onChange={(e) => setBudget(budget?.amount, e.target.value)}>
            {curOptions(budget?.currency ?? "TRY").map((c) => (
              <option key={c} value={c}>
                {CURRENCY_LABELS[c] ?? c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="budget-summary">
        <div className="budget-line">
          <span>Harcanan</span>
          <strong>
            {spent != null
              ? formatMoney(spent, displayCurrency)
              : [...byCur].map(([c, a]) => formatMoney(a, c)).join(" + ") || formatMoney(0, displayCurrency)}
          </strong>
        </div>
        {budgetIn != null && (
          <>
            <div className="bar budget-bar">
              <span className={pct != null && pct > 100 ? "over" : ""} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
            </div>
            <div className="budget-line muted">
              <span>Bütçe {formatMoney(budgetIn, displayCurrency)}</span>
              {spent != null && (
                <span className={spent > budgetIn ? "over-text" : ""}>
                  {spent > budgetIn
                    ? `${formatMoney(spent - budgetIn, displayCurrency)} aşıldı`
                    : `${formatMoney(budgetIn - spent, displayCurrency)} kaldı`}
                </span>
              )}
            </div>
          </>
        )}
        {byCur.size > 1 && (
          <small className="muted">Para birimine göre: {[...byCur].map(([c, a]) => formatMoney(a, c)).join(" · ")}</small>
        )}
        {rates ? (
          <small className="muted">
            Kur ({rates.date}): 1 € = {formatMoney(r!.TRY, "TRY")} · 1 $ = {formatMoney(r!.TRY / r!.USD, "TRY")}
          </small>
        ) : (
          byCur.size > 1 && <small className="muted">Kurlar alınamadı; toplamlar para birimine göre ayrı gösteriliyor.</small>
        )}
      </div>

      {byCat.length > 0 && (
        <ul className="budget-cats">
          {byCat.map((c) => (
            <li key={c.id}>
              <span>
                {c.icon} {c.label}
              </span>
              <span>{formatMoney(c.total!, displayCurrency)}</span>
            </li>
          ))}
        </ul>
      )}

      <form className="expense-form" onSubmit={add}>
        <span className="label">Harcama ekle</span>
        <div className="cat-chips">
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={`chip${category === c.id ? " on" : ""}`} onClick={() => setCategory(c.id)} title={c.label}>
              {c.icon} {c.label}
            </button>
          ))}
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Açıklama (ör. Müze bileti)" maxLength={80} />
        <div className="expense-amount">
          <input
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Tutar"
            required
          />
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Para birimi">
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {CURRENCY_LABELS[c]}
              </option>
            ))}
          </select>
          <button type="submit" className="small primary-small">
            Ekle
          </button>
        </div>
      </form>

      {expenses.length > 0 && (
        <ul className="expense-list">
          {[...expenses].reverse().map((x) => {
            const cat = CATEGORIES.find((c) => c.id === x.category) ?? CATEGORIES[5];
            const conv = x.currency !== displayCurrency ? convert(x.amount, x.currency, displayCurrency, r) : null;
            return (
              <li key={x.id}>
                <span className="expense-icon" title={cat.label}>
                  {cat.icon}
                </span>
                <span className="expense-title">
                  {x.title}
                  {x.date && <small className="muted"> · {x.date.slice(8, 10)}.{x.date.slice(5, 7)}</small>}
                </span>
                <span className="expense-amt">
                  {formatMoney(x.amount, x.currency)}
                  {conv != null && <small className="muted">≈ {formatMoney(conv, displayCurrency)}</small>}
                </span>
                <button
                  type="button"
                  className="small"
                  aria-label="Harcamayı sil"
                  onClick={() => setExpenses(expenses.filter((e) => e.id !== x.id))}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
