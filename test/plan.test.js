import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../public/plan.js";
import { MEALS, TAGS } from "../public/meals.js";
import { computeTargets, withBurn } from "../public/logic.js";

const base = { sex: "kadin", age: 30, height: 165, weight: 70, startWeight: 70, activity: "hafif", targetWeight: 62, allergies: "", diet: "" };
const plan = (over = {}, style = "dengeli", seed = 1) => {
  const profile = { ...base, ...over };
  return P.makePlan({ profile, targets: computeTargets(profile), style, start: "2026-12-28", seed });
};
const meals = (p) => p.days.flatMap((d) => Object.values(d.meals));

test("her öğünün tarifi var", () => {
  for (const m of MEALS) assert.ok(m.how, m.name);
});

test("plan yedi gün, kaloriye yakın ve yıl sonunu geçebiliyor", () => {
  for (const style of Object.keys(P.STYLES)) for (const targetWeight of [62, 70, 78]) {
    const p = plan({ targetWeight }, style), goal = computeTargets({ ...base, targetWeight }).kcal;
    assert.equal(p.days.length, 7);
    assert.equal(p.days[6].date, "2027-01-03");
    for (const d of p.days) {
      const { kcal } = P.planTotals(d);
      assert.ok(Math.abs(kcal - goal) / goal < 0.2, `${style} ${targetWeight}: ${kcal} / ${goal}`);
      assert.notEqual(d.meals.m2.name, d.meals.m3.name);
    }
  }
});

test("plan seçilen öğün sayısına uyar", () => {
  for (const [main, snack] of [[2, 0], [3, 2], [4, 3]]) {
    const profile = base, goal = computeTargets(profile).kcal;
    const p = P.makePlan({ profile, targets: computeTargets(profile), style: "dengeli", start: "2026-12-28", seed: 3, layout: { main, snack } });
    assert.equal(p.slots.length, main + snack);
    for (const d of p.days) {
      assert.equal(Object.keys(d.meals).length, main + snack);
      const { kcal } = P.planTotals(d);
      assert.ok(Math.abs(kcal - goal) / goal < 0.2, `${main}+${snack}: ${kcal} / ${goal}`);
    }
  }
});

test("plan çeşitli, tohum değişince değişiyor", () => {
  const p = plan(), count = {};
  for (const m of meals(p)) count[m.name] = (count[m.name] ?? 0) + 1;
  assert.ok(Math.max(...Object.values(count)) <= 3, JSON.stringify(count));
  assert.deepEqual(plan(), p);
  assert.notDeepEqual(plan({}, "dengeli", 2), p);
});

test("plan stilleri gerçekten fark yaratıyor", () => {
  const sum = (p, k) => p.days.reduce((s, d) => s + P.planTotals(d)[k], 0);
  assert.ok(sum(plan({}, "protein"), "protein") > sum(plan({}, "akdeniz"), "protein"));
  assert.ok(sum(plan({}, "dusukkarb"), "carbs") < sum(plan(), "carbs") * 0.8);
  assert.ok(meals(plan({}, "etsiz")).every((m) => m.items.every((i) => !TAGS[i.name].some((t) => t === "et" || t === "balik"))));
});

test("plan alerjiye uyar", () => {
  for (const [allergies, tag] of [["süt", "sut"], ["gluten", "gluten"], ["fındık", "kuruyemis"]])
    for (const m of meals(plan({ allergies }))) assert.ok(m && m.items.every((i) => !TAGS[i.name].includes(tag)), `${allergies}: ${m?.name}`);
});

test("öğün değiştirme yalnızca o öğünü değiştirir", () => {
  const p = plan(), profile = base;
  const q = P.swapMeal({ profile, targets: computeTargets(profile), plan: p, day: 2, slotId: "m3", seed: 5 });
  assert.notEqual(q.days[2].meals.m3.name, p.days[2].meals.m3.name);
  assert.deepEqual(q.days[1], p.days[1]);
  assert.deepEqual(q.days[2].meals.m2, p.days[2].meals.m2);
});

test("alışveriş listesi kalan günleri toplar", () => {
  const p = plan(), full = P.shoppingList(p, "2026-12-28"), last = P.shoppingList(p, "2027-01-03");
  assert.ok(full.buy.length > last.buy.length);
  for (const x of full.cook) assert.notEqual(x.name, "Salatalık");
  const total = (l) => [...l.buy, ...l.cook].reduce((s, x) => s + x.grams, 0);
  const grams = meals(p).flatMap((m) => m.items).reduce((s, i) => s + i.grams, 0);
  assert.ok(Math.abs(total(full) - grams) < 30);
});

test("yakılan kalori dinlenme payı düşülerek hesaplanır", () => {
  assert.equal(P.burnedKcal(3.5, 70, 60), 175);
  assert.equal(withBurn({ kcal: 1600, carbs: 100, protein: 90, fat: 50 }, 200).kcal, 1800);
});

test("meydan okuma kaçan günde sıfırlanmaz", () => {
  const water = { "2026-12-20": 2000, "2026-12-21": 500, "2026-12-22": 2500 };
  const s = { water, waterGoal: 2000, meals: [], activities: [], challenges: { su: { start: "2026-12-20", marks: [] }, seker: { start: "2026-12-20", marks: ["2026-12-21"] } } };
  const get = (id) => P.challengeProgress(P.CHALLENGES.find((c) => c.id === id), s, "2026-12-22");
  assert.deepEqual(get("su"), { done: 2, todayDone: true, finished: false });
  assert.deepEqual(get("seker"), { done: 1, todayDone: false, finished: false });
  assert.equal(get("protein"), null);
});

test("barkod doğrulama ve ürün çevirme", () => {
  assert.ok(P.validBarcode("3017620422003"));
  assert.ok(!P.validBarcode("3017620422004"));
  assert.ok(!P.validBarcode("123"));
  const p = { product_name: "Nutella", brands: "Ferrero, Nutella", serving_quantity: "15", nutriments: { "energy-kcal_100g": 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } };
  assert.deepEqual(P.fromProduct(p), { name: "Ferrero Nutella", portion: 15, kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: 0 });
  assert.equal(P.fromProduct({ product_name: "x", nutriments: { "energy-kcal_100g": 100 } }), null);
  assert.equal(P.fromProduct(undefined), null);
});

test("takvim dosyası günlük alarm içerir", () => {
  const ics = P.remindersIcs([{ title: "Kahvaltı", time: "08:30" }], "2026-12-20");
  assert.match(ics, /DTSTART:20261220T083000\r\n/);
  assert.match(ics, /RRULE:FREQ=DAILY/);
});

test("arama servisinin ürün biçimi de okunur", () => {
  const f = P.fromProduct({ product_name_tr: "karabuğday ekmeği", brands: ["xx:ridada"], nutriments: { "energy-kcal_100g": 208, proteins_100g: 7.6, carbohydrates_100g: 31.6, fat_100g: 5.7, fiber_100g: 7 } });
  assert.equal(f.name, "ridada Karabuğday ekmeği");
  assert.equal(f.portion, 100);
  assert.equal(f.fiber, 7);
  assert.equal(P.fromProduct({ product_name: "x", brands: [], nutriments: { "energy-kcal_100g": 100 } }), null);
});
