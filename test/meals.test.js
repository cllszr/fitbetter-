import test from "node:test";
import assert from "node:assert/strict";
import { MEALS, TAGS, nextSlot, pickMeals, readLimits, slotBudget } from "../public/meals.js";
import { computeTargets } from "../public/logic.js";
import { FOODS } from "../public/foods.js";

const base = { sex: "kadin", age: 30, height: 165, weight: 70, startWeight: 70, activity: "hafif", targetWeight: 62, allergies: "", diet: "" };
const run = (over = {}, rest = {}) => {
  const profile = { ...base, ...over };
  return pickMeals({ profile, targets: computeTargets(profile), todayMeals: [], hour: 12, ...rest });
};
const allPicks = (over, hour) => {
  const { pages } = run(over, { hour });
  return Array.from({ length: pages }, (_, page) => run(over, { hour, page }).meals).flat();
};
const tagsOf = (meal) => meal.items.flatMap((i) => TAGS[i.name]);

test("öğünlerdeki her besin listede var ve etiketli", () => {
  const names = new Set(FOODS.map((f) => f.name));
  for (const m of MEALS) for (const [food] of m.parts) assert.ok(names.has(food) && TAGS[food], `${m.name}: ${food}`);
});

test("her hedefte ve saatte üç öneri bütçeye yakın çıkar", () => {
  for (const targetWeight of [62, 70, 78]) for (const hour of [8, 12, 17, 19, 23, 2]) {
    const r = run({ targetWeight }, { hour });
    assert.equal(r.meals.length, 3);
    for (const m of r.meals) {
      const off = Math.abs(m.total.kcal - r.budget) / r.budget;
      assert.ok(off < 0.45, `${targetWeight} kg, saat ${hour}, ${m.name}: ${m.total.kcal} / ${r.budget}`);
    }
  }
});

test("kilo alma hedefi vermeden daha yüksek kalorili öğün getirir", () => {
  assert.ok(run({ targetWeight: 78 }).budget > run({ targetWeight: 62 }).budget);
});

test("alerjenler ve beslenme tercihi süzülür", () => {
  const cases = [
    [{ allergies: "Süt" }, ["sut"]], [{ allergies: "laktoz intoleransı, fındık" }, ["sut", "kuruyemis"]], [{ allergies: "YUMURTA alerjisi" }, ["yumurta"]],
    [{ allergies: "gluten ve balık" }, ["gluten", "balik"]], [{ diet: "Vejetaryen" }, ["et", "balik"]],
    [{ diet: "vegan" }, ["et", "balik", "sut", "yumurta", "bal"]], [{ diet: "glutensiz" }, ["gluten"]],
  ];
  for (const [over, banned] of cases) for (const hour of [8, 12, 17]) {
    const meals = allPicks(over, hour);
    assert.ok(meals.length > 0, `${JSON.stringify(over)} saat ${hour}: öneri yok`);
    for (const m of meals) assert.ok(!tagsOf(m).some((t) => banned.includes(t)), `${JSON.stringify(over)}: ${m.name}`);
  }
});

test("besin adıyla yazılan alerji o besini çıkarır, tanınmayan ifade bildirilir", () => {
  assert.ok(allPicks({ allergies: "çilek" }, 17).every((m) => m.items.every((i) => i.name !== "Çilek")));
  assert.deepEqual(readLimits({ allergies: "çilek, mango", diet: "akdeniz" }).unknown, ["mango", "akdeniz"]);
  assert.deepEqual(readLimits({ allergies: "yok", diet: "" }).unknown, []);
});

test("o öğün yenmişse sıradaki öğün önerilir", () => {
  assert.equal(nextSlot(12, []), 1);
  assert.equal(nextSlot(12, [{ time: "11:40" }]), 2);
  assert.equal(nextSlot(12, [{ time: "08:00" }]), 1);
  assert.equal(nextSlot(1, []), 4);
});

test("hedef aşılınca da öğün atlatılmaz", () => {
  assert.equal(slotBudget(3, -500, 1600, "ver"), 300);
});
