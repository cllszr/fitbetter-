import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../public/logic.js";
import { FOODS } from "../public/foods.js";

const base = { sex: "kadin", age: 30, height: 165, weight: 65, activity: "hafif", targetWeight: 65 };

test("günlük hedef Mifflin-St Jeor ile hesaplanır", () => {
  // BMR = 650 + 1031.25 - 150 - 161 = 1370.25; x1.375 = 1884
  assert.equal(L.computeTargets(base).kcal, 1880);
  assert.equal(L.computeTargets({ ...base, targetWeight: 58 }).kcal, 1600);
});
test("makrolar kaloriye denk gelir", () => {
  for (const weight of [45, 65, 140]) for (const d of [-8, 0, 8]) {
    const t = L.computeTargets({ ...base, weight, targetWeight: weight + d });
    assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal) <= 4);
    assert.ok(t.carbs > 0);
  }
});
test("kalori alt sınırın altına inmez", () => {
  assert.equal(L.computeTargets({ ...base, age: 80, height: 145, weight: 42, activity: "az", targetWeight: 39 }).kcal, 1200);
});
test("zayıf veya hamile kişiye kalori açığı verilmez", () => {
  assert.equal(L.goalOf({ ...base, weight: 48, targetWeight: 45 }), "koru");
  assert.equal(L.goalOf({ ...base, pregnant: true, targetWeight: 58 }), "koru");
});
test("yönü hedef kilo belirler", () => {
  const p = { ...base, weight: 70, startWeight: 70, targetWeight: 62 };
  assert.equal(L.goalOf(p), "ver");
  assert.equal(L.goalOf({ ...p, weight: 62.3 }), "koru");
  assert.equal(L.goalOf({ ...p, weight: 60 }), "koru", "hedef geçilince kilo aldırmaya dönmez");
  assert.equal(L.goalOf({ ...p, targetWeight: 76 }), "al");
  assert.equal(L.goalOf({ ...base, startWeight: 65, weight: 66.5 }), "koru", "korurken küçük oynama yönü değiştirmez");
  assert.equal(L.goalOf({ ...base, targetWeight: undefined, goal: "ver" }), "ver", "eski kayıtlar çalışır");
});
test("hedef kilo planı", () => {
  const p = { ...base, weight: 67, startWeight: 70, targetWeight: 64 };
  const plan = L.weightPlan(p, L.computeTargets(p).kcal);
  assert.equal(plan.done, 0.5);
  assert.ok(plan.weeks > 8 && plan.weeks < 20, String(plan.weeks));
  assert.equal(L.weightPlan(p, 3500).weeks, null, "kalori fazlasıyla kilo verme süresi verilmez");
  assert.equal(L.minTargetWeight(165), 50.5);
});
test("gram değişince değerler oranlanır", () => {
  const it = { name: "x", grams: 100, kcal: 200, protein: 10, carbs: 20, fat: 5 };
  assert.deepEqual(L.scaleItem(it, 150), { name: "x", grams: 150, kcal: 300, protein: 15, carbs: 30, fat: 7.5, fiber: 0 });
  assert.equal(L.scaleItem(it, 0), it);
  assert.equal(L.scaleItem(it, NaN), it);
});
test("seri bugünden veya dünden geriye sayılır", () => {
  const m = (...d) => d.map((date) => ({ date }));
  assert.equal(L.streak(m("2026-03-01", "2026-02-28", "2026-02-26"), "2026-03-01"), 2);
  assert.equal(L.streak(m("2026-02-28"), "2026-03-01"), 1);
  assert.equal(L.streak(m("2026-02-27"), "2026-03-01"), 0);
});
test("son öğün gelecekteki öğünleri saymaz", () => {
  const meals = [{ date: "2026-03-01", time: "12:00" }, { date: "2026-03-01", time: "20:00" }];
  assert.equal(L.lastMealTime(meals, new Date(2026, 2, 1, 15).getTime()), new Date(2026, 2, 1, 12).getTime());
  assert.equal(L.lastMealTime([]), null);
});
test("sayı girişi virgülü kabul eder", () => {
  assert.equal(L.num("72,5"), 72.5);
  assert.ok(Number.isNaN(L.num("")));
  assert.ok(Number.isNaN(L.num("abc")));
});
test("arama Türkçe karakter olmadan da bulur", () => {
  assert.ok(L.searchFoods(FOODS, "cig kofte").some((f) => f.name.startsWith("Çiğ köfte")));
  assert.ok(L.searchFoods(FOODS, "IZGARA").length > 3);
});
test("besin listesi kendi içinde tutarlı", () => {
  assert.equal(new Set(FOODS.map((f) => f.name)).size, FOODS.length);
  for (const f of FOODS) {
    if (["Bira", "Şarap", "Rakı"].includes(f.name)) continue; // kalorinin çoğu alkolden gelir
    assert.ok(f.fiber <= f.carbs, f.name);
    const est = f.protein * 4 + f.carbs * 4 + f.fat * 9;
    assert.ok(Math.abs(est - f.kcal) <= Math.max(12, f.kcal * 0.18), `${f.name}: ${est} / ${f.kcal}`);
  }
});

test("besin listesi tekrarsız, değerler makul ve yaygın ekmekler var", async () => {
  const { FOODS } = await import("../public/foods.js");
  const names = FOODS.map((f) => f.name);
  assert.equal(new Set(names).size, names.length);
  for (const f of FOODS) assert.ok(f.portion > 0 && f.kcal >= 0 && f.kcal <= 900 && f.protein + f.carbs + f.fat <= 100.5 && f.fiber >= 0, f.name);
  for (const n of ["Karabuğday ekmeği", "Çavdar ekmeği", "Kepekli ekmek", "Glutensiz ekmek", "Yufka"]) assert.ok(names.includes(n), n);
});
