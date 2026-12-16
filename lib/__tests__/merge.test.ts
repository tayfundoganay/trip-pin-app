import { describe, expect, it } from "vitest";
import { merge3, same } from "../merge";

describe("same", () => {
  it("içerik eşitliğine bakar", () => {
    expect(same({ a: 1 }, { a: 1 })).toBe(true);
    expect(same({ a: 1 }, { a: 2 })).toBe(false);
    expect(same(undefined, null)).toBe(false);
  });
});

describe("merge3", () => {
  it("yalnızca bir tarafın değiştirdiği alanları birleştirir", () => {
    const base = { title: "Roma", notes: "" };
    expect(merge3(base, { title: "Roma 2026", notes: "" }, { title: "Roma", notes: "pizza" })).toEqual({ title: "Roma 2026", notes: "pizza" });
  });

  it("çakışmada bu cihaz kazanır", () => {
    expect(merge3({ t: "a" }, { t: "yerel" }, { t: "uzak" })).toEqual({ t: "yerel" });
  });

  it("değişmeyen taraf karşı tarafı alır", () => {
    expect(merge3(1, 1, 2)).toBe(2);
    expect(merge3(1, 3, 1)).toBe(3);
  });

  it("id'li listeleri öğe öğe birleştirir", () => {
    const base = [{ id: "1", done: false }];
    const local = [{ id: "1", done: true }];
    const remote = [{ id: "1", done: false }, { id: "2", done: false }];
    expect(merge3(base, local, remote)).toEqual([
      { id: "1", done: true },
      { id: "2", done: false },
    ]);
  });

  it("karşı tarafın sildiği değişmemiş öğe silinir, değişmiş öğe kalır", () => {
    const base = [{ id: "1", t: "a" }, { id: "2", t: "b" }];
    const local = [{ id: "1", t: "a" }, { id: "2", t: "b2" }];
    expect(merge3(base, local, [{ id: "3", t: "c" }])).toEqual([
      { id: "2", t: "b2" },
      { id: "3", t: "c" },
    ]);
  });

  it("bu cihazın sildiği öğe karşıda değişmediyse geri gelmez", () => {
    const base = [{ id: "1" }, { id: "2" }];
    expect(merge3(base, [{ id: "1" }, { id: "3" }], base)).toEqual([{ id: "1" }, { id: "3" }]);
    expect(merge3(base, [{ id: "1" }], [{ id: "1" }, { id: "2" }, { id: "4" }])).toEqual([{ id: "1" }, { id: "4" }]);
  });

  it("iç içe nesnelerde silinen alanı kaldırır", () => {
    expect(merge3({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 2, c: 3 })).toEqual({ a: 1, c: 3 });
  });
});
