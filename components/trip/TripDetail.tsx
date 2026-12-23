"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { tripRoute } from "@/lib/route";
import { formatRange, tripDays } from "@/lib/tripView";
import type { Rates } from "@/lib/money";
import type { TripPerson } from "@/lib/sharing";
import type { HomePlace, Pin, Trip } from "@/lib/types";
import TripBudget from "./TripBudget";
import TripChecklist from "./TripChecklist";
import TripCrew from "./TripCrew";
import TripDocs from "./TripDocs";
import TripPolls from "./TripPolls";
import TripReminders from "./TripReminders";
import TripRoute from "./TripRoute";
import TripShare from "./TripShare";
import TripTimeline from "./TripTimeline";
import TripTips from "./TripTips";
import TripWeather from "./TripWeather";

// Hikâye çizimi yalnızca Paylaş sekmesinde gerekir; ayrı parçada yüklenir.
const TripStory = dynamic(() => import("../share/TripStory"), { ssr: false });

export type Section = "info" | "crew" | "polls" | "journal" | "route" | "tips" | "weather" | "budget" | "list" | "docs" | "reminders" | "share";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "info", label: "Bilgi" },
  { id: "crew", label: "Ekip" },
  { id: "polls", label: "Anket" },
  { id: "journal", label: "Günlük" },
  { id: "route", label: "Rota" },
  { id: "tips", label: "İpuçları" },
  { id: "weather", label: "Hava" },
  { id: "budget", label: "Bütçe" },
  { id: "list", label: "Liste" },
  { id: "docs", label: "Belgeler" },
  { id: "reminders", label: "Hatırlat" },
  { id: "share", label: "Paylaş" },
];

/** Yalnızca planlanan (hayal ve yaklaşan) seyahatlerde gösterilen bölümler; Gittiklerim'de görünmez. */
export const PLAN_ONLY = new Set<Section>(["polls", "weather", "budget", "list", "docs", "reminders"]);

interface Props {
  trip: Trip;
  /** Seyahatin pinleri, rota sırasıyla. */
  ordered: Pin[];
  /** Henüz gidilmemiş (hayal ya da planlanan) seyahat. */
  future: boolean;
  section: Section;
  onSection: (s: Section) => void;
  /** "Bilgi" bölümünün içeriği (bkz. TripInfo). */
  info: ReactNode;
  /** Seyahat başkasınca paylaşıldıysa sahibinin adı. */
  sharedBy?: string;
  /** Ortak seyahatlerin sahipleri: trip id → kullanıcı id. */
  sharedOwners?: Map<string, string>;
  /** Giriş yapan kullanıcı (yoksa paylaşım kapalı). */
  owner: { id: string; name: string } | null;
  people: TripPerson[];
  onCrewChanged: () => void;
  home: HomePlace | null;
  spokenLanguages?: string[];
  homeCountry?: string;
  rates: { rates: Rates; date: string } | null;
  displayCurrency: string;
  onDisplayCurrency: (c: string) => void;
  onUpdate: (patch: Partial<Trip>) => void;
  onSelectPin: (id: string) => void;
}

/** Açık seyahatin bölüm sekmeleri ve seçili bölüm. */
export default function TripDetail({
  trip: t,
  ordered,
  future,
  section,
  onSection: setSection,
  info,
  sharedBy,
  sharedOwners,
  owner,
  people,
  onCrewChanged,
  home,
  spokenLanguages,
  homeCountry,
  rates,
  displayCurrency,
  onDisplayCurrency,
  onUpdate,
  onSelectPin,
}: Props) {
  return (
    <div className="pin-edit">
      <div className="trip-sections" role="tablist" aria-label="Seyahat bölümleri">
        {SECTIONS.filter((x) => ((x.id !== "crew" && x.id !== "polls") || owner) && (future || !PLAN_ONLY.has(x.id))).map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={section === x.id}
            className={section === x.id ? "on" : ""}
            onClick={() => setSection(x.id)}
          >
            {x.label}
          </button>
        ))}
      </div>

      {section === "info" && info}
      {section === "journal" && <TripTimeline trip={t} pins={ordered} onSelectPin={onSelectPin} />}
      {section === "route" && (
        <TripRoute trip={t} pins={ordered} home={home} onUpdate={onUpdate} onSelectPin={onSelectPin} />
      )}
      {section === "weather" && future && <TripWeather trip={t} pins={ordered} onUpdate={onUpdate} />}
      {section === "docs" && future && (
        <TripDocs
          trip={t}
          ownerId={owner ? (sharedBy ? (sharedOwners?.get(t.id) ?? null) : owner.id) : null}
          onUpdate={onUpdate}
        />
      )}
      {section === "reminders" && future && <TripReminders trip={t} onUpdate={onUpdate} />}
      {section === "budget" && future && (
        <TripBudget
          trip={t}
          me={owner}
          owner={owner ? (sharedBy ? { id: sharedOwners?.get(t.id) ?? "owner", name: sharedBy } : owner) : null}
          onUpdate={onUpdate}
          rates={rates}
          displayCurrency={displayCurrency}
          onDisplayCurrency={onDisplayCurrency}
        />
      )}
      {section === "list" && future && (
        <TripChecklist
          trip={t}
          onUpdate={onUpdate}
          people={people}
          me={owner}
          docOwnerId={owner ? (sharedBy ? (sharedOwners?.get(t.id) ?? null) : owner.id) : null}
        />
      )}
      {section === "crew" && owner && (
        <TripCrew
          trip={t}
          people={people}
          meId={owner.id}
          isOwner={!sharedBy}
          ownerId={sharedBy ? (sharedOwners?.get(t.id) ?? "") : owner.id}
          onChanged={onCrewChanged}
          onOpenShare={() => setSection("share")}
        />
      )}
      {section === "polls" && future && owner && (sharedBy ? sharedOwners?.get(t.id) : owner.id) && (
        <TripPolls
          trip={t}
          onUpdate={onUpdate}
          me={owner}
          ownerId={(sharedBy ? sharedOwners?.get(t.id) : owner.id)!}
          people={people}
        />
      )}
      {section === "tips" && <TripTips pins={ordered} spokenLanguages={spokenLanguages} homeCountry={homeCountry} />}
      {section === "share" && (
        <div className="share">
          <TripStory title={t.title} dateText={formatRange(t)} days={tripDays(t)} km={tripRoute(t, ordered, home).km} pins={ordered} />
          {!owner ? (
            <p className="notice">Bağlantıyla paylaşmak ya da birlikte düzenlemeye davet etmek için giriş yap.</p>
          ) : sharedBy ? (
            <p className="notice">
              Bu seyahat {sharedBy} tarafından seninle paylaşıldı. Yer, not, fotoğraf, bütçe ve listeyi birlikte düzenleyebilirsiniz;
              paylaşım ayarlarını seyahatin sahibi yönetir.
            </p>
          ) : (
            <TripShare trip={t} ownerId={owner.id} ownerName={owner.name} />
          )}
        </div>
      )}
    </div>
  );
}
