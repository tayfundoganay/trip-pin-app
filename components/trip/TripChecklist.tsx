"use client";

import { useEffect, useRef, useState } from "react";
import { DOC_ACCEPT, guessKind, uploadDoc } from "@/lib/docs";
import { CURRENCIES, CURRENCY_LABELS, formatMoney, tripBudget } from "@/lib/money";
import type { TripPerson } from "@/lib/sharing";
import { newId } from "@/lib/storage";
import { dueLabel, guessCategory, recentDone } from "@/lib/tasks";
import { todayStr } from "@/lib/tripStatus";
import type { ChecklistItem, Expense, ExpenseCategory, Traveler, Trip, TripDoc, TripDocKind } from "@/lib/types";

interface Props {
  trip: Trip;
  onUpdate: (patch: Partial<Trip>) => void;
  /** Görev atanabilecek kişiler (sahibi, ortaklar, bütçedeki kişiler). */
  people?: TripPerson[];
  /** Giriş yapan kullanıcı. */
  me?: { id: string; name: string } | null;
  /** Belgelerin yükleneceği klasörün sahibi (seyahatin sahibi). Yoksa belge eklenemez. */
  docOwnerId?: string | null;
}

const DOC_KIND_OF: Partial<Record<ExpenseCategory, TripDocKind>> = { stay: "stay", transport: "flight", activity: "ticket" };

interface Done {
  detail: string;
  amount: number | null;
  perPerson: boolean;
  currency: string;
  /** Tutarın bölüşüleceği kişiler; boşsa herkes. */
  splitWith: string[];
  doc: TripDoc | null;
}

const SUGGESTED: Record<ChecklistItem["list"], string[]> = {
  pack: [
    "Pasaport / kimlik",
    "Vize ve biletler",
    "Telefon şarj aleti",
    "Priz dönüştürücü",
    "Powerbank",
    "İlaçlar",
    "Diş fırçası ve macun",
    "Rahat ayakkabı",
    "Yağmurluk / şemsiye",
    "Güneş kremi",
  ],
  todo: [
    "Uçak / otobüs biletini al",
    "Konaklamayı ayarla",
    "Seyahat sağlık sigortası",
    "Bankaya yurt dışı kart kullanımını bildir",
    "Döviz / kart hazırla",
    "Yurt dışı internet paketi",
    "Müze ve tur biletleri",
    "Çevrimdışı harita indir",
  ],
};

const TITLES = { pack: "🧳 Bavul listesi", todo: "✅ Yapılacaklar" };

/** Seyahat için bavul ve yapılacaklar listesi; yapılacaklar ekipte kişilere dağıtılabilir. */
export default function TripChecklist({ trip, onUpdate, people = [], me = null, docOwnerId = null }: Props) {
  const items = trip.checklist ?? [];
  const [drafts, setDrafts] = useState({ pack: "", todo: "" });
  const [onlyMine, setOnlyMine] = useState(false);
  const [completing, setCompleting] = useState<string | null>(null);
  const save = (list: ChecklistItem[]) => onUpdate({ checklist: list });
  const patchItem = (id: string, p: Partial<ChecklistItem>) => save(items.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const team = people.length >= 2;
  const nameOf = (id?: string) => people.find((p) => p.id === id)?.name;
  const today = todayStr();

  const add = (list: ChecklistItem["list"], text: string) => {
    const t = text.trim();
    if (!t) return;
    save([...items, { id: newId(), text: t.slice(0, 120), done: false, list }]);
  };
  const addSuggested = (list: ChecklistItem["list"]) => {
    const have = new Set(items.filter((i) => i.list === list).map((i) => i.text.toLocaleLowerCase("tr")));
    const extra = SUGGESTED[list]
      .filter((t) => !have.has(t.toLocaleLowerCase("tr")))
      .map((text) => ({ id: newId(), text, done: false, list }));
    save([...items, ...extra]);
  };

  const toggle = (i: ChecklistItem) => {
    if (i.done) {
      patchItem(i.id, { done: false, doneBy: undefined, doneByName: undefined, doneAt: undefined });
      if (completing === i.id) setCompleting(null);
      return;
    }
    const who = me ?? (i.assignee ? { id: i.assignee, name: i.assigneeName ?? nameOf(i.assignee) ?? "" } : null);
    patchItem(i.id, {
      done: true,
      doneAt: new Date().toISOString(),
      ...(who ? { doneBy: who.id, doneByName: who.name } : {}),
    });
    // Yapılacaklar'da tamamlanınca ayrıntı ve tutar sorulur (isteğe bağlı).
    if (i.list === "todo") setCompleting(i.id);
  };

  /** Görevin ayrıntısını kaydeder; tutar girildiyse bütçeye harcama olarak ekler ve ekipte bölüştürür. */
  // Bölüşmede kullanılacak kişiler: bütçedeki kişiler, yoksa ekip.
  const splitPeople: Traveler[] =
    (trip.travelers ?? []).length >= 2 ? trip.travelers! : team ? people.map((p) => ({ id: p.id, name: p.name })) : [];

  const finish = (i: ChecklistItem, { detail, amount, perPerson, currency, splitWith, doc }: Done) => {
    const patch: Partial<Trip> = {};
    let expenseId: string | undefined;
    if (doc) patch.documents = [...(trip.documents ?? []), { ...doc, ...(detail ? { note: detail.slice(0, 200) } : {}) }];
    if (amount && amount > 0) {
      const payer = i.doneBy ?? i.assignee ?? me?.id;
      let travelers: Traveler[] = splitPeople;
      if (payer && travelers.length && !travelers.some((t) => t.id === payer)) {
        travelers = [...travelers, { id: payer, name: i.doneByName ?? nameOf(payer) ?? "Adsız" }];
      }
      const among = splitWith.filter((id) => travelers.some((t) => t.id === id));
      const partial = among.length > 0 && among.length < travelers.length;
      const count = Math.max(1, partial ? among.length : travelers.length);
      const exp: Expense = {
        id: newId(),
        title: `${i.text}${detail ? ` · ${detail}` : ""}`.slice(0, 120),
        amount: perPerson ? Math.round(amount * count * 100) / 100 : amount,
        currency,
        category: guessCategory(i.text),
        date: today,
        ...(travelers.length >= 2 && payer ? { paidBy: payer } : {}),
        ...(travelers.length >= 2 && partial ? { splitWith: among } : {}),
      };
      expenseId = exp.id;
      patch.expenses = [...(trip.expenses ?? []), exp];
      if (travelers !== (trip.travelers ?? [])) patch.travelers = travelers;
    }
    patch.checklist = items.map((x) =>
      x.id === i.id ? { ...x, ...(detail ? { detail: detail.slice(0, 200) } : {}), ...(expenseId ? { expenseId } : {}) } : x,
    );
    onUpdate(patch);
    setCompleting(null);
  };

  const recent = team ? recentDone(trip) : [];
  const defaultCur = tripBudget(trip)?.currency ?? trip.currency ?? "TRY";

  return (
    <div className="checklists">
      {recent.length > 0 && (
        <section className="task-news">
          <strong>🔔 Son gelişmeler</strong>
          <ul>
            {recent.map((i) => {
              const exp = i.expenseId ? trip.expenses?.find((e) => e.id === i.expenseId) : undefined;
              return (
                <li key={i.id}>
                  <b>{i.doneBy === me?.id ? "Sen" : (i.doneByName ?? "Biri")}</b> &quot;{i.text}&quot; görevini tamamladı
                  {i.detail ? `: ${i.detail}` : ""}
                  {exp ? ` · ${formatMoney(exp.amount, exp.currency)}` : ""}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {(["pack", "todo"] as const).map((list) => {
        const all = items.filter((i) => i.list === list);
        const mineOnly = list === "todo" && onlyMine && me;
        const mine = mineOnly ? all.filter((i) => i.assignee === me!.id) : all;
        const done = all.filter((i) => i.done).length;
        const myOpen = me ? all.filter((i) => !i.done && i.assignee === me.id).length : 0;
        return (
          <section key={list} className="checklist">
            <div className="extras-head">
              <strong>{TITLES[list]}</strong>
              {all.length > 0 && (
                <span className="muted">
                  {done} / {all.length}
                </span>
              )}
            </div>
            {all.length > 0 && (
              <div className="bar">
                <span style={{ width: `${Math.round((done / all.length) * 100)}%` }} />
              </div>
            )}
            {list === "todo" && team && me && (
              <div className="segmented small-seg">
                <button type="button" className={!onlyMine ? "on" : ""} onClick={() => setOnlyMine(false)}>
                  Tümü
                </button>
                <button type="button" className={onlyMine ? "on" : ""} onClick={() => setOnlyMine(true)}>
                  Bana düşenler{myOpen ? ` (${myOpen})` : ""}
                </button>
              </div>
            )}
            <ul>
              {mine.map((i) => {
                const due = dueLabel(i, today);
                const exp = i.expenseId ? trip.expenses?.find((e) => e.id === i.expenseId) : undefined;
                return (
                  <li key={i.id} className={`${i.done ? "done" : ""}${list === "todo" ? " task" : ""}`}>
                    <div className="task-main">
                      <label>
                        <input type="checkbox" checked={i.done} onChange={() => toggle(i)} />
                        <span>{i.text}</span>
                      </label>
                      <button type="button" className="small" aria-label="Sil" onClick={() => save(items.filter((x) => x.id !== i.id))}>
                        ✕
                      </button>
                    </div>
                    {list === "todo" && (
                      <div className="task-meta">
                        {people.length > 0 && !i.done && (
                          <select
                            value={i.assignee ?? ""}
                            aria-label="Kime atandı"
                            onChange={(e) =>
                              patchItem(i.id, { assignee: e.target.value || undefined, assigneeName: nameOf(e.target.value) })
                            }
                          >
                            <option value="">👤 Atanmadı</option>
                            {people.map((p) => (
                              <option key={p.id} value={p.id}>
                                👤 {p.id === me?.id ? `${p.name} (sen)` : p.name}
                              </option>
                            ))}
                          </select>
                        )}
                        {!i.done && (
                          <input
                            type="date"
                            value={i.due ?? ""}
                            aria-label="Son tarih"
                            title="Son tarih"
                            onChange={(e) => patchItem(i.id, { due: e.target.value || undefined })}
                          />
                        )}
                        {due && <span className={`due${due.late ? " late" : ""}`}>⏰ {due.text}</span>}
                        {i.done && (
                          <small className="muted">
                            ✓ {i.doneByName ?? i.assigneeName ?? ""}
                            {i.detail ? ` · ${i.detail}` : ""}
                            {exp ? ` · ${formatMoney(exp.amount, exp.currency)}` : ""}
                          </small>
                        )}
                        {i.done && !i.detail && !i.expenseId && completing !== i.id && (
                          <button type="button" className="link" onClick={() => setCompleting(i.id)}>
                            + Ayrıntı ve tutar ekle
                          </button>
                        )}
                      </div>
                    )}
                    {completing === i.id && (
                      <CompleteForm
                        item={i}
                        people={splitPeople}
                        currency={defaultCur}
                        upload={docOwnerId ? (file, kind) => uploadDoc(docOwnerId, trip.id, file, kind) : null}
                        onSave={(d) => finish(i, d)}
                        onSkip={() => setCompleting(null)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
            <form
              className="checklist-add"
              onSubmit={(e) => {
                e.preventDefault();
                add(list, drafts[list]);
                setDrafts((d) => ({ ...d, [list]: "" }));
              }}
            >
              <input
                value={drafts[list]}
                onChange={(e) => setDrafts((d) => ({ ...d, [list]: e.target.value }))}
                placeholder={list === "pack" ? "Bavula ekle…" : "Yapılacak ekle…"}
              />
              <button type="submit" className="small">
                Ekle
              </button>
            </form>
            <div className="checklist-actions">
              <button type="button" className="link" onClick={() => addSuggested(list)}>
                Önerilenleri ekle
              </button>
              {done > 0 && (
                <button type="button" className="link" onClick={() => save(items.filter((x) => !(x.list === list && x.done)))}>
                  Tamamlananları temizle
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Görev tamamlanınca: ayrıntı (otel adı, uçuş kodu…), tutar (toplam ya da kişi başı, seçilen kişilere) ve belge. */
function CompleteForm({
  item,
  people,
  currency: cur0,
  upload,
  onSave,
  onSkip,
}: {
  item: ChecklistItem;
  /** Tutarın bölüşülebileceği kişiler (2'den azsa bölüşme yok). */
  people: Traveler[];
  currency: string;
  upload: ((file: File, kind: TripDocKind) => Promise<TripDoc>) | null;
  onSave: (d: Done) => void;
  onSkip: () => void;
}) {
  const [detail, setDetail] = useState(item.detail ?? "");
  const [amount, setAmount] = useState("");
  const [perPerson, setPerPerson] = useState(false);
  const [currency, setCurrency] = useState(cur0);
  const [splitWith, setSplitWith] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Yükleme sürerken seyahat değişirse en güncel kaydetme işlevi kullanılsın.
  const saveRef = useRef(onSave);
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);

  const n = Number(amount.replace(",", "."));
  const valid = amount.trim() === "" || (n > 0 && Number.isFinite(n));
  const cat = guessCategory(item.text);
  const hint = cat === "stay" ? "ör. Otel adı, giriş–çıkış" : cat === "transport" ? "ör. TK1857, 08:40 kalkış, koltuk 12A" : "ör. rezervasyon no, adres";
  const split = people.length >= 2;
  const among = splitWith.length ? splitWith : people.map((p) => p.id);
  const count = split ? among.length : 1;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const doc = file && upload ? await upload(file, DOC_KIND_OF[cat] ?? guessKind(file.name)) : null;
      saveRef.current({ detail: detail.trim(), amount: amount.trim() ? n : null, perPerson, currency, splitWith, doc });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kaydedilemedi, tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="task-complete"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <small className="muted">Ayrıntıyı ve tutarı yaz; tutar bütçeye harcama olarak eklenir{split ? " ve seçilen kişilere bölüşülür" : ""}.</small>
      <input value={detail} maxLength={200} placeholder={hint} onChange={(e) => setDetail(e.target.value)} aria-label="Ayrıntı" />
      <div className="task-amount">
        <input inputMode="decimal" value={amount} placeholder="Tutar" onChange={(e) => setAmount(e.target.value)} aria-label="Tutar" />
        <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Para birimi">
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {CURRENCY_LABELS[c]}
            </option>
          ))}
        </select>
        {split && (
          <select value={perPerson ? "p" : "t"} onChange={(e) => setPerPerson(e.target.value === "p")} aria-label="Tutar türü">
            <option value="t">Toplam</option>
            <option value="p">Kişi başı</option>
          </select>
        )}
      </div>
      {split && (
        <div className="cat-chips" role="group" aria-label="Kimler için">
          <small className="muted">Kimler için:</small>
          {people.map((p) => {
            const on = among.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                className={`chip${on ? " on" : ""}`}
                aria-pressed={on}
                onClick={() => {
                  const next = on ? among.filter((x) => x !== p.id) : [...among, p.id];
                  if (next.length) setSplitWith(next.length === people.length ? [] : next);
                }}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      )}
      {n > 0 && split && (
        <small className="muted">
          {perPerson
            ? `${count} kişi × ${formatMoney(n, currency)} = ${formatMoney(n * count, currency)} toplam`
            : `${count} kişiye bölünür: kişi başı ${formatMoney(Math.round((n / count) * 100) / 100, currency)}`}
        </small>
      )}
      {upload && (
        <label className="task-file">
          📎 {file ? file.name : "Bilet ya da rezervasyon belgesi ekle"}
          <input type="file" accept={DOC_ACCEPT} hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <div className="row-actions">
        <button type="submit" className="small primary-small" disabled={busy || !valid || (!detail.trim() && !amount.trim() && !file)}>
          {busy ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <button type="button" className="small" onClick={onSkip} disabled={busy}>
          Şimdilik geç
        </button>
      </div>
    </form>
  );
}
