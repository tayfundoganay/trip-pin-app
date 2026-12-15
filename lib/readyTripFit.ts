import type { BudgetLevel, Companion, Interest, Pace } from "./profile";
import type { PlanStop } from "./types";

/** Uyarlamada rotaya eklenebilecek alternatif durak. */
export interface ExtraStop extends PlanStop {
  interests: Interest[];
}

/** Hazır rotanın öneri motoru için özellikleri (lib/readyTrips.ts'teki id'lerle eşleşir). */
export interface TripFit {
  /** İlgi alanı → ne kadar öne çıktığı (1: biraz, 2: belirgin, 3: rotanın ana teması). */
  interests: Partial<Record<Interest, 1 | 2 | 3>>;
  budget: BudgetLevel;
  pace: Pace;
  /** En uygun aylar (1–12). */
  months: number[];
  goodFor: Companion[];
  /** Kişiselleştirmede kullanılan, ilgi alanına göre etiketli ek duraklar. */
  extras: ExtraStop[];
  /** Bütçe ve yol arkadaşına göre eklenecek ipuçları. */
  tips?: Partial<Record<"budget1" | "budget3" | Companion, string>>;
}

type X = [name: string, description: string, lat: number, lng: number, time: PlanStop["time_of_day"], interests: Interest[]];
const x = (list: X[]): ExtraStop[] =>
  list.map(([name, description, lat, lng, time_of_day, interests]) => ({ name, description, lat, lng, time_of_day, interests }));

export const READY_TRIP_FIT: Record<string, TripFit> = {
  "istanbul-hafta-sonu": {
    interests: { history: 3, food: 2, architecture: 2, culture: 2, shopping: 1, photo: 1, romance: 1, nightlife: 1 },
    budget: 2,
    pace: "dengeli",
    months: [4, 5, 6, 9, 10],
    goodFor: ["solo", "couple", "family", "friends"],
    extras: x([
      ["Süleymaniye Camii", "Mimar Sinan'ın başyapıtı; avlusundan Haliç manzarası.", 41.0162, 28.9639, "öğle", ["history", "architecture", "photo"]],
      ["Balat", "Renkli evler, antikacılar ve eski Rum-Yahudi mahallesi.", 41.0297, 28.9487, "sabah", ["photo", "culture", "history"]],
      ["Kadıköy Çarşı", "Turşucular, kokoreççiler ve meze dükkânları.", 40.9907, 29.0252, "öğle", ["food", "culture", "shopping"]],
      ["Kadıköy Barlar Sokağı", "Canlı müzik ve barlarla Anadolu yakasının gece hayatı.", 40.9875, 29.0275, "akşam", ["nightlife"]],
      ["Belgrad Ormanı", "Şehrin içinde bentler arasında orman yürüyüşü.", 41.1806, 28.9869, "sabah", ["nature", "adventure"]],
    ]),
    tips: {
      budget1: "Tarihi Yarımada'da birçok cami ücretsiz; Kapalıçarşı yerine Mahmutpaşa yokuşunda esnaf lokantalarını dene.",
      family: "Çocuklarla vapur turu ve Gülhane Parkı iyi molalar olur.",
    },
  },
  kapadokya: {
    interests: { nature: 3, photo: 3, history: 2, adventure: 2, romance: 2, culture: 1 },
    budget: 2,
    pace: "dengeli",
    months: [4, 5, 6, 9, 10, 11],
    goodFor: ["couple", "family", "friends", "solo"],
    extras: x([
      ["Güvercinlik Vadisi", "Uçhisar'dan Göreme'ye inen kolay ve manzaralı patika.", 38.633, 34.818, "sabah", ["nature", "photo", "adventure"]],
      ["Aşk Vadisi", "Uzun peri bacaları arasında gün batımı yürüyüşü.", 38.665, 34.836, "akşam", ["nature", "photo", "romance"]],
      ["Kaymaklı Yeraltı Şehri", "Derinkuyu'dan daha az kalabalık, dar tünelli yeraltı şehri.", 38.4625, 34.7514, "öğle", ["history"]],
      ["Gün batımı ATV turu", "Vadilerde toz toprak içinde eğlenceli bir sürüş.", 38.66, 34.86, "akşam", ["adventure"]],
    ]),
    tips: {
      budget1: "Balon pahalıysa gün doğumunda balonları Göreme'deki tepeden ücretsiz izleyebilirsin.",
      budget3: "Bir gece mağara otelde kalmak deneyimi tamamlar.",
    },
  },
  "ege-izmir-efes-cesme": {
    interests: { beach: 3, history: 2, food: 2, nightlife: 2, nature: 1, culture: 1, romance: 1 },
    budget: 2,
    pace: "dengeli",
    months: [5, 6, 7, 8, 9, 10],
    goodFor: ["couple", "family", "friends", "solo"],
    extras: x([
      ["Meryem Ana Evi", "Efes'e yakın, ormanlık tepede hac yeri.", 37.912, 27.334, "öğle", ["history", "culture"]],
      ["Pamucak Plajı", "Efes'in yanı başında uzun ve sakin kumsal.", 37.935, 27.28, "öğle", ["beach", "nature"]],
      ["Alsancak", "Kıbrıs Şehitleri Caddesi ve barlarla İzmir'in gece hayatı.", 38.437, 27.143, "akşam", ["nightlife", "food"]],
      ["Ayayorgi Koyu", "Gün batımı ve plaj kulüpleriyle Çeşme'nin hareketli koyu.", 38.316, 26.32, "akşam", ["nightlife", "beach"]],
    ]),
    tips: { budget1: "İzmir'de ulaşım için İzmirimKart al; vapur ve metro ucuz." },
  },
  roma: {
    interests: { history: 3, art: 3, food: 3, architecture: 2, romance: 2, culture: 1 },
    budget: 2,
    pace: "dengeli",
    months: [4, 5, 6, 9, 10],
    goodFor: ["couple", "solo", "friends", "family"],
    extras: x([
      ["Borghese Galerisi", "Bernini heykelleri ve Caravaggio tabloları; saatli bilet.", 41.9142, 12.4923, "sabah", ["art"]],
      ["Villa Borghese", "Şehrin ortasında bisiklet ve gölde kayık.", 41.9128, 12.4852, "öğle", ["nature", "romance"]],
      ["Campo de' Fiori", "Sabah pazarı ve akşam aperitivo.", 41.8956, 12.4722, "öğle", ["food", "shopping"]],
      ["Monti", "Küçük şarap barları ve vintage dükkânlar.", 41.8955, 12.4935, "akşam", ["nightlife", "shopping"]],
      ["Testaccio Pazarı", "Romalıların gittiği pazar; supplì ve trapizzino.", 41.8767, 12.4757, "öğle", ["food", "culture"]],
    ]),
    tips: {
      budget1: "Ayın ilk pazarı devlet müzeleri ücretsiz; ayakta içilen espresso masadakinden ucuz.",
      family: "Kolezyum'da çocuklar için yer altı katı turu ilgi çekici olur.",
    },
  },
  paris: {
    interests: { art: 3, romance: 3, architecture: 2, food: 2, history: 2, shopping: 2, photo: 1 },
    budget: 3,
    pace: "dengeli",
    months: [4, 5, 6, 9, 10],
    goodFor: ["couple", "solo", "friends"],
    extras: x([
      ["Musée d'Orsay", "Eski tren garında empresyonist başyapıtlar.", 48.86, 2.3266, "sabah", ["art"]],
      ["Jardin du Luxembourg", "Heykeller arasında yeşil sandalyelerde mola.", 48.8462, 2.3372, "öğle", ["nature", "romance"]],
      ["Le Marais", "Falafel, butikler ve akşam barları.", 48.8575, 2.3622, "akşam", ["shopping", "food", "nightlife"]],
      ["Galeries Lafayette", "Vitray kubbe ve ücretsiz çatı terası.", 48.8737, 2.332, "öğle", ["shopping", "photo"]],
    ]),
    tips: {
      budget1: "Louvre ve Orsay'da gece açık olan günler daha sakin; öğle yemeği yerine fırından baget ve peynirle Seine kıyısında piknik yap.",
      couple: "Akşam Seine kıyısında Pont des Arts'ta gün batımı klasik.",
    },
  },
  barselona: {
    interests: { architecture: 3, beach: 2, food: 3, nightlife: 2, art: 2, photo: 1, shopping: 1 },
    budget: 2,
    pace: "dengeli",
    months: [5, 6, 9, 10],
    goodFor: ["friends", "couple", "solo", "family"],
    extras: x([
      ["Casa Milà (La Pedrera)", "Gaudí'nin dalgalı cephesi ve heykelli çatısı.", 41.3954, 2.1619, "öğle", ["architecture"]],
      ["El Born", "Kokteyl barları ve tapas; gece geç saate kadar canlı.", 41.3851, 2.1832, "akşam", ["nightlife", "food"]],
      ["Bogatell Plajı", "Barceloneta'dan daha sakin bir kumsal.", 41.3946, 2.2063, "öğle", ["beach"]],
      ["Tibidabo", "Lunapark ve şehrin en yüksek manzarası.", 41.4225, 2.1186, "öğle", ["photo", "adventure"]],
    ]),
    tips: { budget1: "Menú del día ile öğle yemeği akşamdan çok daha ucuz.", friends: "Gece hayatı geç başlar; kulüpler 01.00'den önce boş olur." },
  },
  amsterdam: {
    interests: { art: 3, culture: 2, adventure: 1, nightlife: 2, shopping: 1, photo: 2, nature: 1 },
    budget: 3,
    pace: "dengeli",
    months: [4, 5, 6, 7, 8, 9],
    goodFor: ["friends", "couple", "solo"],
    extras: x([
      ["Albert Cuyp Pazarı", "Stroopwafel, ringa balığı ve sokak tezgâhları.", 52.3557, 4.8945, "öğle", ["food", "shopping", "culture"]],
      ["Zaanse Schans", "Yel değirmenleri ve tahta ayakkabı atölyeleri; trenle 20 dk.", 52.4741, 4.8167, "sabah", ["culture", "photo"]],
      ["Leidseplein", "Barlar, kulüpler ve canlı müzik.", 52.3641, 4.8828, "akşam", ["nightlife"]],
      ["Keukenhof", "Nisan–Mayıs'ta milyonlarca lale; şehir dışında.", 52.2697, 4.5469, "sabah", ["nature", "photo"]],
    ]),
    tips: { budget1: "Konaklama pahalı; Haarlem veya Zaandam'da kalıp trenle gelmek ucuz olabilir." },
  },
  prag: {
    interests: { history: 3, architecture: 3, romance: 2, nightlife: 2, food: 1, photo: 2 },
    budget: 1,
    pace: "dengeli",
    months: [4, 5, 6, 9, 10, 11, 12],
    goodFor: ["couple", "friends", "solo", "family"],
    extras: x([
      ["Vyšehrad", "Nehre bakan eski kale ve sakin mezarlık parkı.", 50.0645, 14.4181, "öğle", ["history", "photo"]],
      ["Strahov Manastırı Kütüphanesi", "Barok tavanlı dünyanın en güzel kütüphanelerinden.", 50.0863, 14.3893, "sabah", ["history", "art"]],
      ["Letná Parkı", "Bira bahçesi ve köprülerin manzarası.", 50.0955, 14.4231, "akşam", ["nature", "nightlife", "photo"]],
      ["Dlouhá Caddesi", "Pub'lar ve Çek mutfağı; svíčková'yı dene.", 50.0904, 14.4253, "akşam", ["food", "nightlife"]],
    ]),
  },
  londra: {
    interests: { art: 3, history: 2, shopping: 3, culture: 2, nightlife: 2, food: 1 },
    budget: 3,
    pace: "yoğun",
    months: [5, 6, 7, 8, 9],
    goodFor: ["solo", "friends", "family", "couple"],
    extras: x([
      ["Tate Modern", "Eski elektrik santralinde modern sanat; ücretsiz.", 51.5076, -0.0994, "öğle", ["art"]],
      ["Camden Market", "Sokak yemekleri, vintage ve alternatif dükkânlar.", 51.5413, -0.1462, "öğle", ["shopping", "food", "culture"]],
      ["Hyde Park", "Serpentine Gölü kenarında yürüyüş.", 51.5073, -0.1657, "sabah", ["nature"]],
      ["Notting Hill", "Renkli evler ve cumartesi Portobello pazarı.", 51.5096, -0.2047, "sabah", ["photo", "shopping"]],
      ["Greenwich", "Başlangıç meridyeni ve Cutty Sark; nehir otobüsüyle git.", 51.4826, -0.0077, "öğle", ["history"]],
    ]),
    tips: { budget1: "British Museum, National Gallery ve Tate ücretsiz; tiyatro biletlerini TodayTix'te son dakika al." },
  },
  "tokyo-kyoto": {
    interests: { culture: 3, food: 3, history: 2, nature: 2, shopping: 2, photo: 2, nightlife: 1, art: 1 },
    budget: 3,
    pace: "yoğun",
    months: [3, 4, 10, 11],
    goodFor: ["solo", "couple", "friends", "family"],
    extras: x([
      ["Shinjuku Gyoen", "Japon, Fransız ve İngiliz bahçeleri bir arada.", 35.6852, 139.71, "öğle", ["nature", "photo"]],
      ["Golden Gai", "Altı kişilik minik barlarla dolu sokaklar.", 35.6938, 139.7047, "akşam", ["nightlife"]],
      ["Akihabara", "Elektronik, anime ve retro oyun dükkânları.", 35.6984, 139.7731, "öğle", ["shopping", "culture"]],
      ["Felsefe Yolu", "Kanal boyunca tapınaklar arasında sakin yürüyüş.", 35.027, 135.7944, "sabah", ["nature", "culture"]],
    ]),
    tips: {
      budget1: "Konbini (market) yemekleri ve 7 günlük JR Pass yerine tek yön Shinkansen bileti bütçeyi korur.",
      family: "Çocuklarla Ueno Hayvanat Bahçesi ve Ghibli Müzesi (bilet şart) iyi seçenek.",
    },
  },
};
