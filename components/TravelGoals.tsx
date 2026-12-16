"use client";

import { useMemo, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { GOAL_METRICS, goalProgress, goalTitle, metricInfo, useGoals, type GoalMetric, type TravelGoal } from "@/lib/goals";
import { newId } from "@/lib/storage";
import type { Pin, Trip } from "@/lib/types";
import type { DreamPlace } from "@/lib/profile";

interface Props {
  pins: Pin[];
  /** Gerçekleşmiş seyahatler. */
  trips: Trip[];
  userId: string | null;
  /** Profildeki hayalindeki yer: henüz hedef değilse tek dokunuşla hedef önerilir. */
  dream?: DreamPlace;
}

const collator = new Intl.Collator("tr");
const COUNTRY_OPTIONS = Object.entries(COUNTRIES)
  .filter(([, [, , ind]]) => ind === 1)
  .map(([code, [name]]) => ({ code, name }))
  .sort((a, b) => collator.compare(a.name, b.name));

const DEFAULT_TARGET: Record<GoalMetric, number> = { newCountries: 5, countries: 30, cities: 20, continents: 4, trips: 4, km: 10000, places: 1 };

/** "2027'de 5 yeni ülke" gibi ziyaret hedefleri ve ilerleme çubukları. */
export default function TravelGoals({ pins, trips, userId, dream }: Props) {
  const { goals, save, loaded, error } = useGoals(userId);
  const thisYear = new Date().getFullYear();
  const [adding, setAdding] = useState(false);
  const [metric, setMetric] = useState<GoalMetric>("newCountries");
  const [target, setTarget] = useState(DEFAULT_TARGET.newCountries);
  const [year, setYear] = useState<number | 0>(thisYear + (new Date().getMonth() >= 10 ? 1 : 0));
  const [picked, setPicked] = useState<string[]>([]);
  const [pick, setPick] = useState("");

  const rows = useMemo(
    () =>
      goals
        .map((g) => ({ g, p: goalProgress(g, pins, trips) }))
        // Yıllı hedefler önce (yakın yıl üstte), sonra tüm zamanlar.
        .sort((a, b) => (a.g.year ?? 9999) - (b.g.year ?? 9999) || a.g.createdAt.localeCompare(b.g.createdAt)),
    [goals, pins, trips],
  );

  const reset = () => {
    setAdding(false);
    setPicked([]);
    setPick("");
  };

  const add = () => {
    if (metric === "places" ? !picked.length : !(target > 0)) return;
    const g: TravelGoal = {
      id: newId(),
      metric,
      target: metric === "places" ? picked.length : Math.round(target),
      year: year || undefined,
      countries: metric === "places" ? picked : undefined,
      createdAt: new Date().toISOString(),
    };
    save([...goals, g]);
    reset();
  };

  // Hayalindeki ülke henüz bir hedefte yoksa ve oraya gidilmediyse öner.
  const dreamCountry = dream?.countryCode && COUNTRIES[dream.countryCode] ? dream.countryCode : null;
  const suggestDream =
    loaded &&
    !!dreamCountry &&
    !goals.some((g) => g.metric === "places" && g.countries?.includes(dreamCountry)) &&
    !pins.some((p) => p.status === "visited" && p.countryCode === dreamCountry);
  const addDreamGoal = () => {
    if (!dreamCountry) return;
    save([...goals, { id: newId(), metric: "places", target: 1, countries: [dreamCountry], createdAt: new Date().toISOString() }]);
  };

  const remove = (g: TravelGoal) => {
    if (window.confirm(`"${goalTitle(g)}" hedefi silinsin mi?`)) save(goals.filter((x) => x.id !== g.id));
  };

  const daysLeft = (y: number) => {
    const end = new Date(y, 11, 31, 23, 59);
    const now = new Date();
    if (y < now.getFullYear()) return null;
    if (y > now.getFullYear()) return `${y} henüz başlamadı`;
    return `yıl bitimine ${Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86_400_000))} gün`;
  };

  return (
    <section className="goals">
      <div className="goals-head">
        <strong>🎯 Hedeflerim</strong>
        {!adding && (
          <button type="button" className="small" onClick={() => setAdding(true)}>
            + Hedef koy
          </button>
        )}
      </div>

      {suggestDream && !adding && (
        <button type="button" className="chip dream-goal" onClick={addDreamGoal}>
          🌟 Hayalindeki {COUNTRIES[dreamCountry!][0]} için hedef koy
        </button>
      )}

      {!loaded ? (
        <small className="muted">Hedefler yükleniyor…</small>
      ) : rows.length === 0 && !adding ? (
        <small className="muted">&quot;2027&apos;de 5 yeni ülke&quot; gibi bir hedef koy; gittikçe ilerlemeni burada gör.</small>
      ) : (
        <ul className="goal-list">
          {rows.map(({ g, p }) => {
            const pct = p.target ? Math.min(100, Math.round((p.value / p.target) * 100)) : 0;
            const past = g.year && g.year < thisYear;
            const left = g.year ? daysLeft(g.year) : null;
            return (
              <li key={g.id} className={p.done ? "done" : past ? "missed" : ""}>
                <div className="goal-line">
                  <span className="goal-title">
                    {metricInfo(g.metric).emoji} {goalTitle(g)}
                  </span>
                  <button type="button" className="small link" onClick={() => remove(g)} aria-label="Hedefi sil" title="Hedefi sil">
                    ✕
                  </button>
                </div>
                <div className="bar">
                  <span style={{ width: `${pct}%` }} />
                </div>
                <small className="muted">
                  {g.metric === "km" ? `${p.value.toLocaleString("tr-TR")} / ${p.target.toLocaleString("tr-TR")} km` : `${p.value} / ${p.target}`}
                  {p.done ? " · 🎉 Hedefe ulaştın!" : past ? " · Süre doldu" : left ? ` · ${left}` : ""}
                </small>
                {g.metric === "places" && (
                  <div className="goal-chips">
                    {(g.countries ?? []).map((c) => (
                      <span key={c} className={`chip${p.visited?.includes(c) ? " on" : ""}`}>
                        {p.visited?.includes(c) ? "✓ " : ""}
                        {COUNTRIES[c]?.[0] ?? c}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {adding && (
        <div className="goal-form">
          <div className="row2">
            <label>
              Ne?
              <select
                value={metric}
                onChange={(e) => {
                  const m = e.target.value as GoalMetric;
                  setMetric(m);
                  setTarget(DEFAULT_TARGET[m]);
                }}
              >
                {GOAL_METRICS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.emoji} {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ne zaman?
              <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {[thisYear, thisYear + 1, thisYear + 2].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
                <option value={0}>Tüm zamanlar</option>
              </select>
            </label>
          </div>
          {metric === "places" ? (
            <>
              <div className="link-pin">
                <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Ülke seç">
                  <option value="">Ülke seç…</option>
                  {COUNTRY_OPTIONS.filter((c) => !picked.includes(c.code)).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="small"
                  disabled={!pick}
                  onClick={() => {
                    setPicked([...picked, pick]);
                    setPick("");
                  }}
                >
                  Ekle
                </button>
              </div>
              {picked.length > 0 && (
                <div className="goal-chips">
                  {picked.map((c) => (
                    <button key={c} type="button" className="chip" onClick={() => setPicked(picked.filter((x) => x !== c))} title="Çıkar">
                      {COUNTRIES[c][0]} ✕
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <label>
              Hedef ({metricInfo(metric).unit})
              <input type="number" min={1} step={metric === "km" ? 500 : 1} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
            </label>
          )}
          {metric === "newCountries" && !year && (
            <small className="muted">Tüm zamanlarda &quot;yeni ülke&quot;, gezdiğin toplam ülke sayısıyla aynı sayılır.</small>
          )}
          <div className="row-actions">
            <button type="button" className="primary" onClick={add} disabled={metric === "places" ? !picked.length : !(target > 0)}>
              Hedefi kaydet
            </button>
            <button type="button" className="small" onClick={reset}>
              Vazgeç
            </button>
          </div>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
