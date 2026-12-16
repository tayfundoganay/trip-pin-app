// Profilde seçilebilen diller ve konuşuldukları ülkeler.
// Ülke listeleri resmî dil ya da halkın büyük kısmının konuştuğu dil esas alınarak hazırlanmıştır;
// seyahat önerilerinde ve yerel ipuçlarında "orada anlaşabilir misin?" sorusu için kullanılır.

import { foldText } from "./cities";

export interface Language {
  code: string;
  /** Türkçe adı. */
  name: string;
  /** Eski serbest metinleri tanımak için başka yazımlar (İngilizce ad, kendi dilindeki ad). */
  aliases: string[];
  /** Bu dilin resmî ya da yaygın olduğu ülkeler (ISO kodları). İlk sıradaki, dilin "ana" ülkesidir. */
  countries: string[];
}

export const LANGUAGES: Language[] = [
  { code: "tr", name: "Türkçe", aliases: ["turkish", "turkce"], countries: ["TR", "XC", "CY"] },
  { code: "en", name: "İngilizce", aliases: ["english", "ingilizce"], countries: ["GB", "US", "IE", "CA", "AU", "NZ", "MT", "SG", "ZA", "IN", "PH", "JM", "BS", "BB", "TT", "KE", "NG", "GH", "UG", "TZ", "ZM", "ZW", "BW", "NA", "MU", "SC", "FJ", "BZ", "GY", "LR", "SL", "GM", "RW", "MW", "PK", "AG", "LC", "VC", "GD", "KN", "DM", "PG", "SB", "VU", "WS", "TO", "KI", "MH", "PW", "FM", "NR", "TV", "SS", "LS", "SZ", "CM", "GI", "BM", "KY", "VG", "VI", "PR", "GU", "HK"] },
  { code: "de", name: "Almanca", aliases: ["german", "deutsch"], countries: ["DE", "AT", "CH", "LI", "LU", "BE"] },
  { code: "fr", name: "Fransızca", aliases: ["french", "francais"], countries: ["FR", "BE", "CH", "LU", "MC", "CA", "SN", "CI", "ML", "BF", "NE", "TD", "CM", "CG", "CD", "GA", "GN", "BJ", "TG", "MG", "HT", "RW", "BI", "DJ", "KM", "SC", "VU", "CF", "GQ", "MA", "DZ", "TN", "LB", "MU"] },
  { code: "es", name: "İspanyolca", aliases: ["spanish", "espanol", "ispanyolca"], countries: ["ES", "MX", "AR", "CO", "PE", "VE", "CL", "EC", "GT", "CU", "BO", "DO", "HN", "PY", "SV", "NI", "CR", "PA", "UY", "PR", "GQ"] },
  { code: "it", name: "İtalyanca", aliases: ["italian", "italiano", "italyanca"], countries: ["IT", "SM", "VA", "CH", "MT"] },
  { code: "pt", name: "Portekizce", aliases: ["portuguese", "portugues"], countries: ["PT", "BR", "AO", "MZ", "CV", "GW", "ST", "TL", "MO"] },
  { code: "ru", name: "Rusça", aliases: ["russian", "rusca"], countries: ["RU", "BY", "KZ", "KG", "UA", "MD", "UZ", "TJ", "TM", "AM", "AZ", "GE", "LV", "EE"] },
  { code: "ar", name: "Arapça", aliases: ["arabic", "arapca"], countries: ["SA", "EG", "AE", "QA", "KW", "BH", "OM", "YE", "JO", "LB", "SY", "IQ", "PS", "MA", "DZ", "TN", "LY", "SD", "MR", "DJ", "KM", "SO", "TD"] },
  { code: "nl", name: "Felemenkçe", aliases: ["dutch", "hollandaca", "flemenkce", "nederlands"], countries: ["NL", "BE", "SR", "AW", "CW", "SX"] },
  { code: "el", name: "Yunanca", aliases: ["greek", "yunanca", "rumca"], countries: ["GR", "CY"] },
  { code: "az", name: "Azerbaycan Türkçesi", aliases: ["azerbaijani", "azerice", "azerbaycanca"], countries: ["AZ"] },
  { code: "ku", name: "Kürtçe", aliases: ["kurdish", "kurtce"], countries: ["IQ", "TR"] },
  { code: "fa", name: "Farsça", aliases: ["persian", "farsi", "farsca"], countries: ["IR", "AF", "TJ"] },
  { code: "he", name: "İbranice", aliases: ["hebrew", "ibranice"], countries: ["IL"] },
  { code: "zh", name: "Çince", aliases: ["chinese", "mandarin", "cince"], countries: ["CN", "TW", "SG", "HK", "MO"] },
  { code: "ja", name: "Japonca", aliases: ["japanese", "japonca"], countries: ["JP"] },
  { code: "ko", name: "Korece", aliases: ["korean", "korece"], countries: ["KR", "KP"] },
  { code: "hi", name: "Hintçe", aliases: ["hindi", "hintce"], countries: ["IN"] },
  { code: "ur", name: "Urduca", aliases: ["urdu", "urduca"], countries: ["PK"] },
  { code: "bn", name: "Bengalce", aliases: ["bengali", "bengalce"], countries: ["BD"] },
  { code: "id", name: "Endonezce", aliases: ["indonesian", "endonezce", "malay", "malayca"], countries: ["ID", "MY", "BN", "SG"] },
  { code: "th", name: "Tayca", aliases: ["thai", "tayca"], countries: ["TH"] },
  { code: "vi", name: "Vietnamca", aliases: ["vietnamese", "vietnamca"], countries: ["VN"] },
  { code: "pl", name: "Lehçe", aliases: ["polish", "lehce", "polonyaca"], countries: ["PL"] },
  { code: "cs", name: "Çekçe", aliases: ["czech", "cekce"], countries: ["CZ"] },
  { code: "sk", name: "Slovakça", aliases: ["slovak", "slovakca"], countries: ["SK"] },
  { code: "hu", name: "Macarca", aliases: ["hungarian", "macarca"], countries: ["HU"] },
  { code: "ro", name: "Rumence", aliases: ["romanian", "rumence"], countries: ["RO", "MD"] },
  { code: "bg", name: "Bulgarca", aliases: ["bulgarian", "bulgarca"], countries: ["BG"] },
  { code: "sh", name: "Boşnakça / Sırpça / Hırvatça", aliases: ["bosnian", "serbian", "croatian", "bosnakca", "sirpca", "hirvatca", "montenegrin"], countries: ["BA", "RS", "HR", "ME", "XK"] },
  { code: "sl", name: "Slovence", aliases: ["slovenian", "slovence"], countries: ["SI"] },
  { code: "mk", name: "Makedonca", aliases: ["macedonian", "makedonca"], countries: ["MK"] },
  { code: "sq", name: "Arnavutça", aliases: ["albanian", "arnavutca"], countries: ["AL", "XK", "MK"] },
  { code: "uk", name: "Ukraynaca", aliases: ["ukrainian", "ukraynaca"], countries: ["UA"] },
  { code: "ka", name: "Gürcüce", aliases: ["georgian", "gurcuce"], countries: ["GE"] },
  { code: "hy", name: "Ermenice", aliases: ["armenian", "ermenice"], countries: ["AM"] },
  { code: "kk", name: "Kazakça", aliases: ["kazakh", "kazakca"], countries: ["KZ"] },
  { code: "uz", name: "Özbekçe", aliases: ["uzbek", "ozbekce"], countries: ["UZ"] },
  { code: "ky", name: "Kırgızca", aliases: ["kyrgyz", "kirgizca"], countries: ["KG"] },
  { code: "tk", name: "Türkmence", aliases: ["turkmen", "turkmence"], countries: ["TM"] },
  { code: "sv", name: "İsveççe", aliases: ["swedish", "isvecce"], countries: ["SE", "FI"] },
  { code: "no", name: "Norveççe", aliases: ["norwegian", "norvecce"], countries: ["NO"] },
  { code: "da", name: "Danca", aliases: ["danish", "danca"], countries: ["DK", "GL", "FO"] },
  { code: "fi", name: "Fince", aliases: ["finnish", "fince"], countries: ["FI"] },
  { code: "is", name: "İzlandaca", aliases: ["icelandic", "izlandaca"], countries: ["IS"] },
  { code: "et", name: "Estonca", aliases: ["estonian", "estonca"], countries: ["EE"] },
  { code: "lv", name: "Letonca", aliases: ["latvian", "letonca"], countries: ["LV"] },
  { code: "lt", name: "Litvanca", aliases: ["lithuanian", "litvanca"], countries: ["LT"] },
  { code: "sw", name: "Svahili", aliases: ["swahili", "svahilice"], countries: ["TZ", "KE", "UG"] },
  { code: "am", name: "Amharca", aliases: ["amharic", "amharca"], countries: ["ET"] },
  { code: "tl", name: "Filipince", aliases: ["filipino", "tagalog", "filipince"], countries: ["PH"] },
  { code: "mn", name: "Moğolca", aliases: ["mongolian", "mogolca"], countries: ["MN"] },
  { code: "ne", name: "Nepalce", aliases: ["nepali", "nepalce"], countries: ["NP"] },
  { code: "km", name: "Kmerce", aliases: ["khmer", "kmerce"], countries: ["KH"] },
  { code: "sgn", name: "İşaret dili", aliases: ["sign language", "isaret dili"], countries: [] },
];

export const LANGUAGE_BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));

export const languageName = (code: string) => LANGUAGE_BY_CODE.get(code)?.name ?? code;

const collator = new Intl.Collator("tr");
/** Seçim listesi: önce en çok kullanılanlar, sonra alfabetik. */
const POPULAR = ["tr", "en", "de", "fr", "es", "ar", "ru", "it"];
export const LANGUAGE_OPTIONS: Language[] = [
  ...POPULAR.map((c) => LANGUAGE_BY_CODE.get(c)!),
  ...LANGUAGES.filter((l) => !POPULAR.includes(l.code)).sort((a, b) => collator.compare(a.name, b.name)),
];

/** Dil aramasında eşleşme (Türkçe karakterlere duyarsız). */
export function matchLanguage(l: Language, query: string) {
  const q = foldText(query);
  if (!q) return true;
  return [l.name, ...l.aliases].some((n) => foldText(n).split(/[ /]+/).some((w) => w.startsWith(q)) || foldText(n).startsWith(q));
}

/** Eski serbest metni ("Türkçe, ingilizce ve Almanca") dil kodlarına çevirir; tanınmayanlar atlanır. */
export function parseLanguages(text: string): string[] {
  const parts = text
    .split(/[,;/+&\n]| ve | and /i)
    .map((s) => foldText(s))
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const l = LANGUAGES.find((x) => [x.name, ...x.aliases].some((n) => foldText(n) === p || foldText(n).split(/[ /]+/).includes(p)));
    if (l && !out.includes(l.code)) out.push(l.code);
  }
  return out;
}

/** Ülkede resmî/yaygın olan diller. */
export function countryLanguages(countryCode: string): Language[] {
  return LANGUAGES.filter((l) => l.countries.includes(countryCode));
}

/** Kullanıcının bu ülkede konuşulan dillerden bildikleri. */
export function spokenIn(countryCode: string, spoken: string[] | undefined): Language[] {
  if (!spoken?.length) return [];
  return countryLanguages(countryCode).filter((l) => spoken.includes(l.code));
}
