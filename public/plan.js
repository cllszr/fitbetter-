// Haftalık öğün planı, alışveriş listesi, meydan okumalar, hareket ve takvim hatırlatıcıları.
import { MEALS, allowed, fit, mealSlots, readLimits } from "./meals.js";
import { dayTotals, goalOf, shiftDay, sumItems } from "./logic.js";

/* ---------- Haftalık plan ---------- */
// Öğün sayısı seçilebilir olmadan önce yapılmış planların öğünleri.
export const PLAN_SLOTS = [
  { id: "kahvalti", type: "kahvalti", label: "Kahvaltı", share: 0.25, time: "08:30" },
  { id: "ogle", type: "ana", label: "Öğle", share: 0.32, time: "13:00" },
  { id: "ara", type: "ara", label: "Ara öğün", share: 0.11, time: "16:30" },
  { id: "aksam", type: "ana", label: "Akşam", share: 0.32, time: "19:30" },
];
export const planSlots = (plan) => plan.slots ?? PLAN_SLOTS;
const has = (meal, re) => meal.items.some((i) => re.test(i.name));
const carbShare = (m) => (m.total.carbs * 4) / m.total.kcal;
const proteinShare = (m) => (m.total.protein * 4) / m.total.kcal;
export const STYLES = {
  dengeli: { label: "Dengeli", score: (m, goal) => -proteinShare(m) * { ver: 0.8, koru: 0.4, al: 0.2 }[goal] },
  protein: { label: "Yüksek protein", score: (m) => -proteinShare(m) * 2 },
  dusukkarb: { label: "Düşük karbonhidrat", score: (m) => carbShare(m) * 2.5 },
  akdeniz: {
    label: "Akdeniz tarzı",
    score: (m) => (has(m, /somon|levrek|ton bal|karides|zeytin|nohut|fasulye|mercimek|avokado|ceviz|badem|humus/i) ? -0.6 : 0)
      + (has(m, /biftek|köfte, ızgara|tereya/i) ? 0.8 : 0),
  },
  etsiz: { label: "Etsiz", avoid: ["et", "balik"], score: (m) => -proteinShare(m) },
};

/** 0-1 arası tekrarlanabilir rastgelelik: aynı tohum aynı planı verir. */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ranked({ profile, targets, style, slot, used, today, jitter }) {
  const limits = readLimits(profile), goal = goalOf(profile), budget = targets.kcal * slot.share, rule = STYLES[style];
  for (const tag of rule.avoid ?? []) limits.avoid.add(tag);
  return MEALS.filter((m) => m.type === slot.type && allowed(m, limits))
    .map((m) => fit(m, budget))
    .filter((m) => m.total.carbs <= limits.maxCarbs)
    .map((m) => ({
      name: m.name, items: m.items, kcal: m.total.kcal,
      score: (2 * Math.abs(m.total.kcal - budget)) / budget + rule.score(m, goal) + 0.45 * (used[m.name] ?? 0) + (today.includes(m.name) ? 5 : 0) + jitter() * 0.35,
    }))
    .sort((a, b) => a.score - b.score);
}
const strip = ({ name, items }) => ({ name, items });

/** 7 günlük plan. layout: { main, snack } öğün sayıları. Uygun öğün hiç yoksa o öğün null kalır. */
export function makePlan({ profile, targets, style, start, seed, layout }) {
  const jitter = random(seed), used = {}, slots = mealSlots(layout);
  const days = Array.from({ length: 7 }, (_, i) => {
    const meals = {}, today = [];
    for (const slot of slots) {
      const [best] = ranked({ profile, targets, style, slot, used, today, jitter });
      meals[slot.id] = best ? strip(best) : null;
      if (best) {
        used[best.name] = (used[best.name] ?? 0) + 1;
        today.push(best.name);
      }
    }
    return { date: shiftDay(start, i), meals };
  });
  return { style, slots, days };
}

/** Plandaki tek öğünü, o hafta en az kullanılan uygun seçenekle değiştirir. */
export function swapMeal({ profile, targets, plan, day, slotId, seed }) {
  const used = {};
  for (const d of plan.days) for (const m of Object.values(d.meals)) if (m) used[m.name] = (used[m.name] ?? 0) + 1;
  const slot = planSlots(plan).find((s) => s.id === slotId), today = Object.values(plan.days[day].meals).filter(Boolean).map((m) => m.name);
  const [next] = ranked({ profile, targets, style: plan.style, slot, used, today, jitter: random(seed) });
  if (!next || today.includes(next.name)) return plan;
  const days = plan.days.map((d, i) => (i === day ? { ...d, meals: { ...d.meals, [slotId]: strip(next) } } : d));
  return { ...plan, days };
}

const COOKED = /yemeği|çorbası|pilavı|pilaki|menemen|omlet|türlü|sote|salata\b|cacık|köftesi|taze fasulye/i;
/** Verilen günden itibaren gereken her şey: alınacaklar ve evde pişecek yemekler. */
export function shoppingList(plan, from) {
  const sum = new Map();
  for (const d of plan.days) if (d.date >= from) for (const m of Object.values(d.meals)) for (const i of m?.items ?? []) sum.set(i.name, (sum.get(i.name) ?? 0) + i.grams);
  const all = [...sum].map(([name, grams]) => ({ name, grams: Math.round(grams) })).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return { buy: all.filter((x) => !COOKED.test(x.name)), cook: all.filter((x) => COOKED.test(x.name)) };
}

/* ---------- Hareket ---------- */
// MET: dinlenmeye göre kaç kat enerji harcandığı (yaklaşık ortalamalar)
export const ACTIVITIES = [
  ["Yürüyüş, normal tempo", 3.5], ["Yürüyüş, hızlı tempo", 4.5], ["Koşu, hafif tempo", 8], ["Koşu, hızlı tempo", 10.5], ["Bisiklet, rahat", 5.5], ["Bisiklet, tempolu", 8],
  ["Yüzme", 6], ["Ağırlık antrenmanı", 5], ["HIIT veya kros antrenman", 8], ["Pilates", 3], ["Yoga", 2.5], ["Dans", 5], ["Eliptik bisiklet", 5], ["Kürek makinesi", 7],
  ["İp atlama", 11], ["Merdiven çıkma", 7], ["Futbol", 7], ["Basketbol", 6.5], ["Voleybol", 4], ["Tenis", 7], ["Doğa yürüyüşü", 6], ["Ev temizliği", 3.3], ["Bahçe işi", 3.8],
].map(([name, met]) => ({ name, met }));

/** Dinlenmede zaten harcanacak enerji düşülür (MET - 1). */
export const burnedKcal = (met, kg, minutes) => Math.round((met - 1) * kg * (minutes / 60));
export const dayBurn = (activities, date) => activities.filter((a) => a.date === date).reduce((s, a) => s + a.kcal, 0);

/* ---------- Meydan okumalar ---------- */
export const CHALLENGES = [
  { id: "seker", title: "21 gün ilave şekersiz", days: 21, text: "Tatlı, şekerli içecek ve çaya şeker yok. Meyve serbest.", manual: true },
  { id: "sebze", title: "14 gün her gün sebze", days: 14, text: "Günde en az iki porsiyon sebze veya salata ye.", manual: true },
  { id: "su", title: "7 gün su hedefi", days: 7, text: "Günlük su hedefini tamamla.", check: (s, d) => (s.water[d] ?? 0) >= s.waterGoal },
  { id: "protein", title: "7 gün protein hedefi", days: 7, text: "Protein hedefinin en az %90'ına ulaş.", check: (s, d) => dayTotals(s.meals, d).protein >= s.targets.protein * 0.9 },
  { id: "kayit", title: "14 gün tam kayıt", days: 14, text: "Günde en az üç öğün kaydet.", check: (s, d) => s.meals.filter((m) => m.date === d).length >= 3 },
  { id: "hareket", title: "10 gün hareket", days: 10, text: "Günde en az 30 dakika hareket et.", check: (s, d) => s.activities.filter((a) => a.date === d).reduce((n, a) => n + a.min, 0) >= 30 },
];

/** Başlangıçtan beri başarılı günler. Arada kaçan gün ilerlemeyi sıfırlamaz. */
export function challengeProgress(ch, state, today) {
  const run = state.challenges[ch.id];
  if (!run) return null;
  let done = 0, todayDone = false;
  for (let d = run.start; d <= today; d = shiftDay(d, 1)) {
    const ok = ch.manual ? run.marks.includes(d) : ch.check(state, d);
    if (ok) done++;
    if (d === today) todayDone = ok;
  }
  return { done: Math.min(done, ch.days), todayDone, finished: done >= ch.days };
}

/* ---------- Barkod ---------- */
/** EAN-8, UPC-A, EAN-13 ve GTIN-14 sağlama basamağı. */
export function validBarcode(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const sum = [...code].reverse().reduce((s, c, i) => s + +c * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}
/** Open Food Facts ürününü uygulamanın besin biçimine çevirir; değerler eksikse null. */
export function fromProduct(p) {
  const n = p?.nutriments ?? {}, val = (k) => (Number.isFinite(+n[k]) && n[k] !== "" && n[k] != null ? +n[k] : null);
  const kcal = val("energy-kcal_100g") ?? (val("energy_100g") === null ? null : Math.round(val("energy_100g") / 4.184));
  const protein = val("proteins_100g"), carbs = val("carbohydrates_100g"), fat = val("fat_100g");
  if ([kcal, protein, carbs, fat].some((v) => v === null || v < 0)) return null;
  // Arama servisi markaları dizi ve "xx:" önekiyle, ürün servisi virgüllü metin olarak verir.
  const raw = (p.product_name_tr || p.product_name || "Paketli ürün").trim(), title = raw[0].toLocaleUpperCase("tr") + raw.slice(1);
  const brand = String((Array.isArray(p.brands) ? p.brands[0] : (p.brands ?? "").split(",")[0]) ?? "").replace(/^[a-z]{2}:/, "").trim();
  const serving = +p.serving_quantity;
  return {
    name: (brand && !title.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${title}` : title).slice(0, 120),
    portion: serving > 0 && serving <= 1000 ? serving : 100, kcal, protein, carbs, fat, fiber: val("fiber_100g") ?? 0,
  };
}

/* ---------- Takvim hatırlatıcıları ---------- */
/** Telefon takviminin her gün alarm vereceği .ics dosyası. times: [{ title, time: "08:30" }] */
export function remindersIcs(times, date) {
  const d = date.replaceAll("-", "");
  const events = times.flatMap(({ title, time }, i) => [
    "BEGIN:VEVENT", `UID:fitbetter-${i}-${time.replace(":", "")}@fitbetter`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T${time.replace(":", "")}00`, "DURATION:PT10M",
    "RRULE:FREQ=DAILY", `SUMMARY:${title}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT",
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FitBetter//TR", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].join("\r\n");
}

export const planTotals = (day) => sumItems(Object.values(day.meals).flatMap((m) => m?.items ?? []));
