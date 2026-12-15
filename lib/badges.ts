// Seyahat rozetleri: gezilen ülke, kıta ve şehir sayısına, denenen yemeklere göre.

export interface BadgeInput {
  countries: number;
  continents: number;
  cities: number;
  dishes: number;
}

export interface Badge {
  id: string;
  icon: string;
  title: string;
  hint: string;
  metric: keyof BadgeInput;
  goal: number;
}

export const BADGES: Badge[] = [
  { id: "c1", icon: "🛂", title: "İlk damga", hint: "1 ülke gez", metric: "countries", goal: 1 },
  { id: "c5", icon: "🎒", title: "Gezgin", hint: "5 ülke gez", metric: "countries", goal: 5 },
  { id: "c10", icon: "🧭", title: "Kaşif", hint: "10 ülke gez", metric: "countries", goal: 10 },
  { id: "c25", icon: "🌍", title: "Dünya gezgini", hint: "25 ülke gez", metric: "countries", goal: 25 },
  { id: "c50", icon: "🏆", title: "Efsane", hint: "50 ülke gez", metric: "countries", goal: 50 },
  { id: "k3", icon: "✈️", title: "Kıtalar arası", hint: "3 kıtada bulun", metric: "continents", goal: 3 },
  { id: "k6", icon: "🌐", title: "Altı kıta", hint: "Antarktika hariç bütün kıtaları gez", metric: "continents", goal: 6 },
  { id: "s20", icon: "🏙️", title: "Şehir avcısı", hint: "20 şehir gez", metric: "cities", goal: 20 },
  { id: "d5", icon: "🍽️", title: "Gurme", hint: "Gezdiğin ülkelerden 5 yemek dene", metric: "dishes", goal: 5 },
  { id: "d15", icon: "👨‍🍳", title: "Usta gurme", hint: "Gezdiğin ülkelerden 15 yemek dene", metric: "dishes", goal: 15 },
];

export function badgeProgress(input: BadgeInput) {
  return BADGES.map((b) => ({ ...b, value: Math.min(input[b.metric], b.goal), earned: input[b.metric] >= b.goal }));
}
