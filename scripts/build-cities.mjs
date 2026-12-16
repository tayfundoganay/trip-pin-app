// Şehir aramasında kullanılan yerel şehir listesini (public/data/cities.json) üretir.
// Kaynak: GeoNames (CC BY 4.0), all-the-cities paketi üzerinden. Elle çalıştırılır, çıktı depoya eklenir:
//   npm i --no-save all-the-cities@3 && node scripts/build-cities.mjs
// Türkiye'de 10 binin, dünyada 100 binin üstündeki şehirler ve tüm başkentler alınır.
// Biçim: [ad, İngilizce ad ("" ise aynı), ülke kodu, enlem, boylam, nüfus]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const cities = require("all-the-cities");

// GeoNames'te Türkçe yazımı farklı olan Türkiye şehirleri.
const TR_FIX = { Istanbul: "İstanbul", Gumushkhane: "Gümüşhane", Khanjarah: "Çankırı", Izmit: "İzmit" };

// Dünya şehirlerinin Türkçe adları (İngilizce ad → Türkçe ad).
const TR_NAMES = {
  London: "Londra", Vienna: "Viyana", Rome: "Roma", Moscow: "Moskova", Munich: "Münih", Athens: "Atina",
  Nicosia: "Lefkoşa", Cairo: "Kahire", Jerusalem: "Kudüs", Warsaw: "Varşova", Prague: "Prag", Brussels: "Brüksel",
  Lisbon: "Lizbon", Copenhagen: "Kopenhag", Belgrade: "Belgrad", Bucharest: "Bükreş", Sofia: "Sofya", Kyiv: "Kiev",
  Tbilisi: "Tiflis", Baku: "Bakü", Tehran: "Tahran", Baghdad: "Bağdat", Damascus: "Şam", Beirut: "Beyrut",
  Mecca: "Mekke", Medina: "Medine", Beijing: "Pekin", Venice: "Venedik", Florence: "Floransa", Naples: "Napoli",
  Milan: "Milano", Turin: "Torino", Genoa: "Cenova", Cologne: "Köln", Hamburg: "Hamburg", Geneva: "Cenevre",
  Zurich: "Zürih", Seville: "Sevilla", Saragossa: "Zaragoza", Thessaloniki: "Selanik", Skopje: "Üsküp",
  Sarajevo: "Saraybosna", Tirana: "Tiran", Chisinau: "Kişinev", Minsk: "Minsk", Riga: "Riga", Vilnius: "Vilnius",
  Tallinn: "Tallinn", Helsinki: "Helsinki", Stockholm: "Stockholm", Oslo: "Oslo", Reykjavik: "Reykjavik",
  Dublin: "Dublin", Edinburgh: "Edinburg", Amsterdam: "Amsterdam", "The Hague": "Lahey", Antwerp: "Anvers",
  Strasbourg: "Strazburg", Marseille: "Marsilya", Lyon: "Lyon", Nice: "Nice", Bordeaux: "Bordeaux",
  Krakow: "Krakov", Budapest: "Budapeşte", Bratislava: "Bratislava", Ljubljana: "Ljubljana", Zagreb: "Zagreb",
  Podgorica: "Podgorica", Pristina: "Priştine", Yerevan: "Erivan", Batumi: "Batum", Tashkent: "Taşkent",
  Samarkand: "Semerkant", Bukhara: "Buhara", Almaty: "Almatı", Astana: "Astana", Bishkek: "Bişkek",
  Ashgabat: "Aşkabat", Dushanbe: "Duşanbe", Kabul: "Kabil", Tabriz: "Tebriz", Isfahan: "İsfahan",
  Mashhad: "Meşhed", Shiraz: "Şiraz", Mosul: "Musul", Kirkuk: "Kerkük", Erbil: "Erbil", Basra: "Basra",
  Aleppo: "Halep", Homs: "Humus", Amman: "Amman", Riyadh: "Riyad", Jeddah: "Cidde", Doha: "Doha",
  "Kuwait City": "Kuveyt", Muscat: "Maskat", Alexandria: "İskenderiye", Tunis: "Tunus", Algiers: "Cezayir",
  Tripoli: "Trablus", Casablanca: "Kazablanka", Marrakesh: "Marakeş", Fes: "Fes", Tangier: "Tanca",
  "Addis Ababa": "Addis Ababa", Nairobi: "Nairobi", "Cape Town": "Cape Town", Delhi: "Delhi",
  "New Delhi": "Yeni Delhi", Mumbai: "Mumbai", Seoul: "Seul", Tokyo: "Tokyo", Kyoto: "Kyoto", Osaka: "Osaka",
  Shanghai: "Şanghay", "Hong Kong": "Hong Kong", Bangkok: "Bangkok", Singapore: "Singapur", Manila: "Manila",
  Jakarta: "Cakarta", "New York City": "New York", Washington: "Washington", "Mexico City": "Meksiko",
  Havana: "Havana", "Rio de Janeiro": "Rio de Janeiro", "Sao Paulo": "São Paulo", "Buenos Aires": "Buenos Aires",
  Lima: "Lima", Bogota: "Bogota", Santiago: "Santiago", Montreal: "Montreal", Quebec: "Québec",
  Sydney: "Sidney", Melbourne: "Melbourne", "Ho Chi Minh City": "Ho Chi Minh", Hanoi: "Hanoi",
  Odesa: "Odessa", Odessa: "Odessa", Kharkiv: "Harkov", "Saint Petersburg": "Sankt-Peterburg", Kazan: "Kazan",
  Simferopol: "Akmescit", Sevastopol: "Sivastopol", Valletta: "Valletta", Kaliningrad: "Kaliningrad",
  Mostar: "Mostar", Plovdiv: "Filibe", Varna: "Varna", Ruse: "Rusçuk",
};

// Kıbrıs'ta Türkçe adlar; konuma göre KKTC/Güney ayrımı uygulamada (lib/cyprus.ts) yapılır.
const CY_NAMES = {
  Kyrenia: "Girne", Famagusta: "Gazimağusa", "Mórfou": "Güzelyurt", "Léfka": "Lefke", "Lápithos": "Lapta",
  "Rizokárpaso": "Dipkarpaz", Limassol: "Limasol", Larnaca: "Larnaka", Paphos: "Baf",
};
// Lefkoşa ikiye bölünmüş bir şehir; GeoNames'in noktası ara bölgede kalıyor. Yerine kuzeydeki merkez noktası konur.
const EXTRA = [
  ["Lefkoşa", "Nicosia", "CY", 35.1856, 33.3644, 200453],
];

const KEEP = (c) =>
  (c.country === "TR" && c.population >= 10000) ||
  c.population >= 100000 ||
  c.featureCode === "PPLC" ||
  (c.country === "CY" && c.population >= 5000) ||
  (c.population >= 15000 && ["XK", "GE", "AZ", "BA", "MK", "ME", "AL", "GR", "BG"].includes(c.country));

const out = [];
for (const c of cities) {
  if (!KEEP(c) || (!c.population && c.featureCode !== "PPLC")) continue;
  if (c.country === "CY" && c.name === "Nicosia") continue;
  let name = c.name;
  if (c.country === "TR") name = TR_FIX[name] ?? name;
  const tr = c.country === "TR" ? name : (CY_NAMES[name] ?? TR_NAMES[name] ?? name);
  const [lng, lat] = c.loc.coordinates;
  out.push([tr, tr === c.name ? "" : c.name, c.country, +lat.toFixed(4), +lng.toFixed(4), c.population]);
}
out.push(...EXTRA);
out.sort((a, b) => b[5] - a[5]);
mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/cities.json", JSON.stringify(out));
console.log(`${out.length} şehir yazıldı`);
