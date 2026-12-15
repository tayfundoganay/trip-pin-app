"use client";

import { useState } from "react";
import { newId } from "@/lib/storage";
import type { ChecklistItem, Trip } from "@/lib/types";

interface Props {
  trip: Trip;
  onUpdate: (patch: Partial<Trip>) => void;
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

/** Seyahat için bavul ve yapılacaklar listesi. */
export default function TripChecklist({ trip, onUpdate }: Props) {
  const items = trip.checklist ?? [];
  const [drafts, setDrafts] = useState({ pack: "", todo: "" });
  const save = (list: ChecklistItem[]) => onUpdate({ checklist: list });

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

  return (
    <div className="checklists">
      {(["pack", "todo"] as const).map((list) => {
        const mine = items.filter((i) => i.list === list);
        const done = mine.filter((i) => i.done).length;
        return (
          <section key={list} className="checklist">
            <div className="extras-head">
              <strong>{TITLES[list]}</strong>
              {mine.length > 0 && (
                <span className="muted">
                  {done} / {mine.length}
                </span>
              )}
            </div>
            {mine.length > 0 && (
              <div className="bar">
                <span style={{ width: `${Math.round((done / mine.length) * 100)}%` }} />
              </div>
            )}
            <ul>
              {mine.map((i) => (
                <li key={i.id} className={i.done ? "done" : ""}>
                  <label>
                    <input
                      type="checkbox"
                      checked={i.done}
                      onChange={() => save(items.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)))}
                    />
                    <span>{i.text}</span>
                  </label>
                  <button type="button" className="small" aria-label="Sil" onClick={() => save(items.filter((x) => x.id !== i.id))}>
                    ✕
                  </button>
                </li>
              ))}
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
