export type PinStatus = "visited" | "wishlist";

export interface Pin {
  id: string;
  name: string;
  /** İngilizce ad (Türkçe adla farklıysa). */
  nameEn?: string;
  lat: number;
  lng: number;
  status: PinStatus;
  country?: string;
  countryCode?: string;
  note?: string;
  visitedOn?: string; // YYYY-MM-DD
  /** Bağlı olduğu seyahat (Trip.id). */
  tripId?: string;
  createdAt: string;
}

/** Seyahat günlüğündeki bir seyahat. */
export interface Trip {
  id: string;
  title: string;
  /** "dream": henüz yapılmamış, hayal edilen/planlanan seyahat. Boşsa gerçekleşmiş seyahat. */
  kind?: "dream";
  /** Hazır rotadan eklendiyse o rotanın id'si (lib/readyTrips.ts). */
  templateId?: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  notes?: string;
  /** Toplam harcama. */
  expense?: number;
  currency?: string;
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
