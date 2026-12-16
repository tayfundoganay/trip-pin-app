import { describe, expect, it } from "vitest";
import { settleUp, splitBalances } from "../split";
import type { Expense, Settlement, Traveler } from "../types";

const people: Traveler[] = [
  { id: "a", name: "Ayşe" },
  { id: "b", name: "Bora" },
  { id: "c", name: "Cem" },
];
const rates = { TRY: 40, USD: 1, EUR: 0.9 };

const exp = (over: Partial<Expense>): Expense => ({ id: "e", title: "x", amount: 0, currency: "TRY", category: "other" as Expense["category"], ...over });

describe("splitBalances", () => {
  it("harcamayı herkese eşit böler", () => {
    const { list, unassigned, unconverted } = splitBalances(people, [exp({ amount: 300, paidBy: "a" })], "TRY", rates);
    expect(unassigned).toBe(0);
    expect(unconverted).toBe(0);
    expect(list.map((b) => [b.id, b.paid, b.share, b.net])).toEqual([
      ["a", 300, 100, 200],
      ["b", 0, 100, -100],
      ["c", 0, 100, -100],
    ]);
  });

  it("splitWith verilirse yalnızca o kişiler arasında böler", () => {
    const { list } = splitBalances(people, [exp({ amount: 100, paidBy: "a", splitWith: ["a", "b"] })], "TRY", rates);
    expect(list.find((b) => b.id === "c")!.share).toBe(0);
    expect(list.find((b) => b.id === "b")!.net).toBe(-50);
  });

  it("ödeyeni belli olmayanı ve kuru bilinmeyeni ayrıca sayar", () => {
    const { list, unassigned, unconverted } = splitBalances(
      people,
      [exp({ amount: 10 }), exp({ amount: 10, paidBy: "zz" }), exp({ amount: 10, currency: "GBP", paidBy: "a" })],
      "TRY",
      rates,
    );
    expect(unassigned).toBe(2);
    expect(unconverted).toBe(1);
    expect(list.every((b) => b.paid === 0 && b.share === 0)).toBe(true);
  });

  it("para birimini çevirir", () => {
    const { list } = splitBalances(people, [exp({ amount: 30, currency: "USD", paidBy: "a" })], "TRY", rates);
    expect(list[0].paid).toBe(1200);
  });

  it("ödendi denen ödemeler borcu kapatır", () => {
    const s: Settlement[] = [{ id: "s", from: "b", to: "a", amount: 100, currency: "TRY", at: "" }];
    const { list } = splitBalances(people, [exp({ amount: 300, paidBy: "a" })], "TRY", rates, s);
    expect(list.map((b) => b.net)).toEqual([100, 0, -100]);
  });
});

describe("settleUp", () => {
  it("en az transferle hesaplaşır", () => {
    const { list } = splitBalances(people, [exp({ amount: 300, paidBy: "a" })], "TRY", rates);
    expect(settleUp(list)).toEqual([
      { from: "b", to: "a", amount: 100 },
      { from: "c", to: "a", amount: 100 },
    ]);
  });

  it("kuruş altı farkları yok sayar", () => {
    expect(
      settleUp([
        { id: "a", name: "A", paid: 0, share: 0, net: 0.004 },
        { id: "b", name: "B", paid: 0, share: 0, net: -0.004 },
      ]),
    ).toEqual([]);
  });

  it("borçlar toplamı alacaklar toplamına eşit olur", () => {
    const balances = [
      { id: "a", name: "A", paid: 0, share: 0, net: 70 },
      { id: "b", name: "B", paid: 0, share: 0, net: 30 },
      { id: "c", name: "C", paid: 0, share: 0, net: -60 },
      { id: "d", name: "D", paid: 0, share: 0, net: -40 },
    ];
    const t = settleUp(balances);
    expect(t.reduce((s, x) => s + x.amount, 0)).toBeCloseTo(100);
    expect(t.length).toBeLessThanOrEqual(3);
  });
});
