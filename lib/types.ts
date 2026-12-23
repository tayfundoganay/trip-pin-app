export type PinStatus = "visited" | "wishlist";

/** Pinin türü (bkz. lib/categories.ts). */
export type PinCategory =
  | "city"
  | "food"
  | "cafe"
  | "museum"
  | "landmark"
  | "nature"
  | "beach"
  | "stay"
  | "shopping"
  | "nightlife"
  | "other";

export interface Pin {
  id: string;
  name: string;
  /** İngilizce ad (Türkçe adla farklıysa). */
  nameEn?: string;
  lat: number;
  lng: number;
  status: PinStatus;
  /** Yemek, müze, doğa… Boşsa kategorisiz. */
  category?: PinCategory;
  country?: string;
  countryCode?: string;
  /** Bulunduğu şehir (elle yazıldıysa). Boşsa konumdan bulunur (bkz. lib/pinCity.ts). */
  city?: string;
  note?: string;
  visitedOn?: string; // YYYY-MM-DD
  /** Bağlı olduğu seyahat (Trip.id). */
  tripId?: string;
  /** Gezilen yere verilen puan (1–5). */
  rating?: number;
  /** "Tekrar giderim". */
  again?: boolean;
  /** Gidilecek yerin önceliği: 3 çok istiyorum, 2 orta, 1 bir gün. */
  priority?: 1 | 2 | 3;
  /** Pine eklenen fotoğraflar (Supabase Storage, sıkıştırılmış JPEG). */
  photos?: PinPhoto[];
  createdAt: string;
}

export interface PinPhoto {
  id: string;
  /** Storage yolu: "<sahip>/<pin>/<id>.jpg" */
  path: string;
  /** Küçük önizleme yolu. */
  thumb: string;
  w: number;
  h: number;
  /** Fotoğrafın çekildiği gün (EXIF'ten, YYYY-MM-DD); varış tarihi önerisinde kullanılır. */
  takenOn?: string;
}

/** Bütçe ve harcamalarda kullanılabilen para birimleri. */
export type Currency = "TRY" | "USD" | "EUR";

export type ExpenseCategory = "transport" | "stay" | "food" | "activity" | "shopping" | "other";

export interface Expense {
  id: string;
  title: string;
  amount: number;
  currency: string;
  category: ExpenseCategory;
  date?: string; // YYYY-MM-DD
  /** Ödeyen kişi (Traveler.id). Bütçe bölüşmede kullanılır. */
  paidBy?: string;
  /** Harcamanın bölüşüleceği kişiler (Traveler.id). Boşsa herkes. */
  splitWith?: string[];
}

/** Bütçe bölüşmede seyahatteki bir kişi. Hesabı olan ortaklarda id kullanıcı id'sidir. */
export interface Traveler {
  id: string;
  name: string;
}

export type TripDocKind = "flight" | "stay" | "ticket" | "visa" | "insurance" | "other";

/** Seyahate eklenen belge (Supabase Storage, "trip-docs" kovası). */
export interface TripDoc {
  id: string;
  name: string;
  /** Storage yolu: "<seyahat sahibi>/<seyahat id>/<id>.<uzantı>" */
  path: string;
  size: number;
  type: string;
  kind: TripDocKind;
  /** Rezervasyon kodu, koltuk vb. */
  note?: string;
  addedAt: string;
}

/** Ana şehir ya da seyahatin başladığı/bittiği yer (pin değildir, istatistiklere sayılmaz). */
export interface HomePlace {
  name: string;
  lat: number;
  lng: number;
  country?: string;
  countryCode?: string;
}

/** Hesaplaşmada bir kişinin diğerine yaptığı ödeme. */
export interface Settlement {
  id: string;
  from: string;
  to: string;
  amount: number;
  currency: string;
  at: string;
}

/** Seyahat hatırlatması. */
export interface Reminder {
  id: string;
  /** Yerel saat: YYYY-MM-DDTHH:mm */
  at: string;
  text: string;
  done?: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  /** "pack": bavul listesi, "todo": yapılacaklar. */
  list: "pack" | "todo";
  /** Görevi üstlenen kişi (kullanıcı ya da Traveler id'si) ve atandığı andaki adı. */
  assignee?: string;
  assigneeName?: string;
  /** Son tarih (YYYY-MM-DD). */
  due?: string;
  /** Tamamlayan kişi ve zamanı (ekipteki herkes "son gelişmeler"de görür). */
  doneBy?: string;
  doneByName?: string;
  doneAt?: string;
  /** Tamamlayanın girdiği ayrıntı: otel adı, uçuş kodu, rezervasyon no… */
  detail?: string;
  /** Göreve bağlı harcama (Trip.expenses içindeki id). */
  expenseId?: string;
}

/** Seyahat anketi: "Hangi otel?", "Hangi tarih?" Oylar ayrı tabloda (trip_poll_votes). */
export interface TripPoll {
  id: string;
  question: string;
  options: { id: string; text: string }[];
  /** Birden çok seçenek işaretlenebilir mi? */
  multi?: boolean;
  createdBy?: string;
  createdByName?: string;
  createdAt: string;
  /** Oylamaya kapatıldı mı? */
  closed?: boolean;
}

/** Rota süresi tahmininde kullanılan ulaşım şekli. "auto": mesafeye göre seçilir. */
export type TravelMode = "auto" | "car" | "bus" | "train" | "transit" | "walk" | "flight";

/** Bir bacağın ulaşım şekli ("auto" olmadan). */
export type LegMode = Exclude<TravelMode, "auto">;

/** Seyahatte daha önce uğranan bir yere yeniden gelme. */
export interface TripRevisit {
  id: string;
  /** Yeniden gelinen pin (bu seyahate bağlı olmalı). */
  pinId: string;
  /** Yeniden varış günü. */
  visitedOn?: string;
  addedAt: string;
}

/** Seyahat günlüğündeki bir seyahat. */
export interface Trip {
  id: string;
  title: string;
  /** "dream": henüz yapılmamış, hayal edilen/planlanan seyahat. Boşsa gerçekleşmiş seyahat. */
  kind?: "dream";
  /**
   * Yaklaşan ya da devam eden seyahatlere konur; seyahat bitince bağlı "gidilecek" yerleri kendiliğinden "Gittim" olur
   * ve işaret kalkar (bkz. lib/tripComplete.ts).
   */
  autoVisit?: true;
  /** Profildeki "hayalindeki yer"den oluşturulduysa o yerin anahtarı (lib/dream.ts dreamKey). */
  dreamOf?: string;
  /** Hazır rotadan eklendiyse o rotanın id'si (lib/readyTrips.ts). */
  templateId?: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  notes?: string;
  /** Eski sürümden kalan toplam tutar (gerçekleşmişte harcama, hayalde bütçe). Yeni kayıtlarda budget/expenses kullanılır. */
  expense?: number;
  currency?: string;
  /** Planlanan bütçe. */
  budget?: number;
  budgetCurrency?: string;
  /** Harcama kalemleri. */
  expenses?: Expense[];
  /** Bavul ve yapılacaklar listesi. */
  checklist?: ChecklistItem[];
  travelMode?: TravelMode;
  /** Durak durak seçilen ulaşım: varılan durağın id'si → ulaşım. Seçilmeyenlerde travelMode geçerli. */
  legModes?: Record<string, LegMode>;
  /** true ise ana şehirden gidiş ve dönüş toplam km'ye katılmaz (çizgide yine görünür). */
  homeKmOff?: boolean;
  /** Rota sırası (pin id'leri). Boşsa tarihe göre sıralanır. */
  pinOrder?: string[];
  /**
   * Günübirlik (kalışsız, git-gel) duraklar: durağın pin id'si → konaklanan yerin (üssün) pin id'si.
   * Günübirlik durak gece saymaz, üssün kalışını bölmez; rota üsten gidip üsse döner.
   */
  dayTrips?: Record<string, string>;
  /**
   * Aynı yere seyahat içinde yeniden uğrama: Saraybosna → Belgrad → yine Saraybosna. Pin tek kalır (istatistikte bir kez
   * sayılır); rotada "__again-<id>" kimlikli ayrı bir durak olarak yer alır.
   */
  revisits?: TripRevisit[];
  /** Bütçeyi bölüşen kişiler. */
  travelers?: Traveler[];
  /** Bilet, rezervasyon gibi belgeler. */
  documents?: TripDoc[];
  reminders?: Reminder[];
  /** Rotanın başladığı yer. Boşsa profildeki ana şehir, "none" ise başlangıç noktası yok. */
  startFrom?: HomePlace | "none";
  /** Rotanın bittiği yer. Boşsa profildeki ana şehir, "none" ise bitiş noktası yok. */
  endAt?: HomePlace | "none";
  /** Hesaplaşmada "ödendi" diye kapatılan ödemeler. */
  settlements?: Settlement[];
  /** Ekip anketleri. */
  polls?: TripPoll[];
  createdAt: string;
}

export interface PlanStop {
  name: string;
  description: string;
  lat: number;
  lng: number;
  time_of_day: "sabah" | "öğle" | "akşam";
}

export interface PlanDay {
  day: number;
  title: string;
  stops: PlanStop[];
}

export interface TripPlan {
  title: string;
  summary: string;
  days: PlanDay[];
  tips: string[];
}

export interface SavedPlan {
  id: string;
  createdAt: string;
  request: PlanRequest;
  plan: TripPlan;
}

export interface PlanRequest {
  destination: string;
  days: number;
  interests: string[];
  pace: "rahat" | "dengeli" | "yoğun";
  notes?: string;
}
