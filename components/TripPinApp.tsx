"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { reverseGeocode, type GeoResult } from "@/lib/geocode";
import { newId, useLocalStorage } from "@/lib/storage";
import { downloadAllJson, downloadPinsCsv } from "@/lib/exportData";
import { useOnline } from "@/lib/pwa";
import { isMobileLayout, useMobileLayout, useSheetDrag, useSheetKeyboard } from "@/lib/mobileSheet";
import { useTheme } from "@/lib/theme";
import { useProfile, type DreamPlace } from "@/lib/profile";
import type { ReadyTrip } from "@/lib/readyTrips";
import { useRates } from "@/lib/money";
import { removePhotos } from "@/lib/photos";
import { removeDocs } from "@/lib/docs";
import { useDueReminders } from "@/lib/reminders";
import { logActivity } from "@/lib/social";
import { cleanupTripSharing, useUrlParam } from "@/lib/sharing";
import { visitedCountryCodes } from "@/lib/stats";
import { missingById } from "@/lib/importPins";
import { useSuggestions, type PlaceSuggestion } from "@/lib/suggestions";
import { usePinCities } from "@/lib/pinCity";
import { findDuplicatePin } from "@/lib/duplicatePin";
import { isDoneTrip, todayStr } from "@/lib/tripStatus";
import { completeDueTrips, finishedNotice, isPlannedTrip } from "@/lib/tripComplete";
import { addPlaceIn, dreamTripRecords, linkPinIn, newTripFor, readyTripRecords, tripRouteLine } from "@/lib/tripActions";
import { useRoadRoutes } from "@/lib/roadRoute";
import { viewOf, type TripView } from "@/lib/tripView";
import { countryBounds } from "@/lib/countryBounds";
import type { Pin, PinStatus, Trip, TripPlan } from "@/lib/types";
import LayerControl from "./LayerControl";
import PinCard from "./PinCard";
import MapSearch from "./MapSearch";
import SidebarResizer, { SIDEBAR_DEFAULT } from "./SidebarResizer";
import { DEFAULT_LAYERS, type FocusTarget, type MapLayers, type MapTap } from "@/lib/mapConfig";
import PinsPanel from "./PinsPanel";
import { deleteAccount } from "@/lib/account";
import type { FriendOnMap } from "./FriendsPanel";
import { useDuelInvite } from "./games/duelInvite";
import TripsPanel from "./TripsPanel";
import AppHeader, { type Tab } from "./app/AppHeader";
import AppBanners from "./app/AppBanners";
import { useAppData } from "./app/useAppData";
import { useJoinInvite } from "./app/useJoinInvite";
import { useProfileSync } from "./app/useProfileSync";
import { useReadyPersonal } from "./app/useReadyPersonal";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="map map-loading">Harita yükleniyor…</div>,
});

// İlk açılışta görünmeyen sekmeler ayrı parçalarda; sekme ilk açıldığında yüklenir.
const panelLoading = () => <p className="muted panel-loading">Yükleniyor…</p>;
const StatsPanel = dynamic(() => import("./StatsPanel"), { ssr: false, loading: panelLoading });
const FriendsPanel = dynamic(() => import("./FriendsPanel"), { ssr: false, loading: panelLoading });
const PlanPanel = dynamic(() => import("./PlanPanel"), { ssr: false, loading: panelLoading });
const GamesPanel = dynamic(() => import("./games/GamesPanel"), { ssr: false, loading: panelLoading });
const SuggestPlaceModal = dynamic(() => import("./SuggestPlaceModal"), { ssr: false });
const ImportModal = dynamic(() => import("./ImportModal"), { ssr: false });
const ProfilePanel = dynamic(() => import("./ProfilePanel"), { ssr: false, loading: panelLoading });

export interface AppUser {
  id: string;
  email: string;
  /** Oyunlarda görünen ad. */
  displayName?: string;
}

interface Props {
  /** Giriş yapmış kullanıcı; null ise veriler yalnızca bu tarayıcıda tutulur. */
  user: AppUser | null;
  onSignOut?: () => void;
}

export default function TripPinApp({ user, onSignOut }: Props) {
  const online = useOnline();
  const data = useAppData(user?.id ?? null, online);
  const { pins, setPins, trips, setTrips, savedPlans, setSavedPlans, shared, sharedTripIds, allTrips, allPins } = data;
  const sharedNames = shared.ownerNames;
  const [layers, setLayers] = useLocalStorage<MapLayers>("tripPin.mapLayers.v1", DEFAULT_LAYERS);
  const [sidebarWidth, setSidebarWidth] = useLocalStorage<number>("tripPin.sidebarWidth.v1", SIDEBAR_DEFAULT);
  const [displayCurrency, setDisplayCurrency] = useLocalStorage<string>("tripPin.displayCurrency.v1", "TRY");
  const rates = useRates();
  const theme = useTheme();
  const [searchHit, setSearchHit] = useState<GeoResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("pins");
  // Düello davet bağlantısı (?duel=KOD) ile açıldıysa Oyunlar sekmesine geç.
  const [inviteCode, clearInvite] = useDuelInvite();
  useEffect(() => {
    if (inviteCode) setTab("games");
  }, [inviteCode]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const suggestions = useSuggestions(user?.id ?? null, online);
  const [suggestPin, setSuggestPin] = useState<Pin | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  /** Haritada yeri değiştirilen pin; "Kaydet" denene kadar pin değişmez. */
  const [moving, setMoving] = useState<{ id: string; lat: number; lng: number } | null>(null);
  /** Haritada dokunulan pinin kartı. */
  const [cardPinId, setCardPinId] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState<TripPlan | null>(null);
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  const sheetRef = useRef<HTMLElement>(null);
  const mobile = useMobileLayout();
  // Yeni sekme en üstten açılır; önceki sekmenin kaydırma konumu taşınmaz.
  useEffect(() => {
    sheetRef.current?.scrollTo(0, 0);
  }, [tab]);
  const typing = useSheetKeyboard(sheetRef);
  // Mobilde panel tutamaktan sürüklenir: kapalı (harita tam), açık ya da tam ekran.
  const [sheetFull, setSheetFull] = useState(false);
  const sheetDrag = useSheetDrag(
    sheetRef,
    (s) => {
      setSheetOpen(s !== "closed");
      setSheetFull(s === "full");
    },
    tab === "games" ? 0.86 : 0.62,
  );
  /** Seçili seyahat: haritada ve pin listesinde yalnızca onun pinleri gösterilir. */
  const [tripFilter, setTripFilterState] = useState<string | null>(null);
  /** Değişince harita pinlere sığar; 1 ilk açılıştır (animasyonsuz). */
  const [fitKey, setFitKey] = useState(0);
  const [tripView, setTripView] = useState<TripView>("done");
  const [readyPreviewId, setReadyPreviewId] = useState<string | null>(null);
  // Profil ve kişisel öneriler (bkz. useReadyPersonal).
  const profileStore = useProfile(user?.id ?? null);
  const profile = profileStore.profile;
  const home = profile.homePlace ?? null;
  const displayName = (user ? user.displayName : profileStore.localName) || (user ? user.email.split("@")[0] : "");
  const { history, recommendations, readyPersonal, readyPreview } = useReadyPersonal(profile, pins, trips, readyPreviewId, () =>
    setTab("profile"),
  );
  const activeTrip = allTrips.find((t) => t.id === tripFilter) ?? null;
  const tripId = activeTrip?.id;
  const isSharedTrip = (id?: string) => !!id && sharedTripIds.has(id);
  /** Pin bir ortak seyahate aitse onun listesine, değilse kendi listeme yaz. */
  const setPinsOf = (tid?: string) => (isSharedTrip(tid) ? shared.setPins : setPins);

  const setTripFilter = (id: string | null) => {
    setTripFilterState(id);
    const t = allTrips.find((x) => x.id === id);
    if (t) setTripView(viewOf(t));
    if (id && allPins.some((p) => p.tripId === id)) setFitKey(Date.now());
  };

  const cardPin = cardPinId ? (allPins.find((p) => p.id === cardPinId) ?? null) : null;
  const closeCard = useCallback(() => setCardPinId(null), []);

  const visiblePins = useMemo(() => (tripId ? allPins.filter((p) => p.tripId === tripId) : pins), [allPins, pins, tripId]);
  const visitedCountries = useMemo(() => [...visitedCountryCodes(pins)], [pins]);
  const wishCountries = useMemo(
    () => [...new Set(pins.filter((p) => p.status === "wishlist" && p.countryCode).map((p) => p.countryCode!))],
    [pins],
  );

  // İstatistikler için pinler, bulundukları şehirle birlikte (bkz. lib/pinCity.ts).
  const { pins: cityPins, ready: citiesReady } = usePinCities(pins);
  const cityById = useMemo(() => new Map(cityPins.map((p) => [p.id, p.city])), [cityPins]);

  const snapshot = useProfileSync({
    userId: user?.id ?? null,
    displayName,
    profile,
    pins: cityPins,
    visitedCountries,
    wishCountries,
    ready: data.pinsLoaded && profileStore.loaded && citiesReady && online,
  });

  // Akış: yeni ülke ilk kez gezildiğinde ayrı kayıt.
  const visitedRef = useRef<Set<string>>(new Set());
  visitedRef.current = new Set(visitedCountries);
  const logPin = useCallback(
    (name: string, status: PinStatus, cc?: string, country?: string) => {
      if (!user || !name || name === "Yeni yer") return;
      const isNew = status === "visited" && !!cc && !visitedRef.current.has(cc);
      logActivity(isNew ? "country_new" : status === "visited" ? "pin_visited" : "pin_wish", { name, cc, country });
    },
    [user],
  );

  const [friendOnMap, setFriendOnMap] = useState<FriendOnMap | null>(null);
  const [friendCode, clearFriendCode] = useUrlParam("friend");
  useEffect(() => {
    if (friendCode && user) setTab("friends");
  }, [friendCode, user]);

  const dueReminders = useDueReminders(allTrips);
  const dismissReminders = (ids: string[]) => {
    for (const t of allTrips) {
      if (!t.reminders?.some((r) => ids.includes(r.id))) continue;
      updateTrip(t.id, { reminders: t.reminders.map((r) => (ids.includes(r.id) ? { ...r, done: true } : r)) });
    }
  };

  // Açık seyahatin rota çizgisi ve durak numaraları.
  const { route: straightRoute, routeOrder, legs: routeLegs } = useMemo(() => {
    if (!activeTrip || (tab !== "trips" && tab !== "pins") || (tab === "trips" && tripView === "ready"))
      return { route: null, routeOrder: undefined, legs: [] };
    return tripRouteLine(activeTrip, allPins, home);
  }, [activeTrip, allPins, tab, tripView, home]);
  // Araba ve yürüyüş bacakları gerçek yol üzerinden çizilir (E1, servis açıksa ve giriş yapılmışsa).
  const roadFor = useRoadRoutes(routeLegs);
  const route = useMemo(
    () => straightRoute && { ...straightRoute, paths: routeLegs.map((l) => roadFor(l)?.coords ?? null) },
    [straightRoute, routeLegs, roadFor],
  );

  // Birlikte düzenleme daveti (?join=...): giriş yapınca seyahate katıl.
  useJoinInvite(
    !!user,
    shared.reload,
    (id) => {
      setTab("trips");
      setTripFilterState(id);
    },
    setNotice,
  );
  // Katılınan ortak seyahat yüklenince doğru görünüme geç.
  useEffect(() => {
    const t = shared.trips.find((x) => x.id === tripFilter);
    if (t) setTripView(viewOf(t));
  }, [shared.trips, tripFilter]);

  // Açık seyahatin tarihi değişip başka sekmeye düşerse (ör. ileri tarih girildi) o sekmeye geç.
  const activeView = activeTrip ? viewOf(activeTrip) : null;
  useEffect(() => {
    if (activeView) setTripView((v) => (v === "ready" ? v : activeView));
  }, [activeView]);

  // Yaklaşan seyahat bitince bağlı "gidilecek" yerleri kendiliğinden "Gittim" pinlerine geçer (bkz. lib/tripComplete.ts).
  // Ortak seyahatleri sahibinin uygulaması tamamlar; burada yalnızca kendi seyahatlerim ve pinlerim.
  const dataReady = data.dataReady;
  // İlk açılışta harita pinlerin olduğu yere gelsin; sonradan eklenen ilk pin haritayı oynatmaz.
  const firstFit = useRef(false);
  useEffect(() => {
    if (!dataReady || firstFit.current) return;
    firstFit.current = true;
    if (pins.length) setFitKey((k) => k || 1);
  }, [dataReady, pins]);

  useEffect(() => {
    if (!dataReady) return;
    const r = completeDueTrips(trips, pins);
    if (!r) return;
    const tripPatch = new Map(r.trips.filter((t, i) => t !== trips[i]).map((t) => [t.id, t]));
    setTrips((ts) => ts.map((t) => tripPatch.get(t.id) ?? t));
    const visitedIds = new Set(r.finished.flatMap((f) => f.added.map((p) => p.id)));
    if (visitedIds.size) setPins((ps) => ps.map((p) => (visitedIds.has(p.id) ? { ...p, status: "visited" } : p)));
    if (user) for (const f of r.finished) logActivity("trip_done", { title: f.trip.title });
    const msg = finishedNotice(r.finished);
    if (msg) setNotice(msg);
  }, [dataReady, trips, pins, setTrips, setPins, user]);

  const createTrip = (fields: Partial<Trip>) => {
    const trip = { ...newTripFor(tripView), ...fields };
    setTrips((ts) => [...ts, trip]);
    setTripFilterState(trip.id);
  };
  const updateTrip = (id: string, patch: Partial<Trip>) =>
    (isSharedTrip(id) ? shared.setTrips : setTrips)((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const deleteTrip = (id: string) => {
    if (isSharedTrip(id)) return;
    setTrips((ts) => ts.filter((t) => t.id !== id));
    setPins((ps) => ps.map((p) => (p.tripId === id ? { ...p, tripId: undefined } : p)));
    if (tripFilter === id) setTripFilterState(null);
    const docs = trips.find((t) => t.id === id)?.documents ?? [];
    if (docs.length) removeDocs(docs.map((d) => d.path)).catch(() => {});
    if (user) cleanupTripSharing(id, user.id).catch(() => {});
  };
  const leaveTrip = async (id: string) => {
    await shared.leave(id).catch(() => setNotice("Seyahatten ayrılınamadı, tekrar dene."));
    if (tripFilter === id) setTripFilterState(null);
  };
  const completeTrip = (id: string) => {
    const t = trips.find((x) => x.id === id);
    if (t) logActivity("trip_done", { title: t.title });
    // İleri tarihli hayal "gittim" denirse tarihleri silinir; aksi hâlde Yaklaşan'a düşerdi.
    const today = todayStr();
    const future = !!t && ((t.startDate ?? "") > today || (t.endDate ?? "") > today);
    setTrips((ts) =>
      ts.map((x) => (x.id === id ? { ...x, kind: undefined, ...(future ? { startDate: undefined, endDate: undefined } : {}) } : x)),
    );
    setPins((ps) => ps.map((p) => (p.tripId === id ? { ...p, status: "visited" } : p)));
    setTripView("done");
  };
  // Hayal seyahatine tarih verip Yaklaşan'a taşır; bağlı yerler "gitmek istiyorum" olarak kalır.
  const planTrip = (id: string, startDate: string, endDate?: string) => {
    const t = trips.find((x) => x.id === id);
    if (t && user) logActivity("trip_planned", { title: t.title });
    setTrips((ts) => ts.map((x) => (x.id === id ? { ...x, kind: undefined, startDate, endDate } : x)));
    setTripView(viewOf({ ...(t as Trip), kind: undefined, startDate, endDate }));
  };
  const markTripVisited = (id: string) =>
    setPinsOf(id)((ps) => ps.map((p) => (p.tripId === id && p.status === "wishlist" ? { ...p, status: "visited" } : p)));
  // Hazır rotayı hayal seyahati olarak ekler; durakları "gitmek istiyorum" pinleri olarak bağlar.
  const addReadyTrip = (rt: ReadyTrip, plan: TripPlan = rt.plan) => {
    const { trip, pins: stops } = readyTripRecords(rt, plan);
    const id = trip.id;
    setTrips((ts) => [...ts, trip]);
    setPins((ps) => [...ps, ...stops]);
    if (user) logActivity("trip_dream", { title: plan.title });
    setReadyPreviewId(null);
    setTripView("dream");
    setTripFilterState(id);
    setFitKey(Date.now());
  };
  // Profildeki hayalindeki yerden hayal seyahati: şehirse o şehir "gitmek istiyorum" pini olarak bağlanır.
  const createDreamTrip = (d: DreamPlace) => {
    const { trip, linkPins } = dreamTripRecords(d);
    setTrips((ts) => [...ts, trip]);
    if (linkPins) setPins(linkPins);
    if (user) logActivity("trip_dream", { title: trip.title });
    openTrip(trip.id, "dream");
  };
  const openTrip = (id: string, view?: TripView) => {
    const t = trips.find((x) => x.id === id);
    setTab("trips");
    setTripView(view ?? (t ? viewOf(t) : "dream"));
    setTripFilterState(id);
    setFitKey(Date.now());
  };
  /** Pini seyahate bağlar ya da seyahatten çıkarır (bkz. linkPinIn). */
  const linkPin = (pinId: string, tid: string | undefined) => setPins((ps) => linkPinIn(ps, pinId, tid, allTrips));

  const flyTo = (lat: number, lng: number, zoom?: number) => setFocus({ lat, lng, zoom, key: Date.now() });

  /** Seyahatin Bilgi bölümündeki aramadan seçilen yeri seyahate durak olarak ekler; Seyahatler sekmesinde kalınır. */
  const addPlaceToTrip = (r: GeoResult, tid: string) => {
    const t = allTrips.find((x) => x.id === tid);
    if (!t) return;
    const current = isSharedTrip(tid) ? shared.pins : pins;
    const res = addPlaceIn(current, r, t);
    if (res.added) {
      setPinsOf(tid)((ps) => (ps === current ? res.pins : addPlaceIn(ps, r, t).pins));
      const added = res.pins.find((p) => p.id === res.pinId);
      if (added) logPin(added.name, added.status, added.countryCode, added.country);
    }
    flyTo(r.lat, r.lng, 11);
  };

  const addPin = useCallback(
    (r: GeoResult, wanted: PinStatus, fly = true) => {
      // Yaklaşan ya da hayal seyahatine yalnızca gidilecek yer eklenir; seyahat bitince "Gittim" olur.
      const status: PinStatus = isPlannedTrip(activeTrip) ? "wishlist" : wanted;
      const pin: Pin = {
        id: newId(),
        name: r.name,
        nameEn: r.nameEn,
        lat: r.lat,
        lng: r.lng,
        status,
        ...(r.category ? { category: r.category } : {}),
        country: r.country,
        countryCode: r.countryCode,
        tripId,
        createdAt: new Date().toISOString(),
      };
      setPinsOf(tripId)((ps) => [...ps, pin]);
      logPin(r.name, status, r.countryCode, r.country);
      setSelectedPinId(pin.id);
      setTab("pins");
      setSheetOpen(true);
      if (fly) flyTo(r.lat, r.lng);
    },
    [setPins, shared.setPins, sharedTripIds, tripId, activeTrip, logPin],
  );

  // Haritaya dokunmak doğrudan pin eklemez (gezinirken istemeden pin oluşmasın): nokta, aramadaki gibi
  // bir kartla gösterilir; pin yalnızca karttaki "Gittim" / "Gitmek istiyorum" ile eklenir.
  const mapTapRef = useRef(0);
  const handleMapClick = useCallback(
    async (tapLat: number, tapLng: number, at: MapTap) => {
      if (moving) return setMoving({ ...moving, lat: tapLat, lng: tapLng });
      // Açık kart varken boş yere dokunmak yalnızca kartı kapatır.
      if (cardPinId) return setCardPinId(null);
      if (tab !== "pins" && !(tab === "trips" && tripId)) return;
      const tap = ++mapTapRef.current;
      // Haritada adı yazan bir yere (müze, restoran…) dokunulduysa o yer seçilir; şehir ve ülke yine konumdan gelir.
      const poi = at.poi;
      const { lat, lng } = poi ?? { lat: tapLat, lng: tapLng };
      const fallback = { name: poi?.name ?? "Yeni yer", nameEn: poi?.nameEn, category: poi?.category, lat, lng };
      setSearchHit({ ...fallback, displayName: "Konum bilgisi alınıyor…" });
      const found = await reverseGeocode(lat, lng, at.zoom);
      const info = found && poi ? { ...found, name: poi.name, nameEn: poi.nameEn, category: poi.category } : found;
      if (tap !== mapTapRef.current) return;
      setSearchHit((cur) =>
        cur && cur.lat === lat && cur.lng === lng
          ? info ?? {
              ...fallback,
              displayName: poi ? "Ülke bilgisi alınamadı." : "Yer adı bulunamadı; pini ekledikten sonra adını yazabilirsin.",
            }
          : cur,
      );
    },
    [tab, tripId, cardPinId, moving],
  );

  const pinSetterFor = (id: string) => (shared.pins.some((p) => p.id === id) ? shared.setPins : setPins);
  const updatePin = (id: string, patch: Partial<Pin>) => {
    const before = allPins.find((p) => p.id === id);
    if (before && patch.tripId && patch.tripId !== before.tripId) {
      const target = allTrips.find((t) => t.id === patch.tripId);
      // Gidilmiş yeri yaklaşan seyahate bağlamak: linkPin "gidilecek" kopyasını ekler.
      if (isPlannedTrip(target) && (patch.status ?? before.status) === "visited") return linkPin(id, patch.tripId);
    }
    // Yaklaşan ya da hayal seyahatindeki yer henüz "Gittim" yapılamaz.
    if (before && patch.status === "visited" && isPlannedTrip(allTrips.find((t) => t.id === (patch.tripId ?? before.tripId)))) return;
    if (before && patch.status && patch.status !== before.status) logPin(before.name, patch.status, before.countryCode, before.country);
    pinSetterFor(id)((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  /** Arkadaşın önerdiği yer "gitmek istiyorum" pini olur; zaten listedeyse ikinci kez eklenmez. */
  const addSuggestion = (s: PlaceSuggestion) => {
    const dup = findDuplicatePin(s.place, pins);
    if (!dup) {
      setPins((ps) => [...ps, { ...s.place, id: newId(), status: "wishlist", createdAt: new Date().toISOString() }]);
      logPin(s.place.name, "wishlist", s.place.countryCode, s.place.country);
    }
    setNotice(dup ? `${s.place.name} zaten listende.` : `${s.place.name} gidilecek yerlerine eklendi.`);
    flyTo(s.place.lat, s.place.lng);
    suggestions.dismiss(s.id);
  };

  const startMove = (id: string) => {
    const p = allPins.find((x) => x.id === id);
    if (!p) return;
    setSearchHit(null);
    setMoving({ id, lat: p.lat, lng: p.lng });
    revealMap();
    setFocus({ lat: p.lat, lng: p.lng, zoom: 14, key: Date.now() });
  };
  /** Yeni konumu kaydeder; ülke değiştiyse o da güncellenir (ad ve not aynen kalır). */
  const saveMove = async () => {
    if (!moving) return;
    const { id, lat, lng } = moving;
    setMoving(null);
    const before = allPins.find((p) => p.id === id);
    if (!before || (before.lat === lat && before.lng === lng)) return;
    const write = pinSetterFor(id);
    write((ps) => ps.map((p) => (p.id === id ? { ...p, lat, lng } : p)));
    const info = await reverseGeocode(lat, lng);
    if (info?.countryCode && info.countryCode !== before.countryCode)
      write((ps) => ps.map((p) => (p.id === id ? { ...p, country: info.country, countryCode: info.countryCode, city: undefined } : p)));
  };

  /** Seçilen pinleri seyahate bağlar (undefined: seyahatten çıkarır). */
  const linkPins = (ids: string[], tid: string | undefined) =>
    setPins((ps) => ids.reduce((acc, id) => (acc.find((p) => p.id === id)?.tripId === tid ? acc : linkPinIn(acc, id, tid, allTrips)), ps));

  // Silinen pin birkaç saniye "Geri al" ile geri getirilebilir; fotoğrafları süre dolunca silinir.
  const [undoPin, setUndoPin] = useState<{ pins: { pin: Pin; index: number }[]; shared: boolean } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishUndo = useCallback((u: { pins: { pin: Pin }[] } | null) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    const photos = u?.pins.flatMap((x) => x.pin.photos ?? []) ?? [];
    if (photos.length) removePhotos(photos).catch(() => {});
    setUndoPin(null);
  }, []);
  /** Pinleri siler; hepsi aynı listeden (kendi pinlerim ya da ortak seyahat) olmalı. */
  const deletePins = (ids: string[]) => {
    const isShared = shared.pins.some((p) => ids.includes(p.id));
    const list = isShared ? shared.pins : pins;
    const removed = list.map((pin, index) => ({ pin, index })).filter((x) => ids.includes(x.pin.id));
    (isShared ? shared.setPins : setPins)((ps) => ps.filter((p) => !ids.includes(p.id)));
    setSelectedPinId(null);
    if (!removed.length) return;
    // Önceki geri alma süresi bitmeden yeni pin silinirse öncekinin silinmesi kesinleşir.
    finishUndo(undoPin);
    const u = { pins: removed, shared: isShared };
    setUndoPin(u);
    undoTimer.current = setTimeout(() => finishUndo(u), 7000);
  };
  // Sayfa kapanırken bekleyen silme kesinleşir (fotoğraflar depoda sahipsiz kalmasın).
  useEffect(() => {
    if (!undoPin) return;
    const onHide = () => finishUndo(undoPin);
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [undoPin, finishUndo]);
  const restorePin = () => {
    if (!undoPin) return;
    const { pins: removed, shared: isShared } = undoPin;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    // Küçük sıradan başlayarak eski yerlerine konur.
    (isShared ? shared.setPins : setPins)((ps) =>
      removed.reduce((acc, { pin, index }) => (acc.some((p) => p.id === pin.id) ? acc : [...acc.slice(0, index), pin, ...acc.slice(index)]), ps),
    );
    setUndoPin(null);
    if (removed.length === 1) setSelectedPinId(removed[0].pin.id);
  };

  const selectPin = (id: string | null) => {
    setCardPinId(null);
    setSelectedPinId(id);
    const p = allPins.find((x) => x.id === id);
    if (p) flyTo(p.lat, p.lng);
  };

  // İstatistikten haritaya: mobilde paneli indir ki harita görünsün; masaüstünde panel yerinde kalır.
  const revealMap = () => {
    if (isMobileLayout()) setSheetOpen(false);
  };
  const showPinFromStats = (id: string) => {
    const p = pins.find((x) => x.id === id);
    if (!p) return;
    setSelectedPinId(id);
    flyTo(p.lat, p.lng, 11);
    revealMap();
  };
  const showCountryFromStats = async (code: string) => {
    revealMap();
    const coords = pins
      .filter((p) => p.status === "visited" && p.countryCode === code)
      .map((p): [number, number] => [p.lng, p.lat]);
    const box = await countryBounds(code, coords);
    if (!box) return;
    const [s, n, w, e] = box;
    setFocus({ lat: (s + n) / 2, lng: (w + e) / 2, zoom: 7, bbox: box, key: Date.now() });
  };

  const addStopAsPin = async (name: string, lat: number, lng: number) => {
    const info = await reverseGeocode(lat, lng);
    setPins((ps) => [
      ...ps,
      {
        id: newId(),
        name,
        lat,
        lng,
        status: "wishlist",
        country: info?.country,
        countryCode: info?.countryCode,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  return (
    <div className="app">
      <AppHeader
        tab={tab}
        onTab={(t) => {
          setTab(t);
          setCardPinId(null);
          setMoving(null);
          setSheetOpen(true);
        }}
        profile={profile}
        displayName={displayName}
        theme={theme}
        signedIn={!!user}
        friendBadge={suggestions.items.length}
        onSignOut={onSignOut}
      />
      <AppBanners
        cloudError={data.cloudError}
        onCloseError={data.clearErrors}
        notice={notice}
        onCloseNotice={() => setNotice(null)}
        dueReminders={dueReminders}
        onDismissReminders={dismissReminders}
        localImport={data.localImport}
      />

      <main className="layout">
        <aside
          ref={sheetRef}
          className={`sidebar${sheetOpen ? " open" : ""}${sheetOpen && sheetFull ? " full" : ""}${tab === "games" ? " tall" : ""}${typing ? " typing" : ""}`}
          style={{ "--sidebar-w": `${sidebarWidth}px` } as React.CSSProperties}
        >
          <button
            type="button"
            className="sheet-handle"
            {...sheetDrag}
            onClick={() => {
              setSheetOpen((o) => !o);
              setSheetFull(false);
            }}
            aria-label="Paneli aç/kapat (sürükleyerek boyutlandır)"
          >
            <span />
          </button>
          {tab === "pins" && (
            <PinsPanel
              pins={isSharedTrip(tripId) ? shared.pins : pins}
              trips={allTrips}
              sharedTripIds={sharedTripIds}
              photoOwner={(p) => (user ? (shared.ownerOf.get(p.tripId ?? "") ?? user.id) : null)}
              tripFilter={tripId ?? null}
              onTripFilter={setTripFilter}
              selectedId={selectedPinId}
              onAdd={addPin}
              onSelect={selectPin}
              onUpdate={updatePin}
              onDelete={(id) => deletePins([id])}
              onDeleteMany={deletePins}
              onLinkMany={linkPins}
              onMove={startMove}
              categoryFilter={layers.categories ?? []}
              onCategoryFilter={(categories) => setLayers((l) => ({ ...l, categories }))}
              newPhotoOwner={user ? (shared.ownerOf.get(tripId ?? "") ?? user.id) : null}
              onAddMany={(list) => {
                setPinsOf(tripId)((ps) => [...ps, ...list]);
                list.forEach((p) => logPin(p.name, p.status, p.countryCode, p.country));
                setFitKey(Date.now());
              }}
              cityOf={(p) => cityById.get(p.id)}
            />
          )}
          {tab === "trips" && (
            <TripsPanel
              view={tripView}
              onView={(v) => {
                setTripView(v);
                setTripFilterState(null);
                setReadyPreviewId(null);
              }}
              readyPreviewId={readyPreviewId}
              onReadyPreview={setReadyPreviewId}
              onAddReady={addReadyTrip}
              readyPersonal={readyPersonal}
              trips={allTrips}
              pins={allPins}
              sharedWithMe={sharedNames}
              sharedOwners={shared.ownerOf}
              onLeave={leaveTrip}
              owner={user ? { id: user.id, name: user.displayName || user.email.split("@")[0] } : null}
              rates={rates}
              displayCurrency={displayCurrency}
              onDisplayCurrency={setDisplayCurrency}
              openTripId={tripId ?? null}
              onOpen={setTripFilter}
              onCreate={createTrip}
              onUpdate={updateTrip}
              onDelete={deleteTrip}
              onLinkPin={linkPin}
              onAddPlace={addPlaceToTrip}
              onUpdatePin={updatePin}
              home={home}
              spokenLanguages={profile.spokenLanguages}
              homeCountry={profile.homeCountry}
              onComplete={completeTrip}
              onPlan={planTrip}
              onMarkVisited={markTripVisited}
              onSelectPin={(id) => {
                setTab("pins");
                selectPin(id);
              }}
            />
          )}
          {tab === "profile" && (
            <ProfilePanel
              profile={profile}
              loaded={profileStore.loaded}
              displayName={displayName}
              email={user?.email}
              onSave={profileStore.save}
              pins={cityPins}
              trips={trips}
              history={history}
              recommendations={recommendations}
              themeMode={theme.mode}
              onThemeMode={theme.setMode}
              onExportJson={() => downloadAllJson({ email: user?.email, displayName, profile, pins, trips, plans: savedPlans })}
              onImport={() => setImportOpen(true)}
              onExportCsv={() => downloadPinsCsv(pins, trips)}
              onCreateDreamTrip={createDreamTrip}
              onOpenTrip={(id) => openTrip(id)}
              onDeleteAccount={
                user && onSignOut
                  ? async () => {
                      const err = await deleteAccount();
                      if (!err) onSignOut();
                      return err;
                    }
                  : undefined
              }
              onOpenReady={(id) => {
                setTab("trips");
                setTripView("ready");
                setTripFilterState(null);
                setReadyPreviewId(id);
              }}
            />
          )}
          {tab === "friends" && (
            <FriendsPanel
              userId={user?.id ?? null}
              snapshot={snapshot}
              shownFriend={friendOnMap}
              onShowFriend={setFriendOnMap}
              suggestions={suggestions.items}
              suggestionsFailed={suggestions.failed}
              onReloadSuggestions={suggestions.reload}
              onAddSuggestion={addSuggestion}
              onShowSuggestion={(s) => {
                revealMap();
                flyTo(s.place.lat, s.place.lng);
              }}
              onDismissSuggestion={suggestions.dismiss}
              pendingCode={friendCode}
              onPendingCodeHandled={clearFriendCode}
            />
          )}
          {tab === "stats" && (
            <StatsPanel
              pins={cityPins}
              trips={trips.filter((t) => isDoneTrip(t))}
              userId={user?.id ?? null}
              dream={profile.dream}
              onShowPin={showPinFromStats}
              onShowCountry={showCountryFromStats}
            />
          )}
          {tab === "games" && <GamesPanel visitedCountries={visitedCountries} user={user} inviteCode={inviteCode} onInviteHandled={clearInvite} />}
          {tab === "plan" && (
            <PlanPanel
              profile={profile}
              history={history}
              signedIn={!!user}
              onOpenProfile={() => setTab("profile")}
              activePlan={activePlan}
              savedPlans={savedPlans}
              onShowPlan={setActivePlan}
              onSavePlan={(p) => setSavedPlans((s) => [p, ...s])}
              onDeletePlan={(id) => setSavedPlans((s) => s.filter((p) => p.id !== id))}
              onAddStopAsPin={addStopAsPin}
            />
          )}
        </aside>
        <SidebarResizer width={sidebarWidth} onChange={setSidebarWidth} />
        <section className="map-wrap">
          <LayerControl layers={layers} onChange={setLayers} onOpen={revealMap} />
          <MapSearch
            onActivate={revealMap}
            selected={searchHit}
            onSelect={(r) => {
              setSearchHit(r);
              setCardPinId(null);
              if (r) setFocus({ lat: r.lat, lng: r.lng, bbox: r.bbox, zoom: r.placeType === "country" ? 6 : 14, key: Date.now() });
            }}
            wishOnly={isPlannedTrip(activeTrip)}
            duplicate={searchHit ? findDuplicatePin(searchHit, visiblePins) : undefined}
            onOpenPin={(id) => {
              setSearchHit(null);
              setTab("pins");
              setSheetOpen(true);
              selectPin(id);
            }}
            onPin={(r, status) => {
              addPin(r, status, false);
              setSearchHit(null);
            }}
          />
          {moving && (
            <div className="pin-card pin-move" role="dialog" aria-label="Pini taşı">
              <span>
                <strong>{allPins.find((p) => p.id === moving.id)?.name}</strong> pinini sürükle ya da doğru yere dokun.
              </span>
              <div className="pin-card-actions">
                <button type="button" onClick={() => setMoving(null)}>
                  Vazgeç
                </button>
                <button type="button" onClick={saveMove}>
                  ✓ Kaydet
                </button>
              </div>
            </div>
          )}
          {cardPin && !moving && (
            <PinCard
              pin={cardPin}
              tripTitle={cardPin.tripId ? allTrips.find((t) => t.id === cardPin.tripId)?.title : undefined}
              city={cityById.get(cardPin.id)}
              onClose={closeCard}
              onSuggest={user ? () => setSuggestPin(cardPin) : undefined}
              onEdit={() => {
                // Pin açık seyahatin dışındaysa listede görünsün diye seyahat süzgeci kalkar.
                if (tripId && cardPin.tripId !== tripId) setTripFilterState(null);
                setTab("pins");
                setSheetOpen(true);
                selectPin(cardPin.id);
              }}
              onVisited={
                cardPin.status === "wishlist" && !isPlannedTrip(allTrips.find((t) => t.id === cardPin.tripId))
                  ? () => updatePin(cardPin.id, { status: "visited" })
                  : undefined
              }
            />
          )}
          {!online && <div className="offline-pill">Çevrimdışısın · kayıtlı pinlerin gösteriliyor</div>}
          <MapView
            pins={tab === "plan" || tab === "stats" || tab === "friends" || tab === "games" || tab === "profile" ? pins : tab === "trips" && tripView === "ready" ? [] : visiblePins}
            heatPins={pins}
            layers={layers}
            wishCountries={wishCountries}
            friendCountries={tab === "friends" && friendOnMap ? friendOnMap.countries : undefined}
            route={route}
            routeOrder={routeOrder}
            visitedCountries={visitedCountries}
            fitKey={fitKey}
            covered={mobile && sheetOpen ? (tab === "games" ? 0.86 : 0.62) : 0}
            plan={tab === "plan" ? activePlan : tab === "trips" && tripView === "ready" ? readyPreview : null}
            focus={focus}
            selectedPinId={cardPinId ?? selectedPinId}
            moving={moving}
            onPinDrag={(lat, lng) => setMoving((m) => m && { ...m, lat, lng })}
            preview={searchHit}
            dark={theme.dark}
            onMapClick={handleMapClick}
            onPinClick={(id) => {
              const p = allPins.find((x) => x.id === id);
              if (!p || moving) return;
              setSearchHit(null);
              setSelectedPinId(null);
              setCardPinId(id);
              revealMap();
              setFocus({ lat: p.lat, lng: p.lng, keepZoom: true, key: Date.now() });
            }}
          />
        </section>
      </main>
      {suggestPin && user && <SuggestPlaceModal pin={suggestPin} userId={user.id} onClose={() => setSuggestPin(null)} />}
      {importOpen && (
        <ImportModal
          userId={user?.id ?? null}
          pins={pins}
          trips={trips}
          plans={savedPlans}
          onAdd={(add) => {
            if (add.trips?.length) setTrips((ts) => [...ts, ...missingById(ts, add.trips!)]);
            if (add.plans?.length) setSavedPlans((ps) => [...ps, ...missingById(ps, add.plans!)]);
            if (add.pins.length) {
              setPins((ps) => [...ps, ...missingById(ps, add.pins)]);
              setTripFilterState(null);
              setFitKey(Date.now());
            }
          }}
          onClose={() => setImportOpen(false)}
        />
      )}
      {undoPin && (
        <div className="undo-toast" role="status">
          <span>
            <strong>{undoPin.pins.length === 1 ? undoPin.pins[0].pin.name : `${undoPin.pins.length} pin`}</strong> silindi
          </span>
          <button type="button" onClick={restorePin}>
            Geri al
          </button>
          <button type="button" className="undo-close" onClick={() => finishUndo(undoPin)} aria-label="Kapat">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
