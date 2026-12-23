import { foldText } from "./cities";
import { haversineKm } from "./route";
import type { Pin } from "./types";

interface Place {
  name: string;
  nameEn?: string;
  lat: number;
  lng: number;
  category?: string;
}

const names = (p: Place) => [p.name, p.nameEn].filter(Boolean).map((n) => foldText(n!));

/**
 * Eklenmek istenen yer listede zaten var mı? Aynı adlı şehir 25 km, aynı adlı başka bir yer 1 km içindeyse aynı yer sayılır.
 * Zincir mağaza gibi aynı adlı uzak yerler ve yan yana duran farklı adlı yerler ayrı kalır.
 */
export function findDuplicatePin(place: Place, pins: Pin[]): Pin | undefined {
  const wanted = names(place);
  return pins.find((p) => {
    if (!names(p).some((n) => wanted.includes(n))) return false;
    const km = haversineKm(p, place);
    return km <= (p.category === "city" || place.category === "city" ? 25 : 1);
  });
}
