"use client";

import DateInput from "../DateInput";
import { AGAIN_PREFIX, dayTripBases, isRevisit, outOfDateOrder, placeByDate, realPinId, setDayTrip } from "@/lib/route";
import { useState } from "react";
import { dateOutsideTrip, stayLabel, tripStays } from "@/lib/stays";
import type { Pin, Trip } from "@/lib/types";
import { useDragSort } from "@/lib/useDragSort";
import DayTripSelect from "./DayTripSelect";

interface Props {
  trip: Trip;
  /** Rota sırasındaki pinler. */
  pins: Pin[];
  /** Başkasının paylaştığı seyahatte pin çıkarılamaz. */
  canUnlink: boolean;
  onUpdate: (patch: Partial<Trip>) => void;
  onUpdatePin: (pinId: string, patch: Partial<Pin>) => void;
  onSelectPin: (id: string) => void;
  onUnlink: (pinId: string) => void;
}

const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });

/** Seyahatteki yerler: sürükleyerek sıralama, varış günü, kalınan yer / günübirlik seçimi. */
export default function TripStopList({ trip: t, pins, canUnlink, onUpdate, onUpdatePin, onSelectPin, onUnlink }: Props) {
  const drag = useDragSort(pins, (ids) => onUpdate({ pinOrder: ids }));
  const view = drag.view;
  const stays = tripStays(t, view);
  const bases = dayTripBases(t, view);
  const candidates = view.filter((p) => !bases.has(p.id));
  const offDate = outOfDateOrder(view);

  const [againPick, setAgainPick] = useState("");
  const realPins = pins.filter((p) => !isRevisit(p));
  const revisitId = (id: string) => id.slice(AGAIN_PREFIX.length);

  // Varış günü değişince: elle sıralanmışsa durak yeni tarihine uyan yere taşınır, diğerlerinin sırası korunur.
  const setDate = (id: string, d: string | undefined) => {
    const patch: Partial<Trip> = {};
    if (isRevisit(id)) {
      patch.revisits = (t.revisits ?? []).map((r) => (r.id === revisitId(id) ? { ...r, visitedOn: d } : r));
    } else onUpdatePin(id, { visitedOn: d });
    if (t.pinOrder?.length) {
      const moved = pins.map((p) => (p.id === id ? { ...p, visitedOn: d } : p));
      patch.pinOrder = placeByDate(moved, id, d);
    }
    if (Object.keys(patch).length) onUpdate(patch);
  };

  // Aynı yere yeniden uğrama: pin tek kalır, rotaya ayrı bir durak eklenir (tarihsiz, en sonda; tarih verince yerine geçer).
  const addRevisit = (pinId: string) => {
    const r = { id: Math.random().toString(36).slice(2, 10), pinId, addedAt: new Date().toISOString() };
    onUpdate({
      revisits: [...(t.revisits ?? []), r],
      ...(t.pinOrder?.length ? { pinOrder: [...pins.map((p) => p.id), AGAIN_PREFIX + r.id] } : {}),
    });
  };
  const removeStop = (id: string) => {
    if (!isRevisit(id)) return onUnlink(id);
    const dt = { ...(t.dayTrips ?? {}) };
    for (const [k, v] of Object.entries(dt)) if (k === id || v === id) delete dt[k];
    const left = (t.revisits ?? []).filter((r) => r.id !== revisitId(id));
    const order = t.pinOrder?.filter((x) => x !== id);
    onUpdate({
      revisits: left.length ? left : undefined,
      dayTrips: Object.keys(dt).length ? dt : undefined,
      ...(t.pinOrder ? { pinOrder: order?.length ? order : undefined } : {}),
    });
  };

  return (
    <>
      <ul className={`trip-pin-days${drag.dragging ? " is-dragging" : ""}`} ref={drag.listRef}>
        {view.map((p) => {
          const base = bases.get(p.id);
          const stay = stays.get(p.id);
          // Varış günü yoksa fotoğrafın çekim tarihinden öner (seyahat aralığındaysa).
          const photoDay = p.visitedOn
            ? undefined
            : (p.photos ?? [])
                .map((x) => x.takenOn)
                .filter((x): x is string => !!x && (!t.startDate || x >= t.startDate) && (!t.endDate || x <= t.endDate))
                .sort()[0];
          return (
            <li key={p.id} className={base ? "day-trip" : ""} {...drag.itemProps(p.id)}>
              {view.length > 1 && <span {...drag.handleProps(p.id)}>⠿</span>}
              <span className={`dot ${p.status}`} />
              <span className="trip-pin-name">
                <button type="button" className="link" onClick={() => onSelectPin(realPinId(t, p.id))}>
                  {p.name}
                </button>
                {isRevisit(p) && <small className="again-tag">↻ yeniden</small>}
                {p.country && <small className="muted"> · {p.country}</small>}
                {p.photos?.length ? <small className="muted"> · 📷 {p.photos.length}</small> : null}
                {stay && <small className="stay-label">{stayLabel(stay)}</small>}
                {p.visitedOn && dateOutsideTrip(t, p.visitedOn) && (
                  <small className="order-warn">⚠ Tarihi seyahat tarihlerinin dışında, kalışa sayılmıyor</small>
                )}
                {offDate.has(p.id) && <small className="order-warn">⚠ Tarihi, üstündeki yerlerden önce</small>}
              </span>
              <span className="pin-actions">
                {photoDay && (
                  <button type="button" className="small photo-date" title="Fotoğrafın çekim tarihi" onClick={() => setDate(p.id, photoDay)}>
                    📷 {short(photoDay)}
                  </button>
                )}
                <DateInput
                  className="pin-day"
                  aria-label={`${p.name} ${base ? "gidiş" : "varış"} günü`}
                  title={base ? "Gidip dönülen gün" : "Varış günü"}
                  value={p.visitedOn}
                  min={t.startDate}
                  max={t.endDate}
                  onCommit={(v) => setDate(p.id, v)}
                />
                {(canUnlink || isRevisit(p)) && (
                  <button type="button" className="small" onClick={() => removeStop(p.id)} title="Seyahatten çıkar">
                    Çıkar
                  </button>
                )}
              </span>
              {view.length > 1 && (
                <DayTripSelect
                  pin={p}
                  baseId={base?.id}
                  candidates={candidates}
                  onChange={(b) => onUpdate({ dayTrips: setDayTrip(t, p.id, b) })}
                />
              )}
            </li>
          );
        })}
      </ul>
      {realPins.length > 0 && (
        <div className="link-pin again-pick">
          <select value={againPick} onChange={(e) => setAgainPick(e.target.value)} aria-label="Yeniden uğranan yer">
            <option value="">↻ Aynı yere yeniden uğra…</option>
            {realPins.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="small"
            disabled={!againPick}
            onClick={() => {
              addRevisit(againPick);
              setAgainPick("");
            }}
          >
            Ekle
          </button>
        </div>
      )}
      {t.pinOrder?.length ? (
        <button type="button" className="link small-link" onClick={() => onUpdate({ pinOrder: undefined })}>
          Sırayı tarihe göre sıfırla
        </button>
      ) : null}
    </>
  );
}
