"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCloudList } from "@/lib/cloudList";
import { reverseGeocode, type GeoResult } from "@/lib/geocode";
import { newId, useLocalStorage } from "@/lib/storage";
import { downloadAllJson, downloadPinsCsv } from "@/lib/exportData";
import { useOnline } from "@/lib/pwa";
import { isMobileLayout, useSheetDrag, useSheetKeyboard } from "@/lib/mobileSheet";
import { useTheme } from "@/lib/theme";
import { hasPreferences, useProfile, type DreamPlace } from "@/lib/profile";
import { dreamKey } from "@/lib/dream";
import { buildHistory, ruleBasedRecommender } from "@/lib/recommend";
import { PLAN_API_URL } from "@/lib/aiPlan";
import { COUNTRIES } from "@/lib/countries";
import { haversineKm } from "@/lib/route";
import { fixCyprus } from "@/lib/cyprus";
import type { ReadyTrip } from "@/lib/readyTrips";
import { READY_TRIPS } from "@/lib/readyTrips";
import { useRates } from "@/lib/money";
import { removePhotos } from "@/lib/photos";
import { removeDocs } from "@/lib/docs";
import { formatReminder, useDueReminders } from "@/lib/reminders";
import { logActivity, syncMyProfile, type ProfileSnapshot } from "@/lib/social";
import { orderTripPins, tripRoute } from "@/lib/route";
import { dateOutsideTrip } from "@/lib/stays";
import { acceptInvite, cleanupTripSharing, useSharedTrips, useUrlParam } from "@/lib/sharing";
import { visitedCountryCodes, visitedPlacesByCountry } from "@/lib/stats";
import { isDoneTrip, todayStr, tripStatus } from "@/lib/tripStatus";
import { completeDueTrips, finishedNotice, isPlannedTrip } from "@/lib/tripComplete";
import { countryBounds } from "@/lib/countryBounds";
import type { Pin, PinStatus, SavedPlan, Trip, TripPlan } from "@/lib/types";
import LayerControl from "./LayerControl";
import MapSearch from "./MapSearch";
import SidebarResizer, { SIDEBAR_DEFAULT } from "./SidebarResizer";
import { DEFAULT_LAYERS, type FocusTarget, type MapLayers, type RouteLine } from "@/lib/mapConfig";
import PinsPanel from "./PinsPanel";
import Avatar from "./Avatar";
import { deleteAccount } from "@/lib/account";
import type { ReadyPersonalization } from "./ReadyTrips";
import type { FriendOnMap } from "./FriendsPanel";
import { useDuelInvite } from "./games/duelInvite";
import TripsPanel, { viewOf, type TripView } from "./TripsPanel";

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
const ProfilePanel = dynamic(() => import("./ProfilePanel"), { ssr: false, loading: panelLoading });

/** "profile" üst menüde değil, sağ üstteki avatar düğmesiyle açılır. */
type Tab = "pins" | "trips" | "stats" | "friends" | "plan" | "games" | "profile";

const ALL_TABS: { id: Tab; label: string; short: string }[] = [
  { id: "pins", label: "Pinlerim", short: "Pinler" },
  { id: "trips", label: "Seyahatlerim", short: "Seyahat" },
  { id: "stats", label: "İstatistik", short: "İstatistik" },
  { id: "friends", label: "Arkadaşlar", short: "Arkadaş" },
  { id: "plan", label: "Rota planla", short: "Rota" },
  { id: "games", label: "Oyunlar", short: "Oyun" },
];

// Yapay zeka rota planlayıcı yalnızca servis adresi (PLAN_API_URL) tanımlıyken görünür; kod yerinde durur.
const TABS = PLAN_API_URL ? ALL_TABS : ALL_TABS.filter((t) => t.id !== "plan");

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
  const [localPins, setLocalPins] = useLocalStorage<Pin[]>("tripPin.pins.v1", []);
  const [localPlans, setLocalPlans] = useLocalStorage<SavedPlan[]>("tripPin.plans.v1", []);
  const cloudPins = useCloudList<Pin>("pins", user?.id ?? null);
  const cloudPlans = useCloudList<SavedPlan>("plans", user?.id ?? null);
  const [localTrips, setLocalTrips] = useLocalStorage<Trip[]>("tripPin.trips.v1", []);
  const cloudTrips = useCloudList<Trip>("trips", user?.id ?? null);
  const trips = user ? cloudTrips.items : localTrips;
  const setTrips = user ? cloudTrips.setItems : setLocalTrips;
  const pins = user ? cloudPins.items : localPins;
  const setPins = user ? cloudPins.setItems : setLocalPins;
  const savedPlans = user ? cloudPlans.items : localPlans;
  const setSavedPlans = user ? cloudPlans.setItems : setLocalPlans;
  // Başkalarının benimle birlikte düzenlemek için paylaştığı seyahatler.
  const shared = useSharedTrips(user?.id ?? null);
  // Kıbrıs adasındaki pinleri konuma göre KKTC / Güney Kıbrıs olarak ayır (eski kayıtlar da bir kez düzeltilir).
  useEffect(() => {
    if (pins.some((p) => fixCyprus(p) !== p)) setPins((ps) => ps.map(fixCyprus));
  }, [pins, setPins]);
  useEffect(() => {
    if (shared.pins.some((p) => fixCyprus(p) !== p)) shared.setPins((ps) => ps.map(fixCyprus));
  }, [shared.pins, shared.setPins]);
  const sharedTripIds = useMemo(() => new Set(shared.ownerOf.keys()), [shared.ownerOf]);
  const allTrips = useMemo(() => [...trips, ...shared.trips], [trips, shared.trips]);
  const allPins = useMemo(() => [...pins, ...shared.pins], [pins, shared.pins]);
  const sharedNames = shared.ownerNames;
  const online = useOnline();
  // Çevrimdışıyken ortak seyahatler yüklenemez; bunun için ayrıca hata gösterme.
  const cloudError = cloudPins.error ?? cloudPlans.error ?? cloudTrips.error ?? (online ? shared.error : null);
  const [layers, setLayers] = useLocalStorage<MapLayers>("tripPin.mapLayers.v1", DEFAULT_LAYERS);
  const [sidebarWidth, setSidebarWidth] = useLocalStorage<number>("tripPin.sidebarWidth.v1", SIDEBAR_DEFAULT);
  const [displayCurrency, setDisplayCurrency] = useLocalStorage<string>("tripPin.displayCurrency.v1", "TRY");
  const rates = useRates();
  const theme = useTheme();
  const [searchHit, setSearchHit] = useState<GeoResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importHidden, setImportHidden] = useState(false);
  const canImport =
    !!user &&
    cloudPins.loaded &&
    cloudPlans.loaded &&
    cloudTrips.loaded &&
    !importHidden &&
    (localPins.length > 0 || localPlans.length > 0 || localTrips.length > 0);

  // Giriş öncesinde bu tarayıcıda oluşturulan pin ve planları hesaba taşır.
  const importLocal = () => {
    cloudPins.setItems((ps) => [...ps, ...localPins.filter((l) => !ps.some((p) => p.id === l.id))]);
    cloudPlans.setItems((ps) => [...localPlans.filter((l) => !ps.some((p) => p.id === l.id)), ...ps]);
    cloudTrips.setItems((ts) => [...ts, ...localTrips.filter((l) => !ts.some((t) => t.id === l.id))]);
    setLocalPins([]);
    setLocalPlans([]);
    setLocalTrips([]);
  };
  const discardLocal = () => {
    if (!window.confirm("Bu cihazdaki eski pin, plan ve seyahatler silinsin mi? Hesabındaki veriler etkilenmez.")) return;
    setLocalPins([]);
    setLocalPlans([]);
    setLocalTrips([]);
  };
  const [tab, setTab] = useState<Tab>("pins");
  // Düello davet bağlantısı (?duel=KOD) ile açıldıysa Oyunlar sekmesine geç.
  const [inviteCode, clearInvite] = useDuelInvite();
  useEffect(() => {
    if (inviteCode) setTab("games");
  }, [inviteCode]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState<TripPlan | null>(null);
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  const sheetRef = useRef<HTMLElement>(null);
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
  const [fitKey, setFitKey] = useState(0);
  const [tripView, setTripView] = useState<TripView>("done");
  const [readyPreviewId, setReadyPreviewId] = useState<string | null>(null);
  // Profil ve kişisel öneriler (kural tabanlı; bkz. lib/recommend.ts).
  const profileStore = useProfile(user?.id ?? null);
  const profile = profileStore.profile;
  const home = profile.homePlace ?? null;
  const displayName = (user ? user.displayName : profileStore.localName) || (user ? user.email.split("@")[0] : "");
  const history = useMemo(() => buildHistory(pins, trips), [pins, trips]);
  const recommendations = useMemo(() => ruleBasedRecommender.rank(READY_TRIPS, profile, history), [profile, history]);
  const personalPlans = useMemo(
    () => new Map(READY_TRIPS.map((rt) => [rt.id, ruleBasedRecommender.personalize(rt, profile, history)])),
    [profile, history],
  );
  const [usePersonal, setUsePersonal] = useLocalStorage<boolean>("tripPin.readyPersonal.v1", true);
  const readyPersonal: ReadyPersonalization = {
    recs: new Map(recommendations.map((r) => [r.id, r])),
    plans: personalPlans,
    usePersonal,
    onUsePersonal: setUsePersonal,
    hasProfile: hasPreferences(profile),
    onOpenProfile: () => setTab("profile"),
  };
  const readyPreview = useMemo(() => {
    const rt = READY_TRIPS.find((r) => r.id === readyPreviewId);
    if (!rt) return null;
    const pp = personalPlans.get(rt.id);
    return usePersonal && pp?.changes.length ? pp.plan : rt.plan;
  }, [readyPreviewId, personalPlans, usePersonal]);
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

  const visiblePins = useMemo(() => (tripId ? allPins.filter((p) => p.tripId === tripId) : pins), [allPins, pins, tripId]);
  const visitedCountries = useMemo(() => [...visitedCountryCodes(pins)], [pins]);
  const wishCountries = useMemo(
    () => [...new Set(pins.filter((p) => p.status === "wishlist" && p.countryCode).map((p) => p.countryCode!))],
    [pins],
  );

  // Arkadaşlara görünen profil özeti: ad, avatar, gezilen ülkeler ve sayılar (pinlerin kendisi paylaşılmaz).
  const snapshot = useMemo<ProfileSnapshot>(
    () => ({
      name: (displayName || "Gezgin").slice(0, 60),
      avatar: profile.avatar ?? null,
      avatar_color: profile.avatarColor ?? null,
      countries: [...visitedCountries].sort(),
      wish_countries: [...wishCountries].sort(),
      pin_count: pins.length,
      city_count: [...visitedPlacesByCountry(pins).values()].reduce((s, l) => s + l.length, 0),
    }),
    [displayName, profile.avatar, profile.avatarColor, visitedCountries, wishCountries, pins],
  );
  useEffect(() => {
    if (!user || !cloudPins.loaded || !profileStore.loaded || !online) return;
    const key = `tripPin.profileSync.${user.id}`;
    const json = JSON.stringify(snapshot);
    if (localStorage.getItem(key) === json) return;
    const t = window.setTimeout(() => {
      syncMyProfile(user.id, snapshot)
        .then(() => localStorage.setItem(key, json))
        .catch(() => {});
    }, 3000);
    return () => window.clearTimeout(t);
  }, [user, snapshot, cloudPins.loaded, profileStore.loaded, online]);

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
  const { route, routeOrder } = useMemo(() => {
    if (!activeTrip || (tab !== "trips" && tab !== "pins") || (tab === "trips" && tripView === "ready"))
      return { route: null, routeOrder: undefined };
    const ordered = orderTripPins(activeTrip, allPins);
    // Rota ana şehirden (ya da seyahatte seçilen yerden) başlar ve orada biter.
    const { stops, summary } = tripRoute(activeTrip, ordered, home);
    if (stops.length < 2) return { route: null, routeOrder: undefined };
    const line: RouteLine = {
      coords: stops.map((p) => [p.lng, p.lat]),
      flights: summary.legs.map((l) => l.mode === "flight"),
    };
    return { route: line, routeOrder: new Map(ordered.map((p, i) => [p.id, i + 1])) };
  }, [activeTrip, allPins, tab, tripView, home]);

  // Birlikte düzenleme daveti (?join=...): giriş yapınca seyahate katıl.
  const [joinToken, clearJoin] = useUrlParam("join");
  const reloadShared = shared.reload;
  useEffect(() => {
    if (!joinToken || !user) return;
    clearJoin();
    acceptInvite(joinToken)
      .then((r) => {
        if (!r) {
          setNotice("Bu davet bağlantısı artık geçerli değil. Seyahatin sahibinden yeni bir bağlantı iste.");
          return;
        }
        setTab("trips");
        if (r.own) {
          setNotice("Bu senin kendi seyahatinin davet bağlantısı.");
          setTripFilterState(r.trip_id);
          return;
        }
        reloadShared();
        setTripFilterState(r.trip_id);
        setNotice("Seyahate katıldın. Artık birlikte düzenleyebilirsiniz.");
      })
      .catch(() => setNotice("Davete katılınamadı. Biraz sonra tekrar dene."));
  }, [joinToken, user, clearJoin, reloadShared]);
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
  const dataReady = !user || (cloudTrips.loaded && cloudPins.loaded);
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

  const createTrip = () => {
    const dream = tripView === "dream";
    // Yaklaşan sekmesinde yeni seyahat bir hafta sonrasına planlanır; tarih sonradan değiştirilebilir.
    const start = tripView === "upcoming" ? todayStr(new Date(Date.now() + 7 * 86_400_000)) : undefined;
    const trip: Trip = {
      id: newId(),
      title: dream ? "Hayalimdeki seyahat" : start ? "Yeni seyahat planı" : "Yeni seyahat",
      currency: "TRY",
      ...(dream ? { kind: "dream" as const } : {}),
      ...(start ? { startDate: start } : {}),
      createdAt: new Date().toISOString(),
    };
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
    const id = newId();
    const now = new Date().toISOString();
    setTrips((ts) => [
      ...ts,
      { id, title: plan.title, kind: "dream", templateId: rt.id, notes: plan.summary, currency: "TRY", createdAt: now },
    ]);
    const country = COUNTRIES[rt.countryCode]?.[0];
    setPins((ps) => [
      ...ps,
      ...plan.days.flatMap((d) =>
        d.stops.map((s) => ({
          id: newId(),
          name: s.name,
          lat: s.lat,
          lng: s.lng,
          status: "wishlist" as const,
          country,
          countryCode: rt.countryCode,
          note: `${d.day}. gün (${s.time_of_day}): ${s.description}`,
          tripId: id,
          createdAt: now,
        })),
      ),
    ]);
    if (user) logActivity("trip_dream", { title: plan.title });
    setReadyPreviewId(null);
    setTripView("dream");
    setTripFilterState(id);
    setFitKey(Date.now());
  };
  // Profildeki hayalindeki yerden hayal seyahati: şehirse o şehir "gitmek istiyorum" pini olarak bağlanır.
  const createDreamTrip = (d: DreamPlace) => {
    const id = newId();
    const now = new Date().toISOString();
    setTrips((ts) => [...ts, { id, title: `${d.name} hayali`, kind: "dream", dreamOf: dreamKey(d), currency: "TRY", createdAt: now }]);
    if (d.kind === "city" && typeof d.lat === "number" && typeof d.lng === "number") {
      const { lat, lng } = d;
      setPins((ps) => {
        // Bu şehir zaten istek listesindeyse ve bir seyahate bağlı değilse yenisini eklemek yerine onu bağla.
        const near = ps.find((p) => p.status === "wishlist" && !p.tripId && haversineKm(p, { lat, lng }) <= 10);
        if (near) return ps.map((p) => (p.id === near.id ? { ...p, tripId: id } : p));
        const pin: Pin = {
          id: newId(),
          name: d.name,
          lat,
          lng,
          status: "wishlist",
          category: "city",
          country: COUNTRIES[d.countryCode]?.[0],
          countryCode: d.countryCode,
          tripId: id,
          createdAt: now,
        };
        return [...ps, pin];
      });
    }
    if (user) logActivity("trip_dream", { title: `${d.name} hayali` });
    openTrip(id, "dream");
  };
  const openTrip = (id: string, view?: TripView) => {
    const t = trips.find((x) => x.id === id);
    setTab("trips");
    setTripView(view ?? (t ? viewOf(t) : "dream"));
    setTripFilterState(id);
    setFitKey(Date.now());
  };
  /**
   * Pini seyahate bağlar ya da seyahatten çıkarır. Pin başka bir seyahatteyse taşınmaz, o yerin bu seyahat için bir kopyası
   * eklenir (aynı şehir bir seyahatin sonu, diğerinin başı olabilir; eski seyahatin rotası bozulmasın). Seyahat tarihleri
   * dışında kalan varış günü taşınmaz: aksi hâlde iki seyahat arasındaki günler orada kalınmış gibi hesaplanır.
   */
  const linkPin = (pinId: string, tid: string | undefined) =>
    setPins((ps) => {
      const pin = ps.find((p) => p.id === pinId);
      const target = tid ? allTrips.find((t) => t.id === tid) : undefined;
      if (!pin) return ps;
      const date = pin.visitedOn && target && dateOutsideTrip(target, pin.visitedOn) ? undefined : pin.visitedOn;
      // Gidilmiş bir yer henüz yapılmamış seyahate taşınmaz: anısı yerinde kalır, seyahate "gidilecek" kopyası eklenir.
      // Seyahat bitince kopya "Gittim" olur (yeniden gidilen yer).
      const planned = isPlannedTrip(target);
      if (tid && ((pin.tripId && pin.tripId !== tid) || (planned && pin.status === "visited"))) {
        const copy: Pin = {
          ...pin,
          id: newId(),
          tripId: tid,
          visitedOn: planned ? undefined : date,
          ...(planned ? { status: "wishlist" as const } : {}),
          photos: undefined,
          note: undefined,
          createdAt: new Date().toISOString(),
        };
        return [...ps, copy];
      }
      return ps.map((p) => (p.id === pinId ? { ...p, tripId: tid, visitedOn: tid ? date : p.visitedOn } : p));
    });

  const flyTo = (lat: number, lng: number, zoom?: number) => setFocus({ lat, lng, zoom, key: Date.now() });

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
    async (lat: number, lng: number) => {
      if (tab !== "pins" && !(tab === "trips" && tripId)) return;
      const tap = ++mapTapRef.current;
      setSearchHit({ name: "Yeni yer", displayName: "Konum bilgisi alınıyor…", lat, lng });
      const info = await reverseGeocode(lat, lng);
      if (tap !== mapTapRef.current) return;
      setSearchHit((cur) =>
        cur && cur.lat === lat && cur.lng === lng
          ? info ?? { name: "Yeni yer", displayName: "Yer adı bulunamadı; pini ekledikten sonra adını yazabilirsin.", lat, lng }
          : cur,
      );
    },
    [tab, tripId],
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

  const deletePin = (id: string) => {
    const pin = allPins.find((p) => p.id === id);
    pinSetterFor(id)((ps) => ps.filter((p) => p.id !== id));
    setSelectedPinId(null);
    if (pin?.photos?.length) removePhotos(pin.photos).catch(() => {});
  };

  const selectPin = (id: string | null) => {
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
      <header className="topbar">
        <div className="brand">
          <span className="logo">📍</span> <span className="brand-text">Trip Pin</span>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={tab === t.id ? "on" : ""} onClick={() => { setTab(t.id); setSheetOpen(true); }}>
              <span className="tab-long">{t.label}</span>
              <span className="tab-short">{t.short}</span>
            </button>
          ))}
        </nav>
        <div className="account">
          <button
            type="button"
            className={`profile-btn${tab === "profile" ? " on" : ""}`}
            onClick={() => { setTab("profile"); setSheetOpen(true); }}
            title="Profilim"
          >
            <Avatar profile={profile} name={displayName || "Gezgin"} size={28} />
            <span className="account-email">{displayName || "Profilim"}</span>
          </button>
          <button
            type="button"
            className="theme-btn"
            onClick={theme.cycle}
            title={theme.mode === "auto" ? "Tema: cihaza göre" : theme.mode === "dark" ? "Tema: koyu" : "Tema: açık"}
            aria-label="Temayı değiştir"
            suppressHydrationWarning
          >
            {theme.mode === "auto" ? "🌓" : theme.dark ? "🌙" : "☀️"}
          </button>
          {user && <button type="button" onClick={onSignOut}>Çıkış</button>}
        </div>
      </header>

      {cloudError && (
        <div className="banner error-banner" role="alert">
          <span>{cloudError}</span>
          <button type="button" onClick={() => { cloudPins.clearError(); cloudPlans.clearError(); cloudTrips.clearError(); shared.clearError(); }}>Kapat</button>
        </div>
      )}
      {notice && (
        <div className="banner" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>Tamam</button>
        </div>
      )}
      {dueReminders.length > 0 && (
        <div className="banner reminder-banner" role="status">
          <span>
            {dueReminders.slice(0, 3).map((d) => (
              <span key={d.reminder.id} className="reminder-line">
                ⏰ <strong>{d.trip.title || "Seyahat"}:</strong> {d.reminder.text}{" "}
                <small className="muted">({formatReminder(d.reminder.at)})</small>
              </span>
            ))}
            {dueReminders.length > 3 && <small className="muted">+{dueReminders.length - 3} hatırlatma daha</small>}
          </span>
          <button
            type="button"
            className="primary"
            onClick={() => dismissReminders(dueReminders.slice(0, 3).map((d) => d.reminder.id))}
          >
            Tamam
          </button>
        </div>
      )}
      {canImport && (
        <div className="banner">
          <span>
            Bu cihazda giriş yapmadan eklediğin {localPins.length} pin, {localPlans.length} plan ve {localTrips.length} seyahat var.
            Hesabına aktarmak ister misin?
          </span>
          <button type="button" className="primary" onClick={importLocal}>Aktar</button>
          <button type="button" onClick={() => setImportHidden(true)}>Sonra</button>
          <button type="button" className="danger" onClick={discardLocal}>Sil</button>
        </div>
      )}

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
              onDelete={deletePin}
              categoryFilter={layers.categories ?? []}
              onCategoryFilter={(categories) => setLayers((l) => ({ ...l, categories }))}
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
              pins={pins}
              trips={trips}
              history={history}
              recommendations={recommendations}
              themeMode={theme.mode}
              onThemeMode={theme.setMode}
              onExportJson={() => downloadAllJson({ email: user?.email, displayName, profile, pins, trips, plans: savedPlans })}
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
              pendingCode={friendCode}
              onPendingCodeHandled={clearFriendCode}
            />
          )}
          {tab === "stats" && (
            <StatsPanel
              pins={pins}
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
              if (r) setFocus({ lat: r.lat, lng: r.lng, bbox: r.bbox, zoom: r.placeType === "country" ? 6 : 14, key: Date.now() });
            }}
            wishOnly={isPlannedTrip(activeTrip)}
            onPin={(r, status) => {
              addPin(r, status, false);
              setSearchHit(null);
            }}
          />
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
            plan={tab === "plan" ? activePlan : tab === "trips" && tripView === "ready" ? readyPreview : null}
            focus={focus}
            selectedPinId={selectedPinId}
            preview={searchHit}
            dark={theme.dark}
            onMapClick={handleMapClick}
            onPinClick={(id) => {
              setTab("pins");
              setSheetOpen(true);
              selectPin(id);
            }}
          />
        </section>
      </main>
    </div>
  );
}
