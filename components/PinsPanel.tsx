"use client";

import DateInput from "./DateInput";
import Flag from "./Flag";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_BY_ID, matchesCategory, PIN_CATEGORIES, type CategoryFilter } from "@/lib/categories";
import type { GeoResult } from "@/lib/geocode";
import type { Pin, PinStatus, Trip } from "@/lib/types";
import { tripStatus } from "@/lib/tripStatus";
import { isPlannedTrip } from "@/lib/tripComplete";
import { pinDate, sortPins, type SortBy } from "@/lib/sorting";
import { useLocalStorage } from "@/lib/storage";
import PhotoPinsModal from "./PhotoPinsModal";
import PinScore, { PinScoreBadge } from "./PinScore";
import SortSelect from "./SortSelect";
import PinPhotos from "./PinPhotos";
import DuplicateNotice from "./DuplicateNotice";
import PlaceSearch from "./PlaceSearch";
import { formatKm, haversineKm } from "@/lib/route";
import { foldText } from "@/lib/cities";
import { STARTER_PLACES } from "@/lib/starterPlaces";
import { findDuplicatePin } from "@/lib/duplicatePin";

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
  onDeleteMany: (ids: string[]) => void;
  onLinkMany: (ids: string[], tripId: string | undefined) => void;
  /** Pinin yerini haritada değiştirmeyi başlatır. */
  onMove: (id: string) => void;
  /** Fotoğraf klasörünün sahibi (giriş yapılmamışsa null: fotoğraf eklenemez). */
  photoOwner: (pin: Pin) => string | null;
  /** Başkasının benimle paylaştığı seyahatler: onların pinlerinin seyahati değiştirilemez, kendi pinlerim onlara taşınmaz. */
  sharedTripIds: Set<string>;
  /** Kategori süzgeci (haritayla ortak). */
  categoryFilter: CategoryFilter;
  onCategoryFilter: (f: CategoryFilter) => void;
  /** Fotoğraflardan oluşturulan pinleri topluca ekler. */
  onAddMany: (pins: Pin[]) => void;
  /** Yeni pinin fotoğraf klasörünün sahibi (giriş yoksa null). */
  newPhotoOwner: string | null;
  /** Pinin konumundan bulunan şehri (istatistikte sayılan). */
  cityOf: (pin: Pin) => string | undefined;
}

type Filter = "all" | PinStatus;
const FILTER_LABELS: Record<Filter, string> = { all: "Tümü", visited: "Gezdiklerim", wishlist: "Gidilecekler" };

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
  onDeleteMany,
  onLinkMany,
  onMove,
  photoOwner,
  sharedTripIds,
  categoryFilter,
  onCategoryFilter,
  cityOf,
  onAddMany,
  newPhotoOwner,
}: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  // Pin listesinde ad, ülke ya da nota göre arama (Türkçe karakterlere duyarsız).
  const [query, setQuery] = useState("");
  const q = foldText(query);
  // Aramada seçilen ama henüz pinlenmemiş yer: kullanıcı onaylayınca eklenir.
  const [pending, setPending] = useState<GeoResult | null>(null);
  // Yakınımdakiler: konum yalnızca bu cihazda, uzaklığı hesaplamak için kullanılır; saklanmaz.
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [nearState, setNearState] = useState<"idle" | "asking" | "error">("idle");
  const toggleNear = () => {
    if (near) return setNear(null);
    if (!navigator.geolocation) return setNearState("error");
    setNearState("asking");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setNear({ lat: coords.latitude, lng: coords.longitude });
        setNearState("idle");
        if (pins.some((p) => p.status === "wishlist")) setFilter("wishlist");
      },
      () => setNearState("error"),
      { timeout: 15_000, maximumAge: 300_000 },
    );
  };
  // Toplu düzenleme: null ise kapalı.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  useEffect(() => setPicked(null), [tripFilter]);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [sortBy, setSortBy] = useLocalStorage<SortBy>("tripPin.pinSort.v1", "date");
  const tripsById = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips]);
  const ownTrips = trips.filter((t) => !sharedTripIds.has(t.id));
  // Seçili seyahat henüz yapılmadıysa yeni yer yalnızca "gidilecek" olarak eklenir.
  const wishOnly = isPlannedTrip(tripFilter ? tripsById.get(tripFilter) : null);

  const stats = useMemo(() => {
    const visited = pins.filter((p) => p.status === "visited");
    const countries = new Set(visited.map((p) => p.countryCode ?? p.country).filter(Boolean));
    return { visited: visited.length, wishlist: pins.length - visited.length, countries: countries.size, all: pins.length };
  }, [pins]);

  // Pinlerde kullanılan kategoriler ve sayıları (süzgeç çipleri yalnızca bunları gösterir).
  const usedCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of pins) counts.set(p.category ?? "none", (counts.get(p.category ?? "none") ?? 0) + 1);
    return counts;
  }, [pins]);
  const toggleCategory = (c: CategoryFilter[number]) =>
    onCategoryFilter(categoryFilter.includes(c) ? categoryFilter.filter((x) => x !== c) : [...categoryFilter, c]);

  const sorted = sortPins(
    pins
      .filter((p) => filter === "all" || p.status === filter)
      .filter((p) => matchesCategory(p, categoryFilter))
      .filter((p) => !tripFilter || p.tripId === tripFilter)
      .filter((p) => !q || foldText([p.name, p.nameEn, p.country, p.note].filter(Boolean).join(" ")).includes(q)),
    trips,
    sortBy,
  );
  const shown = near ? [...sorted].sort((a, b) => haversineKm(near, a) - haversineKm(near, b)) : sorted;

  // Süzgeç, sıralama ve toplu seçim tek menüde durur; açık süzgeçler menü kapalıyken de çip olarak görünür.
  const [toolsOpen, setToolsOpen] = useState(false);
  const activeFilters = [
    ...(filter !== "all" ? [{ key: "status", label: FILTER_LABELS[filter], clear: () => setFilter("all") }] : []),
    ...categoryFilter.map((c) => ({
      key: c,
      label: c === "none" ? "Kategorisiz" : (CATEGORY_BY_ID.get(c)?.label ?? c),
      clear: () => toggleCategory(c),
    })),
    ...(tripFilter ? [{ key: "trip", label: tripsById.get(tripFilter)?.title || "Adsız seyahat", clear: () => onTripFilter(null) }] : []),
    ...(near ? [{ key: "near", label: "Yakınımdakiler", clear: () => setNear(null) }] : []),
  ];

  // Süzgeç değişince görünmeyen pin seçili kalıp yanlışlıkla silinmesin.
  const pickedIds = picked ? shown.filter((p) => picked.has(p.id)).map((p) => p.id) : [];
  const pickedPhotos = shown.filter((p) => picked?.has(p.id)).reduce((n, p) => n + (p.photos?.length ?? 0), 0);
  const togglePick = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  // Pin haritadan seçildiyse listede görünür yap: süzgeç gizliyorsa kaldır, ekran dışındaysa oraya kaydır.
  const listRef = useRef<HTMLUListElement>(null);
  const hidden = !!selectedId && pins.some((p) => p.id === selectedId) && !shown.some((p) => p.id === selectedId);
  useEffect(() => {
    if (!selectedId) return;
    if (hidden) {
      setFilter("all");
      setQuery("");
    }
    // Süzgeç kalktıktan ve düzenleme alanı açıldıktan sonra ölçülür.
    const t = window.setTimeout(() => {
      const row = listRef.current?.querySelector("li.selected .pin-row");
      const box = row?.closest(".sidebar")?.getBoundingClientRect();
      if (!row || !box) return;
      const r = row.getBoundingClientRect();
      // Üstteki 48 px mobilde panel tutamağının altında kalır.
      if (r.top < box.top + 48 || r.bottom > box.bottom) row.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 60);
    return () => window.clearTimeout(t);
    // Yalnızca seçim değişince: düzenlerken (ör. durum değişince) süzgeçle oynanmaz.
  }, [selectedId]);

  const duplicate = pending ? findDuplicatePin(pending, tripFilter ? pins.filter((p) => p.tripId === tripFilter) : pins) : undefined;

  const add = (status: PinStatus) => {
    if (!pending) return;
    onAdd(pending, wishOnly ? "wishlist" : status);
    setPending(null);
  };

  return (
    <div className="panel">
      {/* Gezilen ve gidilecek kartlarına dokununca liste o duruma süzülür (tekrar dokununca tümü). */}
      <div className="stats">
        <button
          type="button"
          className={`stat-btn${filter === "visited" ? " on" : ""}`}
          aria-pressed={filter === "visited"}
          title="Yalnızca gezdiklerimi göster"
          onClick={() => setFilter(filter === "visited" ? "all" : "visited")}
        >
          <strong>{stats.visited}</strong>
          <span>gezilen yer</span>
        </button>
        <div>
          <strong>{stats.countries}</strong>
          <span>ülke</span>
        </div>
        <button
          type="button"
          className={`stat-btn${filter === "wishlist" ? " on" : ""}`}
          aria-pressed={filter === "wishlist"}
          title="Yalnızca gidileceklerimi göster"
          onClick={() => setFilter(filter === "wishlist" ? "all" : "wishlist")}
        >
          <strong>{stats.wishlist}</strong>
          <span>gidilecek</span>
        </button>
      </div>

      <div className="add-box">
        {wishOnly && (
          <p className="hint">Bu seyahate henüz gitmedin: eklediğin yerler &quot;gidilecek&quot; olarak kalır, seyahat bitince kendiliğinden &quot;Gittim&quot; pinlerine geçer.</p>
        )}
        <div className="add-row">
          <PlaceSearch onSelect={setPending} />
          {!wishOnly && (
            <button
              type="button"
              className="photo-pins-open"
              onClick={() => setPhotoOpen(true)}
              title="Fotoğrafların konumundan pin ekle"
              aria-label="Fotoğrafların konumundan pin ekle"
            >
              📷
            </button>
          )}
        </div>
        {pending && (
          <div className="map-search-card pin-confirm" role="dialog" aria-label={`${pending.name} pin olarak eklensin mi?`}>
            <div className="msc-head">
              <div className="msc-title">
                <span className="pin-confirm-q">Pin eklensin mi?</span>
                <strong>
                  {pending.category && CATEGORY_BY_ID.get(pending.category) && (
                    <span aria-hidden>{CATEGORY_BY_ID.get(pending.category)!.emoji} </span>
                  )}
                  {pending.name}
                </strong>
                <small className="muted">{pending.displayName}</small>
              </div>
              <button type="button" className="msc-close" onClick={() => setPending(null)} aria-label="Vazgeç">
                ✕
              </button>
            </div>
            {duplicate && (
              <DuplicateNotice
                pin={duplicate}
                onOpen={(id) => {
                  setPending(null);
                  onSelect(id);
                }}
              />
            )}
            <div className="msc-actions">
              {wishOnly ? (
                <button type="button" className="msc-pin wishlist" onClick={() => add("wishlist")}>
                  ⭐ Gidilecek yer olarak ekle
                </button>
              ) : (
                <>
                  <button type="button" className="msc-pin visited" onClick={() => add("visited")}>
                    📍 Gittim
                  </button>
                  <button type="button" className="msc-pin wishlist" onClick={() => add("wishlist")}>
                    ⭐ Gitmek istiyorum
                  </button>
                </>
              )}
            </div>
            <button type="button" className="link pin-confirm-cancel" onClick={() => setPending(null)}>
              Vazgeç
            </button>
          </div>
        )}
        {photoOpen && (
          <PhotoPinsModal
            existing={tripFilter ? pins.filter((p) => p.tripId === tripFilter) : pins}
            tripId={tripFilter ?? undefined}
            photoOwner={newPhotoOwner}
            onAdd={onAddMany}
            onClose={() => setPhotoOpen(false)}
          />
        )}
        {/* İlk pinlerden sonra ipucu yer kaplamasın. */}
        {pins.length > 0 && pins.length < 3 && (
          <p className="hint">İpucu: Haritanın üstündeki arama kutusunu da kullanabilir ya da haritada bir yere dokunup çıkan karttan pin ekleyebilirsin.</p>
        )}
      </div>

      {pins.length > 0 && (
        <div className="list-tools">
          {pins.length > 5 ? (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              placeholder="Pinlerimde ara"
              aria-label="Pinlerimde ara"
            />
          ) : (
            <strong className="list-count">{shown.length} pin</strong>
          )}
          <button
            type="button"
            className={`tools-btn${toolsOpen ? " on" : ""}`}
            aria-expanded={toolsOpen}
            aria-controls="pin-tools"
            onClick={() => setToolsOpen((o) => !o)}
          >
            Süz ve sırala
            {activeFilters.length > 0 && <span className="tools-count" aria-label={`${activeFilters.length} süzgeç açık`}>{activeFilters.length}</span>}
          </button>
        </div>
      )}

      {/* Menü kapalıyken de listenin neden kısaldığı görünsün; dokununca o süzgeç kalkar. */}
      {!toolsOpen && activeFilters.length > 0 && (
        <div className="active-filters" role="group" aria-label="Açık süzgeçler">
          {activeFilters.map((a) => (
            <button key={a.key} type="button" className="chip" onClick={a.clear} aria-label={`${a.label} süzgecini kaldır`}>
              {a.label} <span aria-hidden>✕</span>
            </button>
          ))}
        </div>
      )}

      {toolsOpen && pins.length > 0 && (
        <div className="pin-tools" id="pin-tools">
          <div className="filter">
            {(["all", "visited", "wishlist"] as Filter[]).map((f) => (
              <button key={f} type="button" className={filter === f ? "on" : ""} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {FILTER_LABELS[f]}
                <small className="filter-count">{f === "all" ? stats.all : stats[f]}</small>
              </button>
            ))}
          </div>

          {[...usedCategories.keys()].some((k) => k !== "none") && (
            <div className="category-filter" role="group" aria-label="Kategoriye göre süz">
              <button type="button" className={`chip${categoryFilter.length === 0 ? " on" : ""}`} onClick={() => onCategoryFilter([])}>
                Tüm türler
              </button>
              {PIN_CATEGORIES.filter((c) => usedCategories.has(c.id)).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip${categoryFilter.includes(c.id) ? " on" : ""}`}
                  aria-pressed={categoryFilter.includes(c.id)}
                  onClick={() => toggleCategory(c.id)}
                >
                  {c.emoji} {c.label} <small>{usedCategories.get(c.id)}</small>
                </button>
              ))}
              {usedCategories.has("none") && (
                <button
                  type="button"
                  className={`chip${categoryFilter.includes("none") ? " on" : ""}`}
                  aria-pressed={categoryFilter.includes("none")}
                  onClick={() => toggleCategory("none")}
                >
                  Kategorisiz <small>{usedCategories.get("none")}</small>
                </button>
              )}
            </div>
          )}

          {trips.length > 0 && (
            <label className="trip-filter">
              <span>Seyahat</span>
              <select value={tripFilter ?? ""} onChange={(e) => onTripFilter(e.target.value || null)}>
                <option value="">Tüm pinler</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {tripIcon(t)}
                    {t.title || "Adsız seyahat"}
                  </option>
                ))}
              </select>
            </label>
          )}

          {!near && <SortSelect value={sortBy} onChange={setSortBy} options={["date", "added", "name", "score"]} />}

          <div className="near-row">
            {pins.length > 1 && (
              <button type="button" className={`chip${near ? " on" : ""}`} aria-pressed={!!near} disabled={nearState === "asking"} onClick={toggleNear}>
                🧭 {nearState === "asking" ? "Konumun alınıyor…" : "Yakınımdakiler"}
              </button>
            )}
            {shown.length > 1 && !picked && (
              <button
                type="button"
                className="chip"
                onClick={() => {
                  onSelect(null);
                  setPicked(new Set());
                  setToolsOpen(false);
                }}
              >
                Birden çok pin seç
              </button>
            )}
            {nearState === "error" && <small className="error">Konumun alınamadı. Tarayıcıda konum iznini kontrol et.</small>}
          </div>
        </div>
      )}

      {picked && (
        <div className="pick-bar" role="group" aria-label="Toplu düzenleme">
          <div className="pick-head">
            <strong>{pickedIds.length} pin seçili</strong>
            <button
              type="button"
              className="link"
              onClick={() => setPicked(pickedIds.length === shown.length ? new Set() : new Set(shown.map((p) => p.id)))}
            >
              {pickedIds.length === shown.length ? "Seçimi kaldır" : "Hepsini seç"}
            </button>
            <button type="button" className="link" onClick={() => setPicked(null)}>
              Bitti
            </button>
          </div>
          <div className="pick-actions">
            {ownTrips.length > 0 && !sharedTripIds.has(tripFilter ?? "") && (
              <select
                value=""
                disabled={!pickedIds.length}
                aria-label="Seçilenleri seyahate bağla"
                onChange={(e) => {
                  onLinkMany(pickedIds, e.target.value === "none" ? undefined : e.target.value);
                  setPicked(null);
                }}
              >
                <option value="" disabled>
                  Seyahate bağla…
                </option>
                {ownTrips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {tripIcon(t)}
                    {t.title || "Adsız seyahat"}
                  </option>
                ))}
                <option value="none">Seyahatten çıkar</option>
              </select>
            )}
            <button
              type="button"
              className="danger"
              disabled={!pickedIds.length}
              onClick={() => {
                const what = `${pickedIds.length} pin${pickedPhotos ? ` ve ${pickedPhotos} fotoğraf` : ""}`;
                if (!window.confirm(`${what} silinsin mi?`)) return;
                onDeleteMany(pickedIds);
                setPicked(null);
              }}
            >
              Sil
            </button>
          </div>
        </div>
      )}

      {pins.length === 0 ? (
        !pending && (
          <div className="starter">
            <strong>İlk pinini ekle</strong>
            <p>Yukarıdan bir yer ara, haritada bir yere dokun ya da buradan başla:</p>
            <div className="chips">
              {STARTER_PLACES.map((r) => (
                <button key={r.name} type="button" className="chip" onClick={() => setPending(r)}>
                  <Flag code={r.countryCode!} /> {r.name}
                </button>
              ))}
            </div>
          </div>
        )
      ) : shown.length === 0 ? (
        <p className="empty">
          {q ? (
            <>
              &quot;{query.trim()}&quot; ile eşleşen pin yok.{" "}
              <button type="button" className="link" onClick={() => setQuery("")}>
                Aramayı temizle
              </button>
            </>
          ) : categoryFilter.length > 0 ? (
            "Bu türde pin yok. Süzgeci değiştir."
          ) : filter !== "all" ? (
            filter === "visited" ? "Henüz gezdiğin yer yok." : "Henüz gidilecek yer eklemedin."
          ) : (
            "Bu seyahate bağlı pin yok. Yukarıdan bir yer arayıp ekle."
          )}
        </p>
      ) : (
        <ul className="pin-list" ref={listRef}>
          {shown.map((p) => (
            <li key={p.id} className={p.id === selectedId ? "selected" : ""}>
              <button type="button" className="pin-row"
                aria-pressed={picked ? picked.has(p.id) : undefined}
                onClick={() => (picked ? togglePick(p.id) : onSelect(p.id === selectedId ? null : p.id))}
              >
                {picked && <span className={`pick-box${picked.has(p.id) ? " on" : ""}`}>{picked.has(p.id) ? "✓" : ""}</span>}
                <span className={`pin-badge ${p.status}`} title={p.status === "visited" ? "Gittim" : "Gitmek istiyorum"}>
                  {p.category ? CATEGORY_BY_ID.get(p.category)?.emoji : <span className={`dot ${p.status}`} />}
                </span>
                <span className="pin-name">
                  <span className="pin-title">
                    {p.name}
                    {p.nameEn && <small className="name-en"> ({p.nameEn})</small>}
                  </span>
                  {p.country && (
                    <small className="pin-country">
                      {p.countryCode && <Flag code={p.countryCode} />} {p.country}
                    </small>
                  )}
                </span>
                <PinScoreBadge pin={p} />
                {near && <small className="pin-km">{formatKm(haversineKm(near, p))}</small>}
                {!near && (() => {
                  const d = pinDate(p, tripsById);
                  if (!d) return null;
                  const text = new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
                  return p.visitedOn ? (
                    <small className="muted pin-date">{text}</small>
                  ) : (
                    <small className="muted pin-date derived" title="Pinin tarihi yok; bağlı olduğu seyahatin tarihi">
                      ~{text}
                    </small>
                  );
                })()}
              </button>
              {p.id === selectedId && !picked && (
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
                      <option value="visited" disabled={p.status !== "visited" && isPlannedTrip(tripsById.get(p.tripId ?? ""))}>
                        Gittim
                      </option>
                      <option value="wishlist">Gitmek istiyorum</option>
                    </select>
                    {p.status === "wishlist" && isPlannedTrip(tripsById.get(p.tripId ?? "")) && (
                      <small className="muted">Seyahat bitince kendiliğinden &quot;Gittim&quot; olur.</small>
                    )}
                  </label>
                  <PinScore pin={p} onUpdate={(patch) => onUpdate(p.id, patch)} />
                  <div className="field">
                    <span className="label">Tür</span>
                    <div className="chips cat-chips">
                      {PIN_CATEGORIES.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`chip${p.category === c.id ? " on" : ""}`}
                          onClick={() => onUpdate(p.id, { category: p.category === c.id ? undefined : c.id })}
                        >
                          {c.emoji} {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {p.status === "visited" && p.category !== "city" && (
                    <label>
                      Şehir
                      <input
                        value={p.city ?? ""}
                        placeholder={cityOf(p) ?? "Bulunduğu şehir"}
                        onChange={(e) => onUpdate(p.id, { city: e.target.value || undefined })}
                      />
                    </label>
                  )}
                  {p.status === "visited" && (
                    <label>
                      Tarih
                      <DateInput value={p.visitedOn} onCommit={(v) => onUpdate(p.id, { visitedOn: v })} />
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
                              {tripIcon(t)}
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
                  <button type="button" className="small pin-move-btn" onClick={() => onMove(p.id)}>
                    📍 Haritada yerini değiştir
                  </button>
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

function tripIcon(t: Trip) {
  const s = tripStatus(t);
  return s === "dream" ? "✨ " : s === "upcoming" ? "🗓️ " : s === "ongoing" ? "🟢 " : "";
}
