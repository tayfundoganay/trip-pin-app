"use client";

import { useEffect, useState } from "react";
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
import { listMembers } from "@/lib/sharing";
import { settleUp, splitBalances } from "@/lib/split";
import { newId } from "@/lib/storage";
import type { Expense, ExpenseCategory, Settlement, Traveler, Trip } from "@/lib/types";
import CurrencyConverter from "./CurrencyConverter";

interface Props {
  trip: Trip;
  onUpdate: (patch: Partial<Trip>) => void;
  rates: { rates: Rates; date: string } | null;
  /** Toplamların gösterildiği para birimi. */
  displayCurrency: string;
  onDisplayCurrency: (c: string) => void;
  /** Giriş yapan kullanıcı (bölüşmede "ben"). */
  me?: Traveler | null;
  /** Seyahatin sahibi: ortak seyahatte ortakları önermek için. */
  owner?: Traveler | null;
}

/** Seyahat bütçesi ve harcama kalemleri (TL, USD, EUR; güncel kurla tek para biriminde toplam). */
export default function TripBudget({ trip, onUpdate, rates, displayCurrency, onDisplayCurrency, me, owner }: Props) {
  const budget = tripBudget(trip);
  const expenses = tripExpenses(trip);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<string>(budget?.currency ?? trip.currency ?? "TRY");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const r = rates?.rates;
  const travelers = trip.travelers ?? [];
  const splitOn = travelers.length >= 2;
  const [paidBy, setPaidBy] = useState<string>("");
  const [splitWith, setSplitWith] = useState<string[]>([]);
  const payer = travelers.some((t) => t.id === paidBy) ? paidBy : (travelers.find((t) => t.id === me?.id) ?? travelers[0])?.id;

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
      {
        id: newId(),
        title: title.trim() || cat.label,
        amount: n,
        currency,
        category,
        date: new Date().toISOString().slice(0, 10),
        ...(splitOn && payer ? { paidBy: payer } : {}),
        ...(splitOn && splitWith.length && splitWith.length < travelers.length ? { splitWith } : {}),
      },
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

      <CurrencyConverter rates={rates} initial={displayCurrency === "TRY" ? "EUR" : displayCurrency} />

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

      <SplitSection
        trip={trip}
        expenses={expenses}
        rates={r}
        displayCurrency={displayCurrency}
        me={me ?? null}
        owner={owner ?? null}
        onTravelers={(list) => onUpdate({ travelers: list })}
        onSettlements={(list) => onUpdate({ settlements: list })}
      />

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
        {splitOn && (
          <div className="split-pick">
            <label className="inline-label">
              Ödeyen
              <select value={payer} onChange={(e) => setPaidBy(e.target.value)}>
                {travelers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="cat-chips" aria-label="Kimler arasında bölüşülecek">
              <small className="muted">Bölüş:</small>
              {travelers.map((t) => {
                const on = !splitWith.length || splitWith.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`chip${on ? " on" : ""}`}
                    onClick={() => {
                      const cur = splitWith.length ? splitWith : travelers.map((x) => x.id);
                      const next = on ? cur.filter((id) => id !== t.id) : [...cur, t.id];
                      setSplitWith(next.length === travelers.length ? [] : next.length ? next : cur);
                    }}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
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
                  {splitOn && (
                    <small className="expense-payer">
                      <select
                        value={x.paidBy ?? ""}
                        onChange={(e) =>
                          setExpenses(expenses.map((y) => (y.id === x.id ? { ...y, paidBy: e.target.value || undefined } : y)))
                        }
                        aria-label="Ödeyen"
                      >
                        <option value="">Ödeyen?</option>
                        {travelers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ödedi
                          </option>
                        ))}
                      </select>
                      {x.splitWith?.length ? (
                        <span className="muted"> · {x.splitWith.map((id) => travelers.find((t) => t.id === id)?.name ?? "?").join(", ")}</span>
                      ) : null}
                    </small>
                  )}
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

interface SplitProps {
  trip: Trip;
  expenses: Expense[];
  rates: Rates | undefined;
  displayCurrency: string;
  me: Traveler | null;
  owner: Traveler | null;
  onTravelers: (list: Traveler[]) => void;
  onSettlements: (list: Settlement[]) => void;
}

/** Masrafı kişilere bölüştürme: kim ödedi, kime ne düşüyor, kim kime ne kadar göndermeli. */
function SplitSection({ trip, expenses, rates, displayCurrency, me, owner, onTravelers, onSettlements }: SplitProps) {
  const travelers = trip.travelers ?? [];
  const [open, setOpen] = useState(travelers.length >= 2);
  const [name, setName] = useState("");
  const [members, setMembers] = useState<Traveler[]>([]);

  // Ortak seyahatin hesabı olan kişileri öner (sahibi ve ortakları).
  const ownerId = owner?.id;
  useEffect(() => {
    if (!open || !ownerId) return;
    let cancelled = false;
    listMembers(trip.id, ownerId)
      .then((ms) => !cancelled && setMembers(ms.map((m) => ({ id: m.member_id, name: m.member_name || "Ortak" }))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, ownerId, trip.id]);

  const suggestions = [me, owner, ...members]
    .filter((p): p is Traveler => !!p)
    .filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i && !travelers.some((t) => t.id === p.id));

  const addName = (n: string) => {
    const v = n.trim().slice(0, 30);
    if (!v) return;
    const base = travelers.length ? travelers : me ? [me] : [];
    onTravelers([...base, { id: newId(), name: v }]);
    setName("");
  };
  const remove = (t: Traveler) => {
    const used = expenses.some((e) => e.paidBy === t.id || e.splitWith?.includes(t.id));
    if (used && !window.confirm(`${t.name} bazı harcamalarda geçiyor. Yine de çıkarılsın mı? O harcamaların ödeyeni boş kalır.`)) return;
    onTravelers(travelers.filter((x) => x.id !== t.id));
  };

  const settlements = trip.settlements ?? [];
  const { list, unassigned, unconverted } = splitBalances(travelers, expenses, displayCurrency, rates, settlements);
  const transfers = settleUp(list);
  const nameOf = (id: string) => travelers.find((t) => t.id === id)?.name ?? "?";

  if (!open)
    return (
      <button type="button" className="link small-link" onClick={() => setOpen(true)}>
        👥 Masrafı arkadaşlarınla bölüş
      </button>
    );

  return (
    <section className="split share-box">
      <div className="extras-head">
        <strong>👥 Masrafı bölüş</strong>
        {travelers.length < 2 && (
          <button type="button" className="link small-link" onClick={() => setOpen(false)}>
            Kapat
          </button>
        )}
      </div>
      <div className="cat-chips">
        {travelers.map((t) => (
          <span key={t.id} className="chip on person-chip">
            {t.name}
            <button type="button" aria-label={`${t.name} kişisini çıkar`} onClick={() => remove(t)}>
              ×
            </button>
          </span>
        ))}
        {suggestions.map((p) => (
          <button
            key={p.id}
            type="button"
            className="chip"
            onClick={() => onTravelers([...(travelers.length || p.id === me?.id || !me ? travelers : [me]), p])}
          >
            + {p.id === me?.id ? `${p.name} (ben)` : p.name}
          </button>
        ))}
      </div>
      <form
        className="checklist-add"
        onSubmit={(e) => {
          e.preventDefault();
          addName(name);
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kişi ekle (ör. Ayşe)" maxLength={30} />
        <button type="submit" className="small" disabled={!name.trim()}>
          Ekle
        </button>
      </form>
      {travelers.length < 2 ? (
        <small className="muted">En az iki kişi ekle. Sonra her harcamada kimin ödediğini seç; uygulama kim kime ne kadar borçlu hesaplar.</small>
      ) : (
        <>
          <ul className="split-list">
            {list.map((b) => (
              <li key={b.id}>
                <span>{b.name}</span>
                <small className="muted">
                  ödedi {formatMoney(Math.round(b.paid), displayCurrency)} · payı {formatMoney(Math.round(b.share), displayCurrency)}
                </small>
                <strong className={b.net < -0.5 ? "over-text" : b.net > 0.5 ? "plus-text" : "muted"}>
                  {Math.abs(b.net) < 0.5 ? "denk" : `${b.net > 0 ? "+" : "−"}${formatMoney(Math.round(Math.abs(b.net)), displayCurrency)}`}
                </strong>
              </li>
            ))}
          </ul>
          {transfers.length > 0 ? (
            <div className="transfers">
              <span className="label">Hesaplaşma</span>
              {transfers.map((t, i) => (
                <div key={i} className="transfer">
                  <strong>{nameOf(t.from)}</strong> → <strong>{nameOf(t.to)}</strong>
                  <span className="amt">{formatMoney(Math.round(t.amount), displayCurrency)}</span>
                  <button
                    type="button"
                    className="small"
                    onClick={() =>
                      onSettlements([
                        ...settlements,
                        {
                          id: newId(),
                          from: t.from,
                          to: t.to,
                          amount: Math.round(t.amount * 100) / 100,
                          currency: displayCurrency,
                          at: new Date().toISOString(),
                        },
                      ])
                    }
                  >
                    ✓ Ödendi
                  </button>
                </div>
              ))}
            </div>
          ) : (
            list.some((b) => b.paid > 0) && <small className="muted">Herkes payına düşeni ödemiş. 🎉</small>
          )}
          {settlements.length > 0 && (
            <div className="transfers">
              <span className="label">Yapılan ödemeler</span>
              {settlements.map((s) => (
                <div key={s.id} className="transfer paid">
                  <span>
                    ✓ <strong>{nameOf(s.from)}</strong> → <strong>{nameOf(s.to)}</strong>
                  </span>
                  <span className="amt">{formatMoney(Math.round(s.amount), s.currency)}</span>
                  <button type="button" className="link small-link" onClick={() => onSettlements(settlements.filter((x) => x.id !== s.id))}>
                    Geri al
                  </button>
                </div>
              ))}
            </div>
          )}
          {unassigned > 0 && <small className="muted">Ödeyeni seçilmemiş {unassigned} harcama hesaba katılmadı (aşağıdaki listeden seçebilirsin).</small>}
          {unconverted > 0 && <small className="muted">{unconverted} harcama kur alınamadığı için hesaba katılmadı.</small>}
        </>
      )}
    </section>
  );
}
