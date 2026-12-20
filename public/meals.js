// Hazır öğünler ve hedefe göre otomatik seçim. Yapay zekâ gerektirmez.
import { FOODS } from "./foods.js";
import { fold, fromFood, goalOf, sumItems } from "./logic.js";
import { HOW } from "./recipes.js";

const FOOD = new Map(FOODS.map((f) => [f.name, f]));

// Her besinin içerdiği (veya ev tarifinde sık bulunan) alerjen ve hayvansal içerikler.
// Öğünlerde kullanılan her besin burada yazılı olmalı; test bunu denetler.
export const TAGS = {
  "Yumurta, haşlanmış": ["yumurta"], "Omlet": ["yumurta", "sut"], "Menemen": ["yumurta", "sut"],
  "Beyaz peynir": ["sut"], "Lor peyniri": ["sut"], "Zeytin": [], "Bal": ["bal"], "Zeytinyağı": [],
  "Tam buğday ekmeği": ["gluten", "susam", "soya"], "Yulaf ezmesi, kuru": ["gluten"],
  "Mercimek çorbası": ["gluten", "sut"], "Ezogelin çorbası": ["gluten", "sut"],
  "Pirinç pilavı": ["gluten", "sut"], "Bulgur pilavı": ["gluten", "sut"], "Makarna, haşlanmış": ["gluten"],
  "Tavuk göğsü, ızgara": ["et"], "Tavuk but, fırın": ["et"], "Köfte, ızgara": ["et", "gluten", "yumurta"], "Dana biftek, ızgara": ["et"],
  "Somon, ızgara": ["balik"], "Levrek, ızgara": ["balik"], "Ton balığı, süzülmüş": ["balik"],
  "Kuru fasulye yemeği": [], "Nohut yemeği": [], "Yeşil mercimek yemeği": ["gluten"], "Barbunya pilaki": [],
  "Taze fasulye, zeytinyağlı": [], "Ispanak yemeği": [], "Çoban salata": [], "Mevsim salata, yağsız": [],
  "Domates": [], "Salatalık": [], "Havuç": [], "Brokoli, haşlanmış": [], "Patates, haşlanmış": [], "Avokado": [],
  "Yoğurt, tam yağlı": ["sut"], "Süzme yoğurt": ["sut"], "Cacık": ["sut"], "Ayran": ["sut"], "Kefir": ["sut"], "Süt, yarım yağlı": ["sut"],
  "Kaşar peyniri": ["sut"], "Tereyağı": ["sut"], "Granola": ["gluten", "kuruyemis", "susam", "sut"], "Protein tozu (whey)": ["sut", "soya"],
  "Chia tohumu": [], "Hindi göğsü, ızgara": ["et"], "Kinoa, haşlanmış": [], "Karides, ızgara": ["balik"], "Tofu": ["soya"],
  "Mercimek köftesi": ["gluten"], "Kabak yemeği": [], "Türlü": [], "Tavuk sote": ["et"], "Humus": ["susam"], "Leblebi": [], "Armut": [], "Kivi": [],
  "Elma": [], "Muz": [], "Portakal": [], "Çilek": [],
  "Ceviz": ["kuruyemis"], "Badem": ["kuruyemis"], "Fıstık ezmesi": ["kuruyemis"],
};

// tür, ad, [besin, gram]...
export const MEALS = [
  ["kahvalti", "Yumurtalı klasik kahvaltı", ["Yumurta, haşlanmış", 100], ["Beyaz peynir", 30], ["Tam buğday ekmeği", 30], ["Domates", 120], ["Salatalık", 120]],
  ["kahvalti", "Menemen ve tam buğday ekmeği", ["Menemen", 200], ["Tam buğday ekmeği", 60]],
  ["kahvalti", "Muzlu yulaf kasesi", ["Yulaf ezmesi, kuru", 40], ["Süt, yarım yağlı", 200], ["Muz", 120]],
  ["kahvalti", "Süzme yoğurt, çilek ve yulaf", ["Süzme yoğurt", 225], ["Çilek", 150], ["Yulaf ezmesi, kuru", 20]],
  ["kahvalti", "Omlet ve söğüş", ["Omlet", 120], ["Domates", 120], ["Salatalık", 120], ["Tam buğday ekmeği", 30]],
  ["kahvalti", "Lorlu ekmek ve zeytin", ["Lor peyniri", 100], ["Tam buğday ekmeği", 60], ["Zeytin", 25], ["Domates", 120]],
  ["kahvalti", "Avokadolu ekmek ve söğüş", ["Avokado", 75], ["Tam buğday ekmeği", 60], ["Domates", 120], ["Salatalık", 120]],
  ["kahvalti", "Fıstık ezmeli muzlu yulaf", ["Yulaf ezmesi, kuru", 40], ["Fıstık ezmesi", 20], ["Muz", 120]],
  ["kahvalti", "Yumurta, patates ve avokado", ["Yumurta, haşlanmış", 100], ["Patates, haşlanmış", 150], ["Avokado", 75]],
  ["kahvalti", "Avokadolu patates ve portakal", ["Patates, haşlanmış", 225], ["Avokado", 75], ["Domates", 120], ["Portakal", 150]],
  ["kahvalti", "Kaşarlı omlet ve avokado", ["Omlet", 120], ["Kaşar peyniri", 15], ["Avokado", 75]],
  ["kahvalti", "Yoğurtlu yumurta (çılbır)", ["Yumurta, haşlanmış", 100], ["Süzme yoğurt", 150], ["Tereyağı", 5], ["Tam buğday ekmeği", 30]],
  ["kahvalti", "Elmalı yoğurtlu granola", ["Yoğurt, tam yağlı", 200], ["Granola", 40], ["Elma", 90]],
  ["kahvalti", "Çilekli protein yulafı", ["Yulaf ezmesi, kuru", 40], ["Protein tozu (whey)", 30], ["Çilek", 150]],
  ["kahvalti", "Kivili chia puding", ["Süt, yarım yağlı", 300], ["Chia tohumu", 30], ["Kivi", 75]],
  ["ana", "Hindi, kinoa ve salata", ["Hindi göğsü, ızgara", 150], ["Kinoa, haşlanmış", 150], ["Mevsim salata, yağsız", 150], ["Zeytinyağı", 10]],
  ["ana", "Avokadolu tavuk salatası", ["Tavuk göğsü, ızgara", 150], ["Mevsim salata, yağsız", 225], ["Avokado", 75], ["Zeytinyağı", 10]],
  ["ana", "Karidesli sebze tabağı", ["Karides, ızgara", 180], ["Brokoli, haşlanmış", 150], ["Çoban salata", 200], ["Zeytinyağı", 10]],
  ["ana", "Somon ve brokoli", ["Somon, ızgara", 150], ["Brokoli, haşlanmış", 225], ["Zeytinyağı", 5]],
  ["ana", "Biftek ve yeşil salata", ["Dana biftek, ızgara", 150], ["Mevsim salata, yağsız", 225], ["Zeytinyağı", 10]],
  ["ana", "Köfte, cacık ve salata", ["Köfte, ızgara", 120], ["Cacık", 200], ["Mevsim salata, yağsız", 150]],
  ["ana", "Tavuk sote ve bulgur", ["Tavuk sote", 200], ["Bulgur pilavı", 150]],
  ["ana", "Tofu, kinoa ve brokoli", ["Tofu", 180], ["Kinoa, haşlanmış", 150], ["Brokoli, haşlanmış", 150]],
  ["ana", "Mercimek köftesi ve ayran", ["Mercimek köftesi", 225], ["Ayran", 250], ["Mevsim salata, yağsız", 150]],
  ["ana", "Kabak yemeği, yoğurt ve bulgur", ["Kabak yemeği", 200], ["Yoğurt, tam yağlı", 200], ["Bulgur pilavı", 150]],
  ["ana", "Türlü ve kinoa", ["Türlü", 300], ["Kinoa, haşlanmış", 150]],
  ["ara", "Humus ve havuç", ["Humus", 60], ["Havuç", 70]],
  ["ara", "Leblebi ve ayran", ["Leblebi", 30], ["Ayran", 250]],
  ["ara", "Kaşar ve ceviz", ["Kaşar peyniri", 30], ["Ceviz", 12.5]],
  ["ara", "Armut ve badem", ["Armut", 170], ["Badem", 12.5]],
  ["ara", "Sütlü protein içeceği", ["Protein tozu (whey)", 30], ["Süt, yarım yağlı", 200]],
  ["ana", "Izgara tavuk, bulgur ve salata", ["Tavuk göğsü, ızgara", 150], ["Bulgur pilavı", 150], ["Mevsim salata, yağsız", 150]],
  ["ana", "Izgara tavuk, patates ve brokoli", ["Tavuk göğsü, ızgara", 150], ["Patates, haşlanmış", 150], ["Brokoli, haşlanmış", 150], ["Zeytinyağı", 10]],
  ["ana", "Izgara köfte, pilav ve çoban salata", ["Köfte, ızgara", 120], ["Pirinç pilavı", 75], ["Çoban salata", 200]],
  ["ana", "Biftek ve sebze", ["Dana biftek, ızgara", 150], ["Brokoli, haşlanmış", 150], ["Patates, haşlanmış", 150]],
  ["ana", "Fırın tavuk but ve pilav", ["Tavuk but, fırın", 150], ["Pirinç pilavı", 150], ["Cacık", 200]],
  ["ana", "Izgara somon ve salata", ["Somon, ızgara", 150], ["Çoban salata", 200], ["Patates, haşlanmış", 150]],
  ["ana", "Izgara levrek ve brokoli", ["Levrek, ızgara", 150], ["Brokoli, haşlanmış", 150], ["Patates, haşlanmış", 150], ["Zeytinyağı", 10]],
  ["ana", "Ton balıklı makarna", ["Makarna, haşlanmış", 180], ["Ton balığı, süzülmüş", 80], ["Domates", 120], ["Zeytinyağı", 10]],
  ["ana", "Mercimek çorbası ve tavuklu salata", ["Mercimek çorbası", 250], ["Tavuk göğsü, ızgara", 75], ["Mevsim salata, yağsız", 150], ["Tam buğday ekmeği", 30]],
  ["ana", "Kuru fasulye, bulgur ve cacık", ["Kuru fasulye yemeği", 200], ["Bulgur pilavı", 75], ["Cacık", 200]],
  ["ana", "Nohut, bulgur ve ayran", ["Nohut yemeği", 200], ["Bulgur pilavı", 75], ["Ayran", 250]],
  ["ana", "Yeşil mercimek ve yoğurt", ["Yeşil mercimek yemeği", 200], ["Yoğurt, tam yağlı", 200], ["Mevsim salata, yağsız", 150]],
  ["ana", "Ispanak, yumurta ve yoğurt", ["Ispanak yemeği", 200], ["Yumurta, haşlanmış", 100], ["Yoğurt, tam yağlı", 200]],
  ["ana", "Ezogelin ve omlet", ["Ezogelin çorbası", 250], ["Omlet", 120], ["Mevsim salata, yağsız", 150]],
  ["ana", "Nohut, patates ve salata", ["Nohut yemeği", 200], ["Patates, haşlanmış", 150], ["Çoban salata", 200]],
  ["ana", "Barbunya pilaki ve patates", ["Barbunya pilaki", 180], ["Patates, haşlanmış", 150], ["Mevsim salata, yağsız", 150]],
  ["ana", "Kuru fasulye ve çoban salata", ["Kuru fasulye yemeği", 300], ["Çoban salata", 200]],
  ["ana", "Taze fasulye, nohut ve avokado", ["Taze fasulye, zeytinyağlı", 180], ["Nohut yemeği", 200], ["Avokado", 75]],
  ["ara", "Süzme yoğurt ve çilek", ["Süzme yoğurt", 150], ["Çilek", 150]],
  ["ara", "Elma ve ceviz", ["Elma", 180], ["Ceviz", 12.5]],
  ["ara", "Kefir ve muz", ["Kefir", 200], ["Muz", 120]],
  ["ara", "Haşlanmış yumurta ve havuç", ["Yumurta, haşlanmış", 50], ["Havuç", 70]],
  ["ara", "Yoğurt ve badem", ["Yoğurt, tam yağlı", 200], ["Badem", 12.5]],
  ["ara", "Lor peyniri ve domates", ["Lor peyniri", 100], ["Domates", 120]],
  ["ara", "Fıstık ezmeli elma", ["Elma", 180], ["Fıstık ezmesi", 20]],
  ["ara", "Çilek ve portakal", ["Çilek", 150], ["Portakal", 150]],
  ["ara", "Avokado ve salatalık", ["Avokado", 75], ["Salatalık", 120]],
].map(([type, name, ...parts]) => ({ type, name, parts, how: HOW[name] }));

/* ---------- Alerji ve tercih süzgeci ---------- */
const WORDS = [
  ["sut", /\b(sut|laktoz|peynir|yogurt|kazein)/], ["gluten", /\b(gluten|bugday|colyak|un\b|arpa|yulaf)/], ["yumurta", /\byumurta/],
  ["balik", /\b(balik|deniz|somon|karides|midye|kabuklu|ton\b)/], ["kuruyemis", /\b(findik|ceviz|badem|fistik|yer ?fisti|kuruyemis|kuru yemis|kaju)/],
  ["susam", /\bsusam/], ["soya", /\bsoya/], ["bal", /\b(bal|ari)\b/], ["et", /\b(kirmizi et|et|tavuk)\b/],
];
const DIETS = [
  [/\bvegan/, ["et", "balik", "sut", "yumurta", "bal"]],
  [/\bvej[ae]t[ae]r/, ["et", "balik"]],
  [/\b(pesketaryen|pesketeryan|peskataryen)/, ["et"]],
];

/** Serbest yazılmış alerji ve tercihlerden süzgeç kurar. unknown: hazır listenin tanımadığı ifadeler. */
export function readLimits({ allergies = "", diet = "" }) {
  const avoid = new Set(), names = [], unknown = [];
  let maxCarbs = Infinity;
  const split = (s) => s.split(/[,;\n/]| ve /).map((x) => x.trim()).filter((x) => x && !/^(yok|hayir|hic|-)$/.test(fold(x)));
  for (const raw of split(allergies)) {
    const t = fold(raw), hits = WORDS.filter(([, re]) => re.test(t));
    hits.forEach(([tag]) => avoid.add(tag));
    const word = t.replace(/\s*(alerjisi|alerjim|alerji|intoleransi)\b.*/, "");
    names.push(word);
    if (!hits.length && !FOODS.some((f) => fold(f.name).includes(word))) unknown.push(raw);
  }
  for (const raw of split(diet)) {
    const t = fold(raw);
    const rule = DIETS.find(([re]) => re.test(t));
    const free = WORDS.filter(([, re]) => re.test(t)); // "glutensiz", "laktozsuz", "et yemiyorum"
    if (rule) rule[1].forEach((x) => avoid.add(x));
    else if (/\b(keto|ketojenik|dusuk karb)/.test(t)) maxCarbs = 25;
    else if (free.length && /(siz|suz|yemiyorum|yemem|tuketmiyorum)/.test(t)) free.forEach(([tag]) => avoid.add(tag));
    else unknown.push(raw);
  }
  return { avoid, names, unknown, maxCarbs };
}

export const allowed = (meal, limits) =>
  meal.parts.every(([food]) => !TAGS[food].some((t) => limits.avoid.has(t)) && !limits.names.some((n) => n && fold(food).includes(n)));

/* ---------- Öğün düzeni ---------- */
const MAINS = {
  2: [["Kahvaltı", "09:00"], ["Akşam yemeği", "19:00"]],
  3: [["Kahvaltı", "08:30"], ["Öğle yemeği", "13:00"], ["Akşam yemeği", "19:30"]],
  4: [["Kahvaltı", "08:00"], ["Öğle yemeği", "12:00"], ["İkindi yemeği", "16:00"], ["Akşam yemeği", "20:00"]],
};
export const MAIN_COUNTS = [2, 3, 4];
export const SNACK_COUNTS = [0, 1, 2, 3];
export const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Bozuk veya eksik düzeni 3 ana + 1 ara öğüne çeker. */
export const validLayout = (l) => ({
  main: MAIN_COUNTS.includes(+l?.main) ? +l.main : 3,
  snack: SNACK_COUNTS.includes(+l?.snack) ? +l.snack : 1,
});

/**
 * Kullanıcının seçtiği ana ve ara öğün sayısından günün öğünleri.
 * Ara öğünler önce ana öğünlerin arasına (geçten erkene), sonra akşamdan sonraya yerleşir.
 * share: günlük kalorinin payı (toplamı 1).
 */
export function mealSlots(layout) {
  const { main, snack } = validLayout(layout), mains = MAINS[main];
  const order = [...Array(main - 1).keys()].reverse().concat(main - 1);
  const per = Array(main).fill(0);
  for (let i = 0; i < snack; i++) per[order[i % order.length]]++;
  const slots = [];
  let n = 0;
  mains.forEach(([label, time], i) => {
    const t = toMin(time), next = i < main - 1 ? toMin(mains[i + 1][1]) : null;
    slots.push({ id: `m${i + 1}`, type: i === 0 ? "kahvalti" : "ana", label, time, share: i === 0 ? 0.8 : 1 });
    for (let k = 1; k <= per[i]; k++) {
      const at = next ? t + ((next - t) * k) / (per[i] + 1) : Math.min(t + 120 * k, 23 * 60);
      n++;
      slots.push({ id: `a${n}`, type: "ara", label: snack > 1 ? `Ara öğün ${n}` : "Ara öğün", time: toTime(Math.round(at / 15) * 15), share: 0.35 });
    }
  });
  const sum = slots.reduce((s, x) => s + x.share, 0);
  return slots.map((s) => ({ ...s, share: s.share / sum }));
}

const NIGHT = { id: "gece", type: "ara", label: "Hafif ara öğün", share: 0 };
/** Saatin denk geldiği öğünün sırası: iki öğün saatinin ortası sınırdır. Son öğünden 2,5 saat sonrası gecedir (slots.length). */
export function slotAt(minutes, slots) {
  const t = minutes < 300 ? minutes + 1440 : minutes, last = slots.length - 1;
  if (t >= toMin(slots[last].time) + 150) return slots.length;
  let i = 0;
  while (i < last && t >= (toMin(slots[i].time) + toMin(slots[i + 1].time)) / 2) i++;
  return i;
}

/** Porsiyonu bütçeye yaklaştırır; miktarlar yarım porsiyonun katı kalır (yumurta tam). */
export function fit(meal, budget) {
  const base = sumItems(meal.parts.map(([f, g]) => fromFood(FOOD.get(f), g))).kcal;
  const factor = Math.min(2, Math.max(0.6, budget / base)); // günde iki öğün yiyenin porsiyonu büyük olur
  const items = meal.parts.map(([name, grams]) => {
    const food = FOOD.get(name), unit = name.startsWith("Yumurta") ? food.portion : food.portion / 2;
    return fromFood(food, Math.max(unit, Math.round((grams * factor) / unit) * unit));
  });
  return { name: meal.name, how: meal.how, items, total: sumItems(items) };
}

/**
 * Günün her öğünü için bir öneri: kalan kalori, açık kalan öğünlere payına göre dağıtılır.
 * Yenmiş öğün "eaten", saati geçmiş ama kaydı olmayan "missed", sıradakiler "open" olur.
 * planned: { slotId: yemek adı } haftalık plandan gelir; ilk sayfada önce o önerilir.
 * page her artışta açık öğünlerin önerisini değiştirir. now: gece yarısından beri dakika.
 */
export function dayMenu({ profile, targets, todayMeals, now, layout, page = 0, planned = {} }) {
  const slots = mealSlots(layout), goal = goalOf(profile), limits = readLimits(profile), cur = slotAt(now, slots);
  const where = (m) => slotAt(toMin(m.time), slots);
  const left = targets.kcal - sumItems(todayMeals.flatMap((m) => m.items)).kcal;
  const rows = slots.map((slot, i) => {
    const eaten = todayMeals.filter((m) => where(m) === i);
    return { slot, eaten, status: eaten.length ? "eaten" : i < cur ? "missed" : "open" };
  });
  if (cur === slots.length) {
    const eaten = todayMeals.filter((m) => where(m) === cur);
    rows.push({ slot: NIGHT, eaten, status: eaten.length ? "eaten" : "open", night: true });
  }
  const open = rows.filter((r) => r.status === "open"), rest = open.reduce((s, r) => s + r.slot.share, 0);
  const caps = { kahvalti: [250, 0.35], ana: [300, 0.45], ara: [100, goal === "al" ? 0.2 : 0.13] };
  const proteinWeight = { ver: 1, koru: 0.5, al: 0.3 }[goal];
  const used = new Set(todayMeals.map((m) => m.name));
  for (const r of open) {
    const [min, max] = caps[r.slot.type], share = r.night ? 1 : r.slot.share / rest;
    r.budget = Math.round(Math.min(Math.max(left * share, min), targets.kcal * Math.max(max, r.slot.share * 1.3)));
    const list = MEALS.filter((m) => m.type === r.slot.type && allowed(m, limits))
      .map((m) => fit(m, r.budget))
      .filter((m) => m.total.carbs <= limits.maxCarbs && !used.has(m.name))
      .map((m) => ({ ...m, score: Math.abs(m.total.kcal - r.budget) / r.budget - (proteinWeight * m.total.protein * 4) / m.total.kcal }))
      .sort((a, b) => a.score - b.score);
    const fromPlan = page === 0 ? list.find((m) => m.name === planned[r.slot.id]) : null;
    r.pick = fromPlan ?? list[page % Math.min(list.length, 5)] ?? null;
    r.planned = Boolean(fromPlan);
    if (r.pick) used.add(r.pick.name);
  }
  return { goal, limits, rows };
}
