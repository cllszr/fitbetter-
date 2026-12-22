import test from "node:test";
import assert from "node:assert/strict";
import * as I from "../public/insights.js";
import { FOODS } from "../public/foods.js";
import { fromFood } from "../public/logic.js";

const food = (name) => fromFood(FOODS.find((f) => f.name === name));
const targets = { kcal: 2000, protein: 100, carbs: 225, fat: 67 };

test("tokluk puanı: çorba ve tavuk, cips ve baldan yüksek; düşük kalorili besinde puan yok", () => {
  const soup = I.satiety(food("Mercimek çorbası")), egg = I.satiety(food("Yumurta, haşlanmış")), honey = I.satiety(food("Bal"));
  assert.ok(soup >= 65, `çorba ${soup}`);
  assert.ok(egg >= 40 && egg < 65, `yumurta ${egg}`);
  assert.ok(honey < 40, `bal ${honey}`);
  assert.equal(I.satiety({ name: "Çay", grams: 200, kcal: 2, protein: 0, carbs: 0, fat: 0 }), null);
  assert.equal(I.satietyLabel(70), "yüksek");
  assert.equal(I.satietyLabel(null), "");
  for (const f of FOODS) {
    const v = I.satiety(fromFood(f));
    assert.ok(v === null || (v >= 0 && v <= 100), f.name);
  }
});

test("net karbonhidrat lif düşülerek bulunur ve eksiye inmez", () => {
  assert.equal(I.netCarbs({ carbs: 30, fiber: 8 }), 22);
  assert.equal(I.netCarbs({ carbs: 2, fiber: 5 }), 0);
});

test("gün sonu özeti hedefe göre doğru satırları ve öneriyi verir", () => {
  const meal = (kcal, protein, feel) => ({ items: [{ name: "x", grams: 300, kcal, protein, carbs: 50, fat: 20, fiber: 15 }], feel });
  const good = I.dayReview({ meals: [meal(1000, 50), meal(1000, 50)], targets, water: 2000, waterGoal: 2000 });
  assert.ok(good.lines.every((l) => l.ok), JSON.stringify(good.lines));
  assert.match(good.note, /Güzel/);

  const low = I.dayReview({ meals: [meal(900, 60)], targets, water: 500, waterGoal: 2000 });
  assert.match(low.lines[0].text, /1100 kcal altında/);
  assert.match(low.note, /çok az/);

  const over = I.dayReview({ meals: [meal(1400, 60, { after: "fazla" }), meal(1200, 50)], targets });
  assert.match(over.lines[0].text, /600 kcal aştın/);
  assert.ok(over.lines.some((l) => /fazla tok/.test(l.text)));
  assert.match(over.note, /yavaş ye/);

  const protein = I.dayReview({ meals: [meal(2000, 40)], targets });
  assert.match(protein.note, /protein/);
});

test("haftalık analiz yalnızca kayıtlı günleri sayar", () => {
  const m = (date, kcal, protein) => ({ date, items: [{ name: "x", grams: 100, kcal, protein, carbs: 0, fat: 0 }] });
  const meals = [m("2026-12-20", 2050, 95), m("2026-12-19", 2600, 50), m("2026-12-10", 2000, 100)];
  assert.deepEqual(I.weekReport(meals, () => targets, 7, "2026-12-20"), { logged: 2, onTarget: 1, protein: 1, days: 7 });
});

test("seri hedefi ve kilometre taşları", () => {
  assert.deepEqual(I.streakGoal(5, 7), { goal: 7, done: 5 / 7, reached: false, next: null, earned: [3], upcoming: 7 });
  const r = I.streakGoal(15, 14);
  assert.equal(r.reached, true);
  assert.equal(r.next, 30);
  assert.deepEqual(r.earned, [3, 7, 14]);
});

test("favori aynı içerikle ikinci kez eklenmez, ikinci dokunuş çıkarır", () => {
  const meal = { id: "a", name: "Kahvaltı", items: [{ name: "Yumurta", grams: 100, kcal: 155, protein: 13, carbs: 1, fat: 11, thumb: "x" }] };
  let f = I.toggleFav([], meal);
  assert.equal(f.length, 1);
  assert.equal(f[0].items[0].thumb, undefined);
  assert.ok(I.isFav(f, meal.items));
  f = I.toggleFav(f, { ...meal, id: "b" });
  assert.equal(f.length, 0);
});
