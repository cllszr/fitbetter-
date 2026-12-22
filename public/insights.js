// Tokluk puanı, gün sonu özeti, haftalık analiz ve seri hedefi. Yapay zekâ kullanmaz; hepsi yaklaşık ve genel bilgidir.
import { dayTotals, fiberGoal, fold, shiftDay, sumItems } from "./logic.js";

const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

/**
 * Tokluk puanı (0-100): az kalorili hacim (enerji yoğunluğu), protein ve lif tokluğu artırır.
 * Yağlı ve şekerli, küçük hacimde çok kalorili besinler düşük puan alır. Kalorisi çok düşükse puan yoktur.
 */
export function satiety(items) {
  const list = Array.isArray(items) ? items : [items];
  const s = sumItems(list), grams = list.reduce((n, i) => n + (i.grams || 0), 0);
  if (!(s.kcal >= 15) || !(grams > 0)) return null;
  const density = clamp(100 - ((s.kcal / grams) * 100) / 4);
  const protein = clamp(((s.protein * 4) / s.kcal) * 250);
  const fiber = clamp(((s.fiber || 0) / s.kcal) * 100 * 25);
  return Math.round(0.5 * density + 0.3 * protein + 0.2 * fiber);
}
export const satietyLabel = (v) => (v == null ? "" : v >= 65 ? "yüksek" : v >= 40 ? "orta" : "düşük");

/** Keto kullananlar için net karbonhidrat: karbonhidrat eksi lif. */
export const netCarbs = (t) => Math.max(0, (t.carbs || 0) - (t.fiber || 0));

/** Yemeden önceki açlık ve yedikten sonraki his. */
export const FEEL = {
  before: [["az", "Az aç"], ["orta", "Aç"], ["cok", "Çok aç"]],
  after: [["hafif", "Hafif"], ["tok", "Tok"], ["fazla", "Fazla tok"]],
};

/** Tek bir günün hedefe göre değerlendirmesi. Her satır: { ok, text }; note: yarın için tek öneri. */
export function dayReview({ meals, targets, water = 0, waterGoal = 0, burn = 0 }) {
  const t = sumItems(meals.flatMap((m) => m.items)), lines = [];
  const diff = t.kcal - targets.kcal, near = Math.abs(diff) <= targets.kcal * 0.1;
  const r = (n) => Math.round(n);
  if (near) lines.push({ ok: true, text: `Kalori hedefindesin: ${r(t.kcal)} / ${r(targets.kcal)} kcal.` });
  else if (diff < 0) lines.push({ ok: false, text: `Hedefin ${r(-diff)} kcal altında kaldın.` });
  else lines.push({ ok: false, text: `Hedefi ${r(diff)} kcal aştın.` });
  const pGap = targets.protein - t.protein;
  lines.push(pGap <= targets.protein * 0.1
    ? { ok: true, text: `Protein tamam: ${r(t.protein)} g.` }
    : { ok: false, text: `Proteinde ${r(pGap)} g eksik kaldı.` });
  const fg = fiberGoal(targets.kcal);
  lines.push(t.fiber >= fg * 0.8 ? { ok: true, text: `Lif yeterli: ${r(t.fiber)} g.` } : { ok: false, text: `Lif ${r(t.fiber)} g, önerilen ${fg} g.` });
  if (waterGoal) lines.push(water >= waterGoal ? { ok: true, text: `Su hedefi tamam: ${r(water)} ml.` } : { ok: false, text: `Su ${r(water)} / ${r(waterGoal)} ml.` });
  if (burn > 0) lines.push({ ok: true, text: `Hareketle yaklaşık ${r(burn)} kcal yaktın.` });
  const full = meals.filter((m) => m.feel?.after === "fazla").length;
  if (full) lines.push({ ok: false, text: `${full} öğünden sonra fazla tok hissettin.` });

  const score = satiety(meals.flatMap((m) => m.items));
  let note;
  if (t.kcal < targets.kcal * 0.7) note = "Bugün çok az yedin. Çok düşük kalori uzun sürede sürdürülemez; yarın öğünlerini atlamamaya çalış.";
  else if (pGap > targets.protein * 0.1) note = "Yarın her öğüne bir protein kaynağı ekle: yumurta, yoğurt, baklagil, tavuk veya balık.";
  else if (diff > targets.kcal * 0.1) note = full ? "Yarın tabağını biraz küçült ve yavaş ye; tokluk hissi 15-20 dakikada gelir." : "Yarın atıştırmalıkları ve içecekleri gözden geçir; fazlanın çoğu oradan gelir.";
  else if (t.fiber < fg * 0.8) note = "Yarın sebze, meyve, baklagil veya tam tahılı artır; lif tok tutar.";
  else if (waterGoal && water < waterGoal) note = "Yarın yanında su şişesi bulundur.";
  else note = "Güzel bir gündü. Yarın da böyle devam.";
  return { totals: t, lines, note, satiety: score, meals: meals.length };
}

/** Son `days` gün: kaç gün kayıt var, kaçında kalori hedefte (±%10), kaçında protein hedefe ulaştı. */
export function weekReport(meals, targetsOf, days = 7, today) {
  let logged = 0, onTarget = 0, protein = 0;
  for (let i = 0; i < days; i++) {
    const d = shiftDay(today, -i), t = dayTotals(meals, d), g = targetsOf(d);
    if (!(t.kcal > 0)) continue;
    logged++;
    if (Math.abs(t.kcal - g.kcal) <= g.kcal * 0.1) onTarget++;
    if (t.protein >= g.protein * 0.9) protein++;
  }
  return { logged, onTarget, protein, days };
}

export const STREAK_GOALS = [7, 14, 30, 60, 100];
export const MILESTONES = [3, 7, 14, 21, 30, 60, 100, 180, 365];
/** Seri hedefine ilerleme ve kazanılan kilometre taşları. Hedef aşılınca bir sonraki hedef önerilir. */
export function streakGoal(streak, goal = 7) {
  const next = STREAK_GOALS.find((g) => g > streak) ?? null;
  return {
    goal, done: Math.min(1, streak / goal), reached: streak >= goal,
    next: streak >= goal ? next : null,
    earned: MILESTONES.filter((m) => streak >= m),
    upcoming: MILESTONES.find((m) => m > streak) ?? null,
  };
}

/** Favori öğün anahtarı: aynı içerik iki kez kaydedilmesin. */
export const favKey = (items) => items.map((i) => `${fold(i.name)}:${Math.round(i.grams)}`).join("|");
/** Favoriyi ekler ya da çıkarır; en fazla 30 favori tutulur. */
export function toggleFav(favorites, meal) {
  const key = favKey(meal.items);
  if (favorites.some((f) => favKey(f.items) === key)) return favorites.filter((f) => favKey(f.items) !== key);
  const items = meal.items.map(({ name, grams, kcal, protein, carbs, fat, fiber = 0 }) => ({ name, grams, kcal, protein, carbs, fat, fiber }));
  return [{ id: meal.id ?? key, name: meal.name, items }, ...favorites].slice(0, 30);
}
export const isFav = (favorites, items) => favorites.some((f) => favKey(f.items) === favKey(items));
