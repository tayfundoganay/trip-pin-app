import { convert, type Rates } from "./money";
import type { Expense, Settlement, Traveler } from "./types";

export interface Balance {
  id: string;
  name: string;
  paid: number;
  share: number;
  /** + alacaklı, − borçlu */
  net: number;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/**
 * Kim ne ödedi, kime ne düşüyor (hepsi `to` para biriminde).
 * Ödeyeni belli olmayan harcamalar hesaba katılmaz ve ayrıca sayılır.
 */
export function splitBalances(
  travelers: Traveler[],
  expenses: Expense[],
  to: string,
  rates: Rates | undefined,
  settlements: Settlement[] = [],
) {
  const ids = new Set(travelers.map((t) => t.id));
  const m = new Map(travelers.map((t) => [t.id, { id: t.id, name: t.name, paid: 0, share: 0, net: 0 }]));
  let unassigned = 0;
  let unconverted = 0;
  for (const e of expenses) {
    if (!e.paidBy || !ids.has(e.paidBy)) {
      unassigned++;
      continue;
    }
    const v = convert(e.amount, e.currency, to, rates);
    if (v == null) {
      unconverted++;
      continue;
    }
    const among = (e.splitWith?.length ? e.splitWith : [...ids]).filter((id) => ids.has(id));
    if (!among.length) continue;
    m.get(e.paidBy)!.paid += v;
    for (const id of among) m.get(id)!.share += v / among.length;
  }
  // "Ödendi" denen ödemeler: gönderenin borcu azalır, alanın alacağı azalır.
  const settled = new Map<string, number>();
  for (const s of settlements) {
    if (!ids.has(s.from) || !ids.has(s.to)) continue;
    const v = convert(s.amount, s.currency, to, rates);
    if (v == null) continue;
    settled.set(s.from, (settled.get(s.from) ?? 0) + v);
    settled.set(s.to, (settled.get(s.to) ?? 0) - v);
  }
  const list: Balance[] = [...m.values()].map((b) => ({ ...b, net: b.paid - b.share + (settled.get(b.id) ?? 0) }));
  return { list, unassigned, unconverted };
}

/** En az sayıda transferle hesaplaşma (borçlu en çok borçlu → en çok alacaklı). */
export function settleUp(balances: Balance[]): Transfer[] {
  const debt = balances.filter((b) => b.net < -0.005).map((b) => ({ id: b.id, v: -b.net }));
  const cred = balances.filter((b) => b.net > 0.005).map((b) => ({ id: b.id, v: b.net }));
  debt.sort((a, b) => b.v - a.v);
  cred.sort((a, b) => b.v - a.v);
  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debt.length && j < cred.length) {
    const x = Math.min(debt[i].v, cred[j].v);
    if (x >= 0.01) out.push({ from: debt[i].id, to: cred[j].id, amount: x });
    debt[i].v -= x;
    cred[j].v -= x;
    if (debt[i].v < 0.01) i++;
    if (cred[j].v < 0.01) j++;
  }
  return out;
}
