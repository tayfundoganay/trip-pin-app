// Üç yönlü birleştirme: aynı seyahati iki kişi aynı anda düzenlediğinde birinin değişikliği diğerininkini ezmesin.
//
// base   = iki tarafın da başladığı son ortak (sunucuyla eşitlenmiş) sürüm
// local  = bu cihazdaki sürüm
// remote = sunucudaki güncel sürüm
//
// Kural: yalnızca bir tarafın değiştirdiği alan o taraftan alınır. İki taraf aynı alanı farklı değiştirdiyse bu cihaz kazanır.
// Nesneler alan alan, id'li listeler (bavul listesi, harcamalar, anketler…) öğe öğe birleştirilir:
// biri madde eklerken diğeri başka bir maddeyi işaretleyebilir.

type Obj = Record<string, unknown>;

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

const isIdList = (v: unknown): v is { id: string }[] =>
  Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === "string");

export function merge3<T>(base: T | undefined, local: T, remote: T): T {
  if (same(local, base)) return remote;
  if (same(remote, base) || same(local, remote)) return local;
  if (isObj(local) && isObj(remote) && (base === undefined || isObj(base))) {
    return mergeObj((base ?? {}) as Obj, local, remote) as T;
  }
  if (isIdList(local) && isIdList(remote) && (base === undefined || isIdList(base))) {
    return mergeList((base ?? []) as { id: string }[], local, remote) as T;
  }
  return local;
}

function mergeObj(base: Obj, local: Obj, remote: Obj): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const v = merge3(base[k], local[k], remote[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function mergeList(base: { id: string }[], local: { id: string }[], remote: { id: string }[]) {
  const b = new Map(base.map((x) => [x.id, x]));
  const r = new Map(remote.map((x) => [x.id, x]));
  const l = new Set(local.map((x) => x.id));
  const out: { id: string }[] = [];
  for (const item of local) {
    const rv = r.get(item.id);
    const bv = b.get(item.id);
    if (rv) out.push(merge3(bv, item, rv));
    // Karşı taraf sildi: bu cihazda değişmediyse silinsin, değiştiyse kalsın.
    else if (!bv || !same(item, bv)) out.push(item);
  }
  for (const item of remote) {
    if (l.has(item.id)) continue;
    const bv = b.get(item.id);
    // Karşı taraf ekledi ya da bu cihazın sildiği öğeyi değiştirdi.
    if (!bv || !same(item, bv)) out.push(item);
  }
  return out;
}
