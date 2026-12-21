// Ülke başına yerel ipuçları: priz tipi, Türk vatandaşı için vize durumu, saat farkı, acil numaralar, trafik yönü.
// Statik veri; vize kuralları sık değiştiği için uygulama her zaman resmi kaynağa (konsolosluk.gov.tr) yönlendirir.
// Vize bilgisi umuma mahsus (bordo) pasaport içindir. Saat farkı IANA saat dilimiyle tarayıcıda hesaplanır (yaz saati dahil).
// Son genel kontrol: Aralık 2026, Dışişleri Bakanlığı "Türk Vatandaşlarının Tabi Olduğu Vize Uygulamaları" sayfasına göre.

export type VisaKind = "free" | "id" | "evisa" | "arrival" | "required" | "home";

export interface LocalTips {
  /** Priz tipleri (IEC harfleri). */
  plugs: string;
  /** Şebeke gerilimi (V). */
  volts: number;
  visa: VisaKind;
  /** Vize ayrıntısı: süre, koşul. */
  visaNote?: string;
  /** Saat dilimi (birden çok dilimi olan ülkelerde başlıcaları). */
  zones: { tz: string; label?: string }[];
  /** Acil numaralar: [ne, numara]. */
  emergency: [string, string][];
  /** Trafik soldan akıyorsa true. */
  leftHand?: boolean;
}

export const VISA_LABELS: Record<VisaKind, string> = {
  free: "Vizesiz (pasaportla)",
  id: "Vizesiz, kimlik kartıyla da girilir",
  evisa: "e-Vize (internetten, önceden)",
  arrival: "Kapıda vize",
  required: "Vize gerekli",
  home: "Yurt içi",
};

/** Avrupa'da ortak acil numara. */
const EU112: [string, string][] = [["Acil (tümü)", "112"]];

const schengen = (tz: string, plugs = "C, F", extra?: Partial<LocalTips>): LocalTips => ({
  plugs,
  volts: 230,
  visa: "required",
  visaNote: "Schengen vizesi. Bir Schengen vizesiyle tüm Schengen ülkelerine girilir (180 günde 90 gün).",
  zones: [{ tz }],
  emergency: EU112,
  ...extra,
});

export const LOCAL_TIPS: Record<string, LocalTips> = {
  TR: { plugs: "C, F", volts: 230, visa: "home", zones: [{ tz: "Europe/Istanbul" }], emergency: [["Acil (tümü)", "112"]] },
  XC: {
    plugs: "G",
    volts: 230,
    visa: "id",
    visaNote: "Yeni tip çipli kimlik kartı yeterli; eski nüfus cüzdanı kabul edilmez.",
    zones: [{ tz: "Europe/Istanbul" }],
    emergency: [["Polis", "155"], ["Ambulans", "112"], ["İtfaiye", "199"]],
    leftHand: true,
  },

  // Schengen
  AT: schengen("Europe/Vienna"),
  BE: schengen("Europe/Brussels", "C, E"),
  BG: schengen("Europe/Sofia"),
  HR: schengen("Europe/Zagreb"),
  CZ: schengen("Europe/Prague", "C, E"),
  DK: schengen("Europe/Copenhagen", "C, E, F, K"),
  EE: schengen("Europe/Tallinn"),
  FI: schengen("Europe/Helsinki"),
  FR: schengen("Europe/Paris", "C, E"),
  DE: schengen("Europe/Berlin"),
  GR: schengen("Europe/Athens", "C, F", {
    visaNote:
      "Schengen vizesi. Midilli, Sakız, Sisam, Rodos, İstanköy gibi bazı adalarda dönem dönem kapıda ekspres vize uygulanır; gitmeden durumuna bak.",
  }),
  HU: schengen("Europe/Budapest"),
  IS: schengen("Atlantic/Reykjavik"),
  IT: schengen("Europe/Rome", "C, F, L"),
  LV: schengen("Europe/Riga"),
  LT: schengen("Europe/Vilnius"),
  LU: schengen("Europe/Luxembourg"),
  MT: schengen("Europe/Malta", "G", { leftHand: true }),
  NL: schengen("Europe/Amsterdam"),
  NO: schengen("Europe/Oslo"),
  PL: schengen("Europe/Warsaw", "C, E"),
  PT: schengen("Europe/Lisbon"),
  RO: schengen("Europe/Bucharest"),
  SK: schengen("Europe/Bratislava", "C, E"),
  SI: schengen("Europe/Ljubljana"),
  ES: schengen("Europe/Madrid"),
  SE: schengen("Europe/Stockholm"),
  CH: schengen("Europe/Zurich", "C, J"),

  // Avrupa (Schengen dışı)
  GB: {
    plugs: "G",
    volts: 230,
    visa: "required",
    visaNote: "İngiltere ziyaretçi vizesi.",
    zones: [{ tz: "Europe/London" }],
    emergency: [["Acil (tümü)", "999 / 112"]],
    leftHand: true,
  },
  IE: {
    plugs: "G",
    volts: 230,
    visa: "required",
    visaNote: "İrlanda vizesi (Schengen vizesi geçmez).",
    zones: [{ tz: "Europe/Dublin" }],
    emergency: [["Acil (tümü)", "112 / 999"]],
    leftHand: true,
  },
  CY: {
    plugs: "G",
    volts: 230,
    visa: "required",
    visaNote: "Güney Kıbrıs ulusal vizesi gerekir.",
    zones: [{ tz: "Asia/Nicosia" }],
    emergency: EU112,
    leftHand: true,
  },
  GE: { plugs: "C, F", volts: 220, visa: "id", visaNote: "Yeni tip çipli kimlik kartıyla girilir, 1 yıla kadar kalış. 1 Ocak 2026'dan beri seyahat sağlık sigortası zorunlu.", zones: [{ tz: "Asia/Tbilisi" }], emergency: [["Acil (tümü)", "112"]] },
  AZ: { plugs: "C, F", volts: 220, visa: "id", visaNote: "90 güne kadar vizesiz. Türkiye'den doğrudan turistik gidişte yeni tip kimlik kartı yeterli; 15 günü aşan kalışta adres kaydı gerekir.", zones: [{ tz: "Asia/Baku" }], emergency: [["Acil (tümü)", "112"], ["Polis", "102"], ["Ambulans", "103"]] },
  UA: { plugs: "C, F", volts: 230, visa: "id", visaNote: "180 günde 90 güne kadar vizesiz. Seyahat Türkiye'den başlıyorsa çipli kimlik kartı yeterli; aktarmalı yolculukta pasaport gerekebilir.", zones: [{ tz: "Europe/Kyiv" }], emergency: [["Acil (tümü)", "112"], ["Polis", "102"], ["Ambulans", "103"]] },
  MD: { plugs: "C, F", volts: 230, visa: "id", visaNote: "180 günde 90 güne kadar vizesiz; yeni tip kimlik kartı yeterli. AB uyumu nedeniyle vize politikası gözden geçiriliyor, gitmeden kontrol et.", zones: [{ tz: "Europe/Chisinau" }], emergency: [["Acil (tümü)", "112"]] },
  RU: {
    plugs: "C, F",
    volts: 220,
    visa: "evisa",
    visaNote: "Bordo pasaporta vize gerekir. En az 4 gün önce başvurulan e-Vize ile 30 güne kadar kalınır.",
    zones: [{ tz: "Europe/Moscow", label: "Moskova" }, { tz: "Asia/Yekaterinburg", label: "Yekaterinburg" }, { tz: "Asia/Vladivostok", label: "Vladivostok" }],
    emergency: [["Acil (tümü)", "112"], ["Polis", "102"], ["Ambulans", "103"]],
  },
  AL: { plugs: "C, F", volts: 230, visa: "free", visaNote: "90 güne kadar vizesiz. Kimlik kartıyla girilmez, pasaport gerekir.", zones: [{ tz: "Europe/Tirane" }], emergency: [["Acil", "112"], ["Polis", "129"], ["Ambulans", "127"]] },
  BA: { plugs: "C, F", volts: 230, visa: "free", visaNote: "180 günde 90 güne kadar vizesiz. Kimlik kartıyla girilmez, pasaport gerekir.", zones: [{ tz: "Europe/Sarajevo" }], emergency: [["Polis", "122"], ["Ambulans", "124"], ["İtfaiye", "123"]] },
  RS: { plugs: "C, F", volts: 230, visa: "free", visaNote: "180 günde 90 güne kadar vizesiz. Kimlik kartıyla girilmez, pasaport gerekir. (Kimlikle seyahat anlaşması henüz yürürlükte değil.)", zones: [{ tz: "Europe/Belgrade" }], emergency: [["Acil", "112"], ["Polis", "192"], ["Ambulans", "194"]] },
  MK: { plugs: "C, F", volts: 230, visa: "free", visaNote: "90 güne kadar vizesiz. Kimlik kartıyla girilmez, pasaport gerekir.", zones: [{ tz: "Europe/Skopje" }], emergency: [["Acil", "112"], ["Polis", "192"], ["Ambulans", "194"]] },
  ME: { plugs: "C, F", volts: 230, visa: "required", visaNote: "1 Kasım 2026'dan beri vize gerekir. Geçerli Schengen, ABD, İngiltere, Kanada, Avustralya, Japonya, İrlanda ya da Yeni Zelanda vizesi veya oturumu olanlar 30 güne kadar vizesiz girer.", zones: [{ tz: "Europe/Podgorica" }], emergency: [["Acil", "112"], ["Polis", "122"], ["Ambulans", "124"]] },
  XK: { plugs: "C, F", volts: 230, visa: "free", visaNote: "180 günde 90 güne kadar vizesiz. Kimlik kartıyla girilmez, pasaport gerekir.", zones: [{ tz: "Europe/Belgrade" }], emergency: [["Acil", "112"], ["Polis", "192"], ["Ambulans", "194"]] },

  // Kuzey Amerika
  US: {
    plugs: "A, B",
    volts: 120,
    visa: "required",
    visaNote: "ABD turist vizesi (B1/B2); konsolosluk görüşmesi gerekir.",
    zones: [{ tz: "America/New_York", label: "New York" }, { tz: "America/Chicago", label: "Chicago" }, { tz: "America/Los_Angeles", label: "Los Angeles" }],
    emergency: [["Acil (tümü)", "911"]],
  },
  CA: {
    plugs: "A, B",
    volts: 120,
    visa: "required",
    visaNote: "Kanada vizesi. Son 10 yılda Kanada vizesi almış ya da geçerli ABD vizesi olanlar uçakla gelişte eTA ile girebilir.",
    zones: [{ tz: "America/Toronto", label: "Toronto" }, { tz: "America/Vancouver", label: "Vancouver" }],
    emergency: [["Acil (tümü)", "911"]],
  },
  MX: {
    plugs: "A, B",
    volts: 127,
    visa: "required",
    visaNote: "Meksika vizesi. Uçakla gidişte INM sitesinden 30 günlük tek girişli e-Vize alınabilir. Geçerli ABD, Kanada, İngiltere, Japonya ya da Schengen vizesi veya oturumu olanlar vizesiz girebilir.",
    zones: [{ tz: "America/Mexico_City", label: "Mexico City" }, { tz: "America/Cancun", label: "Cancún" }],
    emergency: [["Acil (tümü)", "911"]],
  },
  CU: { plugs: "A, B, C, L", volts: 110, visa: "required", visaNote: "Turist kartı (tarjeta del turista) gerekir; havayolu ya da acenteden alınır. Uçuştan en geç 48 saat önce D'Viajeros formu doldurulur.", zones: [{ tz: "America/Havana" }], emergency: [["Polis", "106"], ["Ambulans", "104"], ["İtfaiye", "105"]] },

  // Güney Amerika
  BR: {
    plugs: "N, C",
    volts: 127,
    visa: "free",
    visaNote: "90 güne kadar vizesiz.",
    zones: [{ tz: "America/Sao_Paulo", label: "São Paulo / Rio" }, { tz: "America/Manaus", label: "Manaus" }],
    emergency: [["Polis", "190"], ["Ambulans", "192"], ["İtfaiye", "193"]],
  },
  AR: { plugs: "I, C", volts: 220, visa: "free", visaNote: "90 güne kadar vizesiz.", zones: [{ tz: "America/Argentina/Buenos_Aires" }], emergency: [["Acil", "911"], ["Ambulans", "107"]] },
  CL: { plugs: "C, L", volts: 220, visa: "free", visaNote: "90 güne kadar vizesiz.", zones: [{ tz: "America/Santiago" }], emergency: [["Polis", "133"], ["Ambulans", "131"], ["İtfaiye", "132"]] },
  CO: { plugs: "A, B", volts: 110, visa: "free", visaNote: "90 güne kadar vizesiz; gelişten önce çevrimiçi Check-MIG formu doldurulur.", zones: [{ tz: "America/Bogota" }], emergency: [["Acil (tümü)", "123"]] },

  // Asya
  JP: { plugs: "A, B", volts: 100, visa: "free", visaNote: "90 güne kadar vizesiz.", zones: [{ tz: "Asia/Tokyo" }], emergency: [["Polis", "110"], ["Ambulans ve itfaiye", "119"]], leftHand: true },
  KR: { plugs: "C, F", volts: 220, visa: "free", visaNote: "90 güne kadar vizesiz; uçuştan önce K-ETA başvurusu gerekir.", zones: [{ tz: "Asia/Seoul" }], emergency: [["Polis", "112"], ["Ambulans ve itfaiye", "119"], ["Turist hattı", "1330"]] },
  CN: { plugs: "A, C, I", volts: 220, visa: "required", visaNote: "Çin vizesi gerekir.", zones: [{ tz: "Asia/Shanghai" }], emergency: [["Polis", "110"], ["Ambulans", "120"], ["İtfaiye", "119"]] },
  HK: { plugs: "G", volts: 220, visa: "free", visaNote: "90 güne kadar vizesiz; pasaport en az 6 ay geçerli olmalı (Çin anakarası vizesi ayrıdır).", zones: [{ tz: "Asia/Hong_Kong" }], emergency: [["Acil (tümü)", "999"]], leftHand: true },
  TH: {
    plugs: "A, B, C, O",
    volts: 230,
    visa: "free",
    visaNote: "30 güne kadar vizesiz (15 Eylül 2026'dan beri). Gelişten önce çevrimiçi TDAC varış kartı doldurulur.",
    zones: [{ tz: "Asia/Bangkok" }],
    emergency: [["Polis", "191"], ["Ambulans", "1669"], ["Turist polisi", "1155"]],
    leftHand: true,
  },
  VN: { plugs: "A, C", volts: 220, visa: "evisa", visaNote: "e-Vize, 90 güne kadar.", zones: [{ tz: "Asia/Ho_Chi_Minh" }], emergency: [["Polis", "113"], ["Ambulans", "115"], ["İtfaiye", "114"]] },
  ID: { plugs: "C, F", volts: 230, visa: "free", visaNote: "30 güne kadar vizesiz; gelişten önce All Indonesia (allindonesia.imigrasi.go.id) kaydı yapılır, QR kod girişte gösterilir. Bali'de ayrıca turist vergisi alınır.", zones: [{ tz: "Asia/Jakarta", label: "Cakarta" }, { tz: "Asia/Makassar", label: "Bali" }], emergency: [["Acil (tümü)", "112"], ["Polis", "110"], ["Ambulans", "118"]], leftHand: true },
  MY: { plugs: "G", volts: 240, visa: "free", visaNote: "Girişte ücretsiz 90 günlük izin verilir; gelişten önce çevrimiçi MDAC kartı doldurulur.", zones: [{ tz: "Asia/Kuala_Lumpur" }], emergency: [["Acil (tümü)", "999"]], leftHand: true },
  SG: { plugs: "G", volts: 230, visa: "free", visaNote: "30 güne kadar vizesiz (başvuruyla 90 güne uzatılabilir); gelişten önce SG Arrival Card doldurulur.", zones: [{ tz: "Asia/Singapore" }], emergency: [["Polis", "999"], ["Ambulans ve itfaiye", "995"]], leftHand: true },
  PH: { plugs: "A, B, C", volts: 220, visa: "free", visaNote: "30 güne kadar vizesiz; eTravel kaydı gerekir.", zones: [{ tz: "Asia/Manila" }], emergency: [["Acil (tümü)", "911"]] },
  IN: { plugs: "C, D, M", volts: 230, visa: "evisa", visaNote: "e-Vize.", zones: [{ tz: "Asia/Kolkata" }], emergency: [["Acil (tümü)", "112"]], leftHand: true },
  LK: { plugs: "D, G, M", volts: 230, visa: "evisa", visaNote: "25 Mayıs 2026'dan beri gelişten önce internetten ücretsiz 30 günlük turist vizesi alınır.", zones: [{ tz: "Asia/Colombo" }], emergency: [["Polis", "119"], ["Ambulans", "1990"]], leftHand: true },
  MV: { plugs: "D, G, J, K, L", volts: 230, visa: "arrival", visaNote: "Kapıda ücretsiz 30 günlük vize; gelişten önce IMUGA formu doldurulur.", zones: [{ tz: "Indian/Maldives" }], emergency: [["Polis", "119"], ["Ambulans", "102"]], leftHand: true },
  NP: { plugs: "C, D, M", volts: 230, visa: "arrival", visaNote: "Kapıda ücretli vize.", zones: [{ tz: "Asia/Kathmandu" }], emergency: [["Polis", "100"], ["Ambulans", "102"], ["Turist polisi", "1144"]], leftHand: true },
  AE: {
    plugs: "G",
    volts: 230,
    visa: "evisa",
    visaNote: "Gitmeden önce vize (havayolu, otel ya da e-Vize). Geçerli ABD vizesi, İngiltere ya da AB oturumu olanlara kapıda vize.",
    zones: [{ tz: "Asia/Dubai" }],
    emergency: [["Polis", "999"], ["Ambulans", "998"], ["İtfaiye", "997"]],
  },
  QA: { plugs: "G, D", volts: 240, visa: "free", visaNote: "180 günde 90 güne kadar vizesiz.", zones: [{ tz: "Asia/Qatar" }], emergency: [["Acil (tümü)", "999"]] },
  OM: { plugs: "G", volts: 240, visa: "free", visaNote: "Her girişte 30 güne kadar vizesiz (180 günde en fazla 90 gün).", zones: [{ tz: "Asia/Muscat" }], emergency: [["Acil (tümü)", "9999"]] },
  SA: { plugs: "G", volts: 230, visa: "evisa", visaNote: "Turist e-Vizesi.", zones: [{ tz: "Asia/Riyadh" }], emergency: [["Acil (tümü)", "911"], ["Polis", "999"], ["Ambulans", "997"]] },
  JO: { plugs: "C, D, F, G, J", volts: 230, visa: "free", visaNote: "180 günde 90 güne kadar vizesiz. Jordan Pass, birçok müze ve Petra girişini kapsar.", zones: [{ tz: "Asia/Amman" }], emergency: [["Acil (tümü)", "911"]] },
  IR: { plugs: "C, F", volts: 220, visa: "free", visaNote: "90 güne kadar vizesiz. Resmî uyarılar için Dışişleri'nin seyahat duyurularına bak.", zones: [{ tz: "Asia/Tehran" }], emergency: [["Polis", "110"], ["Ambulans", "115"], ["İtfaiye", "125"]] },
  UZ: { plugs: "C, F", volts: 220, visa: "free", visaNote: "30 güne kadar vizesiz; 3 günü aşan kalışta kayıt gerekir.", zones: [{ tz: "Asia/Tashkent" }], emergency: [["Polis", "102"], ["Ambulans", "103"], ["İtfaiye", "101"]] },
  KZ: { plugs: "C, F", volts: 220, visa: "free", visaNote: "180 günde 90 güne kadar vizesiz. 1 Kasım 2026'dan beri gidişten en az 72 saat önce ücretsiz elektronik izin (qazeta.kz) alınır; 1 Temmuz 2027'den itibaren zorunlu.", zones: [{ tz: "Asia/Almaty" }], emergency: [["Acil (tümü)", "112"], ["Polis", "102"], ["Ambulans", "103"]] },

  // Afrika
  EG: { plugs: "C, F", volts: 220, visa: "arrival", visaNote: "Kapıda vize alınır (önceden e-Vize de alınabilir).", zones: [{ tz: "Africa/Cairo" }], emergency: [["Polis", "122"], ["Ambulans", "123"], ["Turist polisi", "126"]] },
  MA: { plugs: "C, E", volts: 220, visa: "free", visaNote: "90 güne kadar vizesiz.", zones: [{ tz: "Africa/Casablanca" }], emergency: [["Polis", "19"], ["Ambulans ve itfaiye", "15"], ["Cep telefonundan", "112"]] },
  TN: { plugs: "C, E", volts: 230, visa: "free", visaNote: "90 güne kadar vizesiz.", zones: [{ tz: "Africa/Tunis" }], emergency: [["Polis", "197"], ["Ambulans", "190"], ["İtfaiye", "198"]] },
  KE: { plugs: "G", volts: 240, visa: "evisa", visaNote: "Gelişten önce eTA (elektronik seyahat izni).", zones: [{ tz: "Africa/Nairobi" }], emergency: [["Acil (tümü)", "999 / 112"]], leftHand: true },
  TZ: { plugs: "D, G", volts: 230, visa: "evisa", visaNote: "e-Vize (Zanzibar dahil); Zanzibar'da ayrıca zorunlu seyahat sigortası.", zones: [{ tz: "Africa/Dar_es_Salaam" }], emergency: [["Acil (tümü)", "112"]], leftHand: true },

  // Okyanusya
  AU: {
    plugs: "I",
    volts: 230,
    visa: "required",
    visaNote: "Avustralya ziyaretçi vizesi (çevrimiçi başvuru).",
    zones: [{ tz: "Australia/Sydney", label: "Sidney" }, { tz: "Australia/Perth", label: "Perth" }],
    emergency: [["Acil (tümü)", "000"]],
    leftHand: true,
  },
  NZ: { plugs: "I", volts: 230, visa: "required", visaNote: "Yeni Zelanda ziyaretçi vizesi (çevrimiçi başvuru).", zones: [{ tz: "Pacific/Auckland" }], emergency: [["Acil (tümü)", "111"]], leftHand: true },
};

/**
 * Türkiye'deki fişler (C ince iki uçlu, F topraklı Schuko) bu prizlere uyar mı?
 * "yes": C/E/F prizi var. "partial": yalnızca ince iki uçlu (C) fiş girer (J, K, L, N). "no": dönüştürücü gerekir.
 */
export function plugFit(t: LocalTips): "yes" | "partial" | "no" {
  const set = new Set(t.plugs.split(/[,\s]+/).filter(Boolean));
  if (["C", "E", "F"].some((x) => set.has(x))) return "yes";
  if (["J", "K", "L", "N"].some((x) => set.has(x))) return "partial";
  return "no";
}

/** Saat diliminin şu anki UTC farkı (dakika). */
function offsetMinutes(tz: string, at = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(at);
    const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
    const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
    if (!m) return 0;
    return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
  } catch {
    return 0;
  }
}

/** Türkiye saatine göre fark: "+6 sa", "−1 sa", "Aynı saat", "+5,5 sa". */
export function timeDiffText(tz: string, at = new Date()) {
  const diff = offsetMinutes(tz, at) - offsetMinutes("Europe/Istanbul", at);
  if (diff === 0) return "Türkiye ile aynı saat";
  const h = Math.abs(diff) / 60;
  const s = Number.isInteger(h) ? String(h) : h.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  return `Türkiye'den ${s} saat ${diff > 0 ? "ileri" : "geri"}`;
}

/** Saat dilimindeki şu anki saat (SS:dd). */
export function localClock(tz: string, at = new Date()) {
  try {
    return at.toLocaleTimeString("tr-TR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export const VISA_SOURCE_URL = "https://www.konsolosluk.gov.tr/";
