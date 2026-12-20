// Arayüzden bağımsız hesaplamalar (test/logic.test.js bunları sınar).

export const MACROS = [
  { key: "protein", label: "Protein" },
  { key: "carbs", label: "Karbonhidrat" },
  { key: "fat", label: "Yağ" },
];
export const MIN_KCAL = { kadin: 1200, erkek: 1500 };
const ACTIVITY = { az: 1.2, hafif: 1.375, orta: 1.55, yuksek: 1.725 };
const GOAL = { ver: 0.85, koru: 1, al: 1.1 };

export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function shiftDay(key, days) {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}
export function mealTimestamp(meal) {
  const [h, m] = meal.time.split(":").map(Number);
  const d = parseKey(meal.date);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

/** "72,5" ve "72.5" girişlerini sayıya çevirir; geçersizse NaN. */
export function num(value) {
  const s = String(value ?? "").trim().replace(",", ".");
  return s === "" ? NaN : Number(s);
}

export function bmi({ height, weight }) {
  return weight / (height / 100) ** 2;
}

/** Sağlıklı aralığın (VKİ 18,5) alt sınırındaki kilo, yarım kiloya yuvarlanmış. */
export function minTargetWeight(height) {
  return Math.ceil(18.5 * (height / 100) ** 2 * 2) / 2;
}

/** Yönü hedef kilo belirler: "ver", "koru" veya "al". */
export function goalOf(p) {
  let goal = p.goal ?? "koru"; // hedef kilo eklenmeden önceki kayıtlar
  if (p.targetWeight) {
    const diff = p.targetWeight - p.weight, plan = p.targetWeight - (p.startWeight ?? p.weight);
    const keeping = Math.abs(plan) <= 0.5;
    if (Math.abs(diff) <= (keeping ? 2 : 0.5)) goal = "koru";
    else if (!keeping && Math.sign(plan) !== Math.sign(diff)) goal = "koru"; // hedefe ulaşıldı ve geçildi
    else goal = diff < 0 ? "ver" : "al";
  }
  // Hamilelikte veya zayıf kişide kalori açığı verme.
  return goal === "ver" && (p.pregnant || bmi(p) < 18.5) ? "koru" : goal;
}

/** Günlük harcanan tahmini enerji (Mifflin-St Jeor x hareket). */
export function dailyBurn(p) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === "erkek" ? 5 : -161);
  return bmr * ACTIVITY[p.activity];
}

/** Hedef kiloya ilerleme (0-1) ve bu kaloriyle tahmini hafta sayısı; tahmin edilemiyorsa null. */
export function weightPlan(p, kcal) {
  if (!p.targetWeight) return null;
  const start = p.startWeight ?? p.weight, total = p.targetWeight - start, left = p.targetWeight - p.weight;
  const goal = goalOf(p);
  const done = Math.abs(total) <= 0.5 ? null : Math.min(1, Math.max(0, (p.weight - start) / total));
  const weekly = ((kcal - dailyBurn(p)) * 7) / 7700; // 1 kg ≈ 7700 kcal
  const weeks = goal !== "koru" && Math.abs(weekly) >= 0.05 && Math.sign(weekly) === Math.sign(left) ? Math.ceil(left / weekly) : null;
  return { goal, start, done, left, weeks };
}

/** Harcanan enerji ve hedef kilonun yönüne göre günlük hedef. */
export function computeTargets(p) {
  const goal = goalOf(p);
  const raw = dailyBurn(p) * GOAL[goal];
  const kcal = Math.max(MIN_KCAL[p.sex], Math.round(raw / 10) * 10);
  // Yüksek kiloda protein ihtiyacını şişirmemek için VKİ 25'e denk kiloyu üst sınır al.
  const refWeight = Math.min(p.weight, 25 * (p.height / 100) ** 2);
  return splitMacros(kcal, Math.round(refWeight * (goal === "koru" ? 1.3 : 1.6)));
}

/** Kalan kalorinin yağı toplamın %30'u, gerisi karbonhidrat. */
export function splitMacros(kcal, protein) {
  const p = Math.min(protein, Math.floor((kcal * 0.4) / 4));
  const fat = Math.round((kcal * 0.3) / 9);
  const carbs = Math.round((kcal - p * 4 - fat * 9) / 4);
  return { kcal, protein: p, carbs, fat };
}

export function sumItems(items) {
  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const it of items) for (const k in total) total[k] += it[k] || 0;
  return total;
}
export function dayTotals(meals, date) {
  return sumItems(meals.filter((m) => m.date === date).flatMap((m) => m.items));
}

const round1 = (n) => Math.round(n * 10) / 10;

/** Gram değişince besin değerlerini oranla. */
export function scaleItem(item, grams) {
  if (!(grams > 0) || !(item.grams > 0)) return item;
  const f = grams / item.grams;
  return {
    ...item, grams, fiber: round1((item.fiber || 0) * f),
    kcal: round1(item.kcal * f), protein: round1(item.protein * f), carbs: round1(item.carbs * f), fat: round1(item.fat * f),
  };
}

export function fromFood(food, grams = food.portion) {
  const f = grams / 100;
  return {
    name: food.name, grams, fiber: round1((food.fiber || 0) * f),
    kcal: round1(food.kcal * f), protein: round1(food.protein * f), carbs: round1(food.carbs * f), fat: round1(food.fat * f),
  };
}

/** Önerilen lif: 1000 kcal başına 14 g. */
export const fiberGoal = (kcal) => Math.round((kcal * 14) / 1000);

/** Yakılan kalori hedefe eklenecekse artışı karbonhidrata yazar. */
export function withBurn(targets, burned) {
  const extra = Math.round(burned);
  return extra > 0 ? { ...targets, kcal: targets.kcal + extra, carbs: targets.carbs + Math.round(extra / 4) } : targets;
}

/** Bugün (henüz kayıt yoksa dün) biten kesintisiz kayıt serisi. */
export function streak(meals, today = dateKey()) {
  const days = new Set(meals.map((m) => m.date));
  let day = days.has(today) ? today : shiftDay(today, -1);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = shiftDay(day, -1);
  }
  return n;
}

/** Oruç başlangıcı = şu ana kadarki son öğün. Öğün saati düzeltilince kendiliğinden düzelir. */
export function lastMealTime(meals, now = Date.now()) {
  const times = meals.map(mealTimestamp).filter((t) => t <= now);
  return times.length ? Math.max(...times) : null;
}

const FOLD = { ı: "i", ğ: "g", ü: "u", ş: "s", ö: "o", ç: "c", â: "a", î: "i", û: "u" };
export function fold(s) {
  return s.toLocaleLowerCase("tr").replace(/[ığüşöçâîû]/g, (c) => FOLD[c]);
}
export function searchFoods(foods, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return foods;
  return foods
    .filter((f) => words.every((w) => fold(f.name).includes(w)))
    .sort((a, b) => fold(b.name).startsWith(words[0]) - fold(a.name).startsWith(words[0]));
}
