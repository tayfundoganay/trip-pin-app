"use client";

import { useMemo, useState } from "react";
import type { GeoResult } from "@/lib/geocode";
import type { Pin, PinStatus, Trip } from "@/lib/types";
import PinPhotos from "./PinPhotos";
import PlaceSearch from "./PlaceSearch";

interface Props {
  pins: Pin[];
  trips: Trip[];
  /** Seçili seyahat; yalnızca onun pinleri listelenir. */
  tripFilter: string | null;
  onTripFilter: (id: string | null) => void;
  selectedId: string | null;
  onAdd: (r: GeoResult, status: PinStatus) => void;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<Pin>) => void;
  onDelete: (id: string) => void;
  /** Fotoğraf klasörünün sahibi (giriş yapılmamışsa null: fotoğraf eklenemez). */
  photoOwner: (pin: Pin) => string | null;
  /** Başkasının benimle paylaştığı seyahatler: onların pinlerinin seyahati değiştirilemez, kendi pinlerim onlara taşınmaz. */
  sharedTripIds: Set<string>;
}

type Filter = "all" | PinStatus;

export default function PinsPanel({
  pins,
  trips,
  tripFilter,
  onTripFilter,
  selectedId,
  onAdd,
  onSelect,
  onUpdate,
  onDelete,
  photoOwner,
  sharedTripIds,
}: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [newStatus, setNewStatus] = useState<PinStatus>("visited");

  const stats = useMemo(() => {
    const visited = pins.filter((p) => p.status === "visited");
    const countries = new Set(visited.map((p) => p.countryCode ?? p.country).filter(Boolean));
    return { visited: visited.length, wishlist: pins.length - visited.length, countries: countries.size };
  }, [pins]);

  const shown = pins
    .filter((p) => filter === "all" || p.status === filter)
    .filter((p) => !tripFilter || p.tripId === tripFilter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="panel">
      <div className="stats">
        <div>
          <strong>{stats.visited}</strong>
          <span>gezilen yer</span>
        </div>
        <div>
          <strong>{stats.countries}</strong>
          <span>ülke</span>
        </div>
        <div>
          <strong>{stats.wishlist}</strong>
          <span>gidilecek</span>
        </div>
      </div>

      <div className="add-box">
        <div className="segmented" role="radiogroup" aria-label="Yeni pin türü">
          <button type="button" className={newStatus === "visited" ? "on" : ""} onClick={() => setNewStatus("visited")}>
            Gittim
          </button>
          <button type="button" className={newStatus === "wishlist" ? "on" : ""} onClick={() => setNewStatus("wishlist")}>
            Gitmek istiyorum
          </button>
        </div>
        <PlaceSearch onSelect={(r) => onAdd(r, newStatus)} />
        <p className="hint">İpucu: Haritaya tıklayarak da pin ekleyebilirsin.</p>
      </div>

      <div className="filter">
        {(["all", "visited", "wishlist"] as Filter[]).map((f) => (
          <button key={f} type="button" className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
            {f === "all" ? "Tümü" : f === "visited" ? "Gezdiklerim" : "Gidilecekler"}
          </button>
        ))}
      </div>

      {trips.length > 0 && (
        <label className="trip-filter">
          <span>Seyahat</span>
          <select value={tripFilter ?? ""} onChange={(e) => onTripFilter(e.target.value || null)}>
            <option value="">Tüm pinler</option>
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.kind === "dream" ? "✨ " : ""}
                {t.title || "Adsız seyahat"}
              </option>
            ))}
          </select>
        </label>
      )}

      {shown.length === 0 ? (
        <p className="empty">Henüz pin yok. Bir yer ara ya da haritaya tıkla.</p>
      ) : (
        <ul className="pin-list">
          {shown.map((p) => (
            <li key={p.id} className={p.id === selectedId ? "selected" : ""}>
              <button type="button" className="pin-row" onClick={() => onSelect(p.id === selectedId ? null : p.id)}>
                <span className={`dot ${p.status}`} />
                <span className="pin-name">
                  {p.name}
                  {p.nameEn && <small className="name-en"> ({p.nameEn})</small>}
                  {p.country && <small className="muted"> · {p.country}</small>}
                </span>
                {p.visitedOn && <small className="muted">{p.visitedOn}</small>}
              </button>
              {p.id === selectedId && (
                <div className="pin-edit">
                  <label>
                    Ad
                    <input value={p.name} onChange={(e) => onUpdate(p.id, { name: e.target.value, nameEn: undefined })} />
                  </label>
                  <label>
                    Durum
                    <select
                      value={p.status}
                      onChange={(e) => onUpdate(p.id, { status: e.target.value as PinStatus })}
                    >
                      <option value="visited">Gittim</option>
                      <option value="wishlist">Gitmek istiyorum</option>
                    </select>
                  </label>
                  {p.status === "visited" && (
                    <label>
                      Tarih
                      <input
                        type="date"
                        value={p.visitedOn ?? ""}
                        onChange={(e) => onUpdate(p.id, { visitedOn: e.target.value || undefined })}
                      />
                    </label>
                  )}
                  {trips.length > 0 && !sharedTripIds.has(p.tripId ?? "") && (
                    <label>
                      Seyahat
                      <select value={p.tripId ?? ""} onChange={(e) => onUpdate(p.id, { tripId: e.target.value || undefined })}>
                        <option value="">Seyahate bağlı değil</option>
                        {trips
                          .filter((t) => !sharedTripIds.has(t.id))
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.kind === "dream" ? "✨ " : ""}
                              {t.title || "Adsız seyahat"}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Not
                    <textarea
                      rows={3}
                      value={p.note ?? ""}
                      placeholder="Anılar, öneriler…"
                      onChange={(e) => onUpdate(p.id, { note: e.target.value })}
                    />
                  </label>
                  <div className="photo-field">
                    <span className="label">Fotoğraflar</span>
                    {photoOwner(p) ? (
                      <PinPhotos
                        photos={p.photos ?? []}
                        upload={{ ownerId: photoOwner(p)!, pinId: p.id }}
                        onChange={(photos) => onUpdate(p.id, { photos })}
                      />
                    ) : (
                      <small className="muted">Fotoğraf eklemek için hesabınla giriş yapmalısın.</small>
                    )}
                  </div>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => (!p.photos?.length || window.confirm("Pin ve fotoğrafları silinsin mi?")) && onDelete(p.id)}
                  >
                    Pini sil
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
