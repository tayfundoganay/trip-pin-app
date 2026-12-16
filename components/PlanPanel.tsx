"use client";

import { useState } from "react";
import type { Pin, PlanRequest, SavedPlan, TripPlan } from "@/lib/types";
import { newId } from "@/lib/storage";
import { DAY_COLORS } from "@/lib/mapConfig";

// Yapay zeka rota planlama servisi (backend) ayrı olarak kurulacak.
// Hazır olduğunda NEXT_PUBLIC_PLAN_API_URL ile adresi verilir.
const PLAN_API_URL = process.env.NEXT_PUBLIC_PLAN_API_URL ?? "";

const INTEREST_OPTIONS = ["Tarih", "Müze", "Doğa", "Yeme-içme", "Alışveriş", "Gece hayatı", "Sanat", "Plaj", "Mimari", "Aile"];

interface Props {
  pins: Pin[];
  activePlan: TripPlan | null;
  savedPlans: SavedPlan[];
  onShowPlan: (plan: TripPlan | null) => void;
  onSavePlan: (p: SavedPlan) => void;
  onDeletePlan: (id: string) => void;
  onAddStopAsPin: (name: string, lat: number, lng: number) => void;
}

export default function PlanPanel({ pins, activePlan, savedPlans, onShowPlan, onSavePlan, onDeletePlan, onAddStopAsPin }: Props) {
  const [form, setForm] = useState<PlanRequest>({ destination: "", days: 3, interests: [], pace: "dengeli", notes: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<PlanRequest | null>(null);
  const [savedCurrent, setSavedCurrent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (form.destination.trim().length < 2 || !PLAN_API_URL) return;
    setLoading(true);
    setError(null);
    try {
      const visited = pins
        .filter((p) => p.status === "visited")
        .slice(0, 50)
        .map((p) => ({ name: p.name.slice(0, 120), country: p.country?.slice(0, 80) }));
      const res = await fetch(PLAN_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, notes: form.notes || undefined, visited }),
      });
      const data = (await res.json().catch(() => ({}))) as { plan?: TripPlan; error?: string };
      if (!res.ok || !data.plan) throw new Error(data.error ?? "Plan oluşturulamadı.");
      setLastRequest(form);
      setSavedCurrent(false);
      onShowPlan(data.plan);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const toggleInterest = (i: string) =>
    setForm((f) => ({ ...f, interests: f.interests.includes(i) ? f.interests.filter((x) => x !== i) : [...f.interests, i] }));

  return (
    <div className="panel">
      {!PLAN_API_URL && (
        <p className="notice">
          Yapay zeka ile rota planlama çok yakında. Formu şimdiden inceleyebilirsin; servis bağlandığında rotan
          haritada gün gün çizilecek.
        </p>
      )}
      <form className="plan-form" onSubmit={submit}>
        <label>
          Nereye?
          <input
            required
            value={form.destination}
            onChange={(e) => setForm({ ...form, destination: e.target.value })}
            placeholder="ör. Roma, Kapadokya, Japonya"
          />
        </label>
        <div className="row">
          <label>
            Gün
            <input
              type="number"
              min={1}
              max={14}
              value={form.days}
              onChange={(e) => setForm({ ...form, days: Math.max(1, Math.min(14, Number(e.target.value) || 1)) })}
            />
          </label>
          <label>
            Tempo
            <select value={form.pace} onChange={(e) => setForm({ ...form, pace: e.target.value as PlanRequest["pace"] })}>
              <option value="rahat">Rahat</option>
              <option value="dengeli">Dengeli</option>
              <option value="yoğun">Yoğun</option>
            </select>
          </label>
        </div>
        <fieldset>
          <legend>İlgi alanları</legend>
          <div className="chips">
            {INTEREST_OPTIONS.map((i) => (
              <button
                type="button"
                key={i}
                className={form.interests.includes(i) ? "chip on" : "chip"}
                onClick={() => toggleInterest(i)}
              >
                {i}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Notlar (isteğe bağlı)
          <textarea
            rows={2}
            maxLength={500}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Bütçe, ulaşım tercihi, çocuklarla seyahat…"
          />
        </label>
        <button type="submit" className="primary" disabled={loading || !PLAN_API_URL}>
          {loading ? "Rota hazırlanıyor… (bu 1 dakika sürebilir)" : PLAN_API_URL ? "✨ Yapay zeka ile rota oluştur" : "✨ Yapay zeka ile rota oluştur (yakında)"}
        </button>
        {error && <p className="error">{error}</p>}
      </form>

      {activePlan && (
        <div className="plan-result">
          <div className="plan-head">
            <h2>{activePlan.title}</h2>
            <div className="plan-actions">
              {lastRequest && !savedCurrent && (
                <button
                  type="button"
                  onClick={() => {
                    onSavePlan({ id: newId(), createdAt: new Date().toISOString(), request: lastRequest, plan: activePlan });
                    setSavedCurrent(true);
                  }}
                >
                  Kaydet
                </button>
              )}
              <button type="button" onClick={() => onShowPlan(null)}>
                Kapat
              </button>
            </div>
          </div>
          <p>{activePlan.summary}</p>
          {activePlan.days.map((d, di) => (
            <section key={d.day} className="day">
              <h3>
                <span className="day-swatch" style={{ background: DAY_COLORS[di % DAY_COLORS.length] }} />
                {d.day}. gün · {d.title}
              </h3>
              <ol>
                {d.stops.map((s, si) => (
                  <li key={si}>
                    <div>
                      <strong>{s.name}</strong> <small className="muted">({s.time_of_day})</small>
                      <p>{s.description}</p>
                    </div>
                    <button
                      type="button"
                      className="small"
                      title="Gitmek istediğim yerlere ekle"
                      onClick={() => onAddStopAsPin(s.name, s.lat, s.lng)}
                    >
                      + Pin
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {activePlan.tips.length > 0 && (
            <section className="tips">
              <h3>İpuçları</h3>
              <ul>
                {activePlan.tips.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {savedPlans.length > 0 && (
        <div className="saved-plans">
          <h3>Kayıtlı planlar</h3>
          <ul>
            {savedPlans.map((sp) => (
              <li key={sp.id}>
                <button type="button" className="link" onClick={() => { setLastRequest(null); onShowPlan(sp.plan); }}>
                  {sp.plan.title}
                </button>
                <small className="muted"> · {sp.request.days} gün</small>
                <button type="button" className="small danger" onClick={() => onDeletePlan(sp.id)} aria-label="Planı sil">
                  Sil
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
