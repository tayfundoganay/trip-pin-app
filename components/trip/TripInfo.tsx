"use client";

import type { GeoResult } from "@/lib/geocode";
import type { TripStatus } from "@/lib/tripStatus";
import { formatRange } from "@/lib/tripView";
import type { Pin, Trip } from "@/lib/types";
import PlaceSearch from "../PlaceSearch";
import TripPrep from "./TripPrep";
import TripStopList from "./TripStopList";

interface Props {
  trip: Trip;
  /** Seyahate bağlı pinler (sırasız) ve rota sırasıyla. */
  tripPins: Pin[];
  ordered: Pin[];
  /** Bu seyahate bağlanabilecek pinler. */
  unlinked: Pin[];
  /** Pin bağlarken başka seyahatin adını göstermek için. */
  tripTitle: Map<string, string>;
  status: TripStatus;
  today: string;
  dream: boolean;
  future: boolean;
  /** Seyahat başkasınca paylaşıldıysa sahibinin adı. */
  sharedBy?: string;
  meId?: string;
  /** "Planla, tarih ver" formu ve pin seçimi; seyahat değişince TripsPanel sıfırlar. */
  planning: boolean;
  onPlanning: (v: boolean) => void;
  planStart: string;
  onPlanStart: (v: string) => void;
  planEnd: string;
  onPlanEnd: (v: string) => void;
  linkPick: string;
  onLinkPick: (v: string) => void;
  onUpdate: (patch: Partial<Trip>) => void;
  onUpdatePin: (pinId: string, patch: Partial<Pin>) => void;
  onSelectPin: (id: string) => void;
  onLinkPin: (pinId: string, tripId: string | undefined) => void;
  /** Aramadan seçilen yeri (henüz pini olmasa da) seyahate durak olarak ekler. */
  onAddPlace: (r: GeoResult) => void;
  onMarkVisited: () => void;
  onPlan: (startDate: string, endDate?: string) => void;
  onComplete: () => void;
  onLeave: () => void;
  onDelete: () => void;
  /** Başlık, tarih ve notları açılır pencerede düzenler. */
  onEdit: () => void;
}

/** Açık seyahatin "Bilgi" bölümü: başlık, tarihler, notlar, bağlı yerler ve seyahat düğmeleri. */
export default function TripInfo({
  trip: t,
  tripPins,
  ordered,
  unlinked,
  tripTitle,
  status,
  today,
  dream,
  future,
  sharedBy,
  meId,
  planning,
  onPlanning: setPlanning,
  planStart,
  onPlanStart: setPlanStart,
  planEnd,
  onPlanEnd: setPlanEnd,
  linkPick,
  onLinkPick: setLinkPick,
  onUpdate,
  onUpdatePin,
  onSelectPin,
  onLinkPin,
  onAddPlace,
  onMarkVisited,
  onPlan,
  onComplete,
  onLeave,
  onDelete,
  onEdit,
}: Props) {
  const wishLeft = status === "done" ? tripPins.filter((p) => p.status === "wishlist").length : 0;
  return (
    <>
      <p className="notice">Haritada yalnızca bu seyahatin yerleri gösteriliyor.</p>
      {(status === "upcoming" || status === "ongoing") && <TripPrep trip={t} placeCount={tripPins.length} meId={meId} />}
      {wishLeft > 0 && (
        <button type="button" className="primary complete" onClick={onMarkVisited}>
          ✓ Bağlı {wishLeft} yeri &quot;Gittim&quot; olarak işaretle
        </button>
      )}
      {dream && !sharedBy && !planning && (
        <button
          type="button"
          className="primary"
          onClick={() => {
            setPlanStart(t.startDate && t.startDate > today ? t.startDate : "");
            setPlanEnd(t.endDate && t.endDate > today ? t.endDate : "");
            setPlanning(true);
          }}
        >
          📅 Planla, tarih ver
        </button>
      )}
      {dream && !sharedBy && planning && (
        <div className="plan-move">
          <div className="row2">
            <label>
              Başlangıç
              <input type="date" value={planStart} min={today} onChange={(e) => setPlanStart(e.target.value)} />
            </label>
            <label>
              Bitiş
              <input type="date" value={planEnd} min={planStart || today} onChange={(e) => setPlanEnd(e.target.value)} />
            </label>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="primary"
              disabled={!planStart}
              onClick={() => {
                onPlan(planStart, planEnd && planEnd >= planStart ? planEnd : undefined);
                setPlanning(false);
              }}
            >
              Yaklaşan seyahatlere taşı
            </button>
            <button type="button" className="small" onClick={() => setPlanning(false)}>
              Vazgeç
            </button>
          </div>
        </div>
      )}
      {dream && !sharedBy && !planning && (
        <button
          type="button"
          className="primary complete"
          onClick={() => {
            const ok = window.confirm(
              `"${t.title}" gerçekleşmiş seyahatlerine taşınsın mı? Bağlı ${tripPins.length} yer "Gittim" olarak işaretlenir.`,
            );
            if (ok) onComplete();
          }}
        >
          ✓ Bu seyahate gittim
        </button>
      )}
      <div className="trip-summary">
        <div className="trip-summary-head">
          <div>
            <strong>{t.title || "Adsız seyahat"}</strong>
            <div className="muted">
              <small>{t.startDate || t.endDate ? formatRange(t) : "Tarih belli değil"}</small>
            </div>
          </div>
          <button type="button" className="small" onClick={onEdit}>
            ✏️ Düzenle
          </button>
        </div>
        {t.notes?.trim() ? (
          <p className="trip-summary-notes">{t.notes}</p>
        ) : (
          <button type="button" className="link muted" onClick={onEdit}>
            {future && status !== "ongoing" ? "+ Plan ve not ekle" : "+ Seyahat günlüğü yaz"}
          </button>
        )}
      </div>

      <div className="trip-pins">
        <span className="label">
          {future ? "Gidilecek yerler" : "Gidilen yerler"} ({tripPins.length})
        </span>
        {status === "upcoming" && (
          <small className="muted">
            Henüz gitmediğin için yerler &quot;gidilecek&quot; olarak eklenir. Seyahat bitince kendiliğinden
            &quot;Gittim&quot; pinlerine geçer; ilk kez gittiğin yerler haritana yeni iz olarak düşer.
          </small>
        )}
        {tripPins.length === 0 && (
          <small className="muted">
            Aşağıdaki aramadan gideceğin şehri ya da yeri bul{unlinked.length > 0 ? ", mevcut bir pini bağla" : ""} ya da haritada bir
            yere dokunup çıkan karttan ekle.
          </small>
        )}
        {ordered.length > 1 && (t.startDate || t.endDate) && (
          <small className="muted">
            Her yere hangi gün vardığını seç; bir sonraki yere geçene kadar orada kalmış sayılırsın. Kalmadan gidip
            döndüğün yerleri &quot;Günübirlik&quot; yap, sırayı ⠿ ile sürükleyerek değiştir.
          </small>
        )}
        <TripStopList
          trip={t}
          pins={ordered}
          canUnlink={!sharedBy}
          onUpdate={onUpdate}
          onUpdatePin={onUpdatePin}
          onSelectPin={onSelectPin}
          onUnlink={(id) => onLinkPin(id, undefined)}
        />
        <div className="trip-add-place">
          <PlaceSearch
            placeholder={future ? "+ Gidilecek yer ara ve ekle…" : "+ Gidilen yer ara ve ekle…"}
            onSelect={onAddPlace}
          />
        </div>
        {unlinked.length > 0 && (
          <div className="link-pin">
            <select value={linkPick} onChange={(e) => setLinkPick(e.target.value)}>
              <option value="">Mevcut bir pini bağla…</option>
              {unlinked.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.country ? ` (${p.country})` : ""}
                  {p.tripId
                    ? ` · ${tripTitle.get(p.tripId) ?? "başka seyahat"}, kopyası eklenir`
                    : (status === "upcoming" || dream) && p.status === "visited"
                      ? " · gittin, gidilecek kopyası eklenir"
                      : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="small"
              disabled={!linkPick}
              onClick={() => {
                onLinkPin(linkPick, t.id);
                setLinkPick("");
              }}
            >
              Bağla
            </button>
          </div>
        )}
      </div>

      {sharedBy ? (
        <button
          type="button"
          className="danger"
          onClick={() => window.confirm(`"${t.title}" seyahatinden ayrılmak istiyor musun?`) && onLeave()}
        >
          Seyahatten ayrıl
        </button>
      ) : (
        <button type="button" className="danger" onClick={onDelete}>
          Seyahati sil
        </button>
      )}
    </>
  );
}
