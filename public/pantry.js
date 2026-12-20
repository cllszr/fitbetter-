// Eldeki malzemelerle yapılabilecek tarifler ve eksiklerin alışveriş listesine eklenmesi.
import { MEALS, allowed, fit, readLimits } from "./meals.js";
import { fold } from "./logic.js";

/** Alışverişte pişirme şekli gerekmez: "Tavuk göğsü, ızgara" -> "Tavuk göğsü". */
export const shopName = (n) => n.replace(/, (ızgara|haşlanmış|fırın|kuru|süzülmüş|yağsız)$/, "");

// Pişmiş yemeklerin ve adı malzemeden farklı olan besinlerin ana çiğ malzemeleri.
const RAW = {
  "Omlet": ["Yumurta"], "Menemen": ["Yumurta", "Domates", "Biber"],
  "Mercimek çorbası": ["Kırmızı mercimek", "Soğan"], "Ezogelin çorbası": ["Kırmızı mercimek", "Bulgur", "Soğan"],
  "Pirinç pilavı": ["Pirinç"], "Bulgur pilavı": ["Bulgur"], "Köfte, ızgara": ["Kıyma", "Soğan"],
  "Kuru fasulye yemeği": ["Kuru fasulye", "Soğan"], "Nohut yemeği": ["Nohut", "Soğan"], "Yeşil mercimek yemeği": ["Yeşil mercimek", "Soğan"],
  "Barbunya pilaki": ["Barbunya", "Havuç", "Soğan"], "Taze fasulye, zeytinyağlı": ["Taze fasulye", "Domates", "Soğan"],
  "Ispanak yemeği": ["Ispanak", "Soğan"], "Çoban salata": ["Domates", "Salatalık", "Biber", "Soğan"],
  "Mevsim salata, yağsız": ["Yeşillik (marul, roka)"], "Yoğurt, tam yağlı": ["Yoğurt"], "Süt, yarım yağlı": ["Süt"],
  "Cacık": ["Yoğurt", "Salatalık"], "Mercimek köftesi": ["Kırmızı mercimek", "Bulgur", "Soğan"], "Kabak yemeği": ["Kabak", "Soğan"],
  "Türlü": ["Patlıcan", "Kabak", "Biber", "Domates"], "Tavuk sote": ["Tavuk göğsü", "Biber", "Domates"], "Humus": ["Nohut", "Tahin"],
  "Ton balığı, süzülmüş": ["Ton balığı konservesi"],
};
// Her evde bulunduğu varsayılanlar: eşleşmede eksik sayılmaz.
const STAPLES = new Set(["Zeytinyağı", "Soğan"]);

export const rawOf = (food) => RAW[food] ?? [shopName(food)];
/** Bir tarifin gerektirdiği, evde hazır sayılmayan çiğ malzemeler. */
export const ingredientsOf = (meal) => [...new Set(meal.parts.flatMap(([food]) => rawOf(food)))].filter((x) => !STAPLES.has(x));
/** Öneri kutusu için bilinen tüm malzemeler. */
export const INGREDIENTS = [...new Set(MEALS.flatMap(ingredientsOf))].sort((a, b) => a.localeCompare(b, "tr"));

const words = (s) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
// Aynı kelime sayılan ekler: peynir-peyniri, domates-domatesler. "bal" ile "balığı" ayrı kalır.
const SUFFIX = new Set(["", "i", "u", "si", "su", "ler", "lar", "leri", "lari"]);
// Sondaki k ek alınca ğ olur: ekmek-ekmeği, balık-balığı.
const soft = (w) => (w.endsWith("k") ? w.slice(0, -1) + "g" : w);
const grows = (a, b) => [b, soft(b)].some((r) => a.startsWith(r) && SUFFIX.has(a.slice(r.length)) && (r === b || a.length > r.length));
const same = (a, b) => grows(a, b) || grows(b, a);
/** "tavuk" Tavuk göğsü'ne, "domatesler" Domates'e, "peynir" Lor peyniri'ne uyar. */
export function matches(have, need) {
  const h = words(have), n = words(need);
  if (!h.length || h.length > n.length) return false;
  for (let i = 0; i + h.length <= n.length; i++) if (h.every((w, j) => same(w, n[i + j]))) return true;
  return false;
}

/** Yazılan metni malzemelere böler; aynıları ve boşları atar. */
export function addPantry(pantry, text) {
  const out = [...pantry];
  for (const raw of text.split(/[,;\n]| ve /)) {
    const x = raw.trim().replace(/\s+/g, " ").slice(0, 40);
    if (x && !out.some((y) => fold(y) === fold(x))) out.push(x);
  }
  return out.slice(0, 60);
}

const SHARE = { kahvalti: 0.25, ana: 0.32, ara: 0.11 };
/**
 * Eldeki malzemelerden en az birini kullanan tarifler; en az eksiği olan önce.
 * Alerji ve tercihler süzülür, porsiyon günlük hedefe göre ayarlanır.
 */
export function fromPantry({ pantry, profile, targets, limit = 12 }) {
  if (!pantry.length) return [];
  const limits = readLimits(profile);
  return MEALS.filter((m) => allowed(m, limits))
    .map((meal) => {
      const need = ingredientsOf(meal), have = need.filter((n) => pantry.some((p) => matches(p, n)));
      return { meal, have, missing: need.filter((n) => !have.includes(n)) };
    })
    .filter((x) => x.have.length > 0 && x.missing.length <= Math.max(1, x.have.length))
    .sort((a, b) => a.missing.length - b.missing.length || b.have.length - a.have.length)
    .map(({ meal, have, missing }) => ({ ...fit(meal, targets.kcal * SHARE[meal.type]), type: meal.type, have, missing }))
    .filter((m) => m.total.carbs <= limits.maxCarbs)
    .slice(0, limit);
}

/** Alışveriş listesine eklenmemiş olanları ekler. */
export function addToList(list, names) {
  const out = [...list];
  for (const n of names) if (!out.some((x) => fold(x) === fold(n))) out.push(n);
  return out;
}
