"use client";

import { useState } from "react";
import { convert, CURRENCIES, CURRENCY_LABELS, formatMoney, type Rates } from "@/lib/money";

interface Props {
  rates: { rates: Rates; date: string } | null;
  initial?: string;
}

/** Güncel kurla TL, USD ve EUR arasında anlık çeviri. */
export default function CurrencyConverter({ rates, initial = "EUR" }: Props) {
  const [amount, setAmount] = useState("100");
  const [from, setFrom] = useState(initial);
  const n = Number(amount.replace(",", ".")) || 0;
  const r = rates?.rates;

  return (
    <section className="converter">
      <div className="extras-head">
        <strong>💱 Kur çevirici</strong>
        {rates && <small className="muted">{new Date(`${rates.date}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })} kuru</small>}
      </div>
      <div className="converter-row">
        <input type="number" min={0} step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Tutar" />
        <div className="segmented small-seg">
          {CURRENCIES.map((c) => (
            <button key={c} type="button" className={from === c ? "on" : ""} onClick={() => setFrom(c)}>
              {CURRENCY_LABELS[c]}
            </button>
          ))}
        </div>
      </div>
      {r ? (
        <div className="converter-out">
          {CURRENCIES.filter((c) => c !== from).map((c) => {
            const v = convert(n, from, c, r);
            return (
              <button key={c} type="button" className="converter-val" title="Bu para birimine geç" onClick={() => { if (v != null) setAmount(String(Math.round(v * 100) / 100)); setFrom(c); }}>
                <strong>{v == null ? "–" : formatMoney(Math.round(v * 100) / 100, c)}</strong>
                <small className="muted">1 {from} = {formatMoney(convert(1, from, c, r) ?? 0, c)}</small>
              </button>
            );
          })}
        </div>
      ) : (
        <small className="muted">Kurlar alınamadı. İnternet bağlantını kontrol et.</small>
      )}
    </section>
  );
}
