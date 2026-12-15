"use client";

import { useState } from "react";
import { badgeProgress } from "@/lib/badges";
import { COUNTRIES } from "@/lib/countries";
import { FACTS } from "@/lib/games/facts";
import { dishKey, useTriedDishes } from "@/lib/triedDishes";

interface Props {
  userId: string | null;
  /** Gezilen ülke kodları. */
  visited: string[];
  continents: number;
  cities: number;
}

const collator = new Intl.Collator("tr");

/** İstatistik sekmesinin altı: rozetler ve gezilen ülkelerin "bu yemeği denedin mi?" listesi. */
export default function TravelExtras({ userId, visited, continents, cities }: Props) {
  const { tried, toggle, loaded, error } = useTriedDishes(userId);
  const [showAll, setShowAll] = useState(false);

  const withDishes = visited
    .filter((c) => FACTS[c]?.dish?.length)
    .sort((a, b) => collator.compare(COUNTRIES[a][0], COUNTRIES[b][0]));
  const validKeys = new Set(withDishes.flatMap((c) => FACTS[c].dish!.map((d) => dishKey(c, d.n))));
  const triedCount = tried.filter((k) => validKeys.has(k)).length;
  const badges = badgeProgress({ countries: visited.length, continents, cities, dishes: triedCount });
  const earned = badges.filter((b) => b.earned).length;
  const shownCountries = showAll ? withDishes : withDishes.slice(0, 6);

  return (
    <>
      <section className="extras">
        <div className="extras-head">
          <strong>🏅 Rozetler</strong>
          <span className="muted">{earned} / {badges.length}</span>
        </div>
        <ul className="badge-grid">
          {badges.map((b) => (
            <li key={b.id} className={b.earned ? "earned" : ""} title={b.hint}>
              <span className="badge-icon">{b.icon}</span>
              <strong>{b.title}</strong>
              <span className="muted">{b.earned ? "Kazanıldı" : `${b.value} / ${b.goal}`}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="extras">
        <div className="extras-head">
          <strong>🍽️ Bu yemekleri denedin mi?</strong>
          {withDishes.length > 0 && <span className="muted">{triedCount} / {validKeys.size}</span>}
        </div>
        {error && <p className="notice">{error}</p>}
        {withDishes.length === 0 ? (
          <p className="hint">
            Gezdiğin ülkelerin meşhur yemekleri burada listelenir. Haritaya “Gittim” pini ekleyince liste dolar.
          </p>
        ) : !loaded ? (
          <p className="muted">Yükleniyor…</p>
        ) : (
          <ul className="dish-list">
            {shownCountries.map((c) => (
              <li key={c}>
                <span className="dish-country">{COUNTRIES[c][0]}</span>
                <div className="dish-chips">
                  {FACTS[c].dish!.map((d) => {
                    const k = dishKey(c, d.n);
                    const on = tried.includes(k);
                    return (
                      <button key={k} type="button" className={`chip${on ? " on" : ""}`} aria-pressed={on} onClick={() => toggle(k)}>
                        {on ? "✓ " : ""}
                        {d.n}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
        {withDishes.length > 6 && (
          <button type="button" className="link" onClick={() => setShowAll((s) => !s)}>
            {showAll ? "Daha az göster" : `${withDishes.length - 6} ülke daha`}
          </button>
        )}
      </section>
    </>
  );
}
