import test from "node:test";
import assert from "node:assert/strict";
import { MEALS, TAGS, dayMenu, mealSlots, readLimits, slotAt } from "../public/meals.js";
import { computeTargets } from "../public/logic.js";
import { FOODS } from "../public/foods.js";

const base = { sex: "kadin", age: 30, height: 165, weight: 70, startWeight: 70, activity: "hafif", targetWeight: 62, allergies: "", diet: "" };
const run = (over = {}, rest = {}) => {
  const profile = { ...base, ...over };
  return dayMenu({ profile, targets: computeTargets(profile), todayMeals: [], now: 12 * 60, ...rest });
};
const open = (r) => r.rows.filter((x) => x.status === "open");
const allPicks = (over, hour) => Array.from({ length: 6 }, (_, page) => open(run(over, { now: hour * 60, page })).map((x) => x.pick)).flat().filter(Boolean);
const tagsOf = (meal) => meal.items.flatMap((i) => TAGS[i.name]);

test("öğünlerdeki her besin listede var ve etiketli", () => {
  const names = new Set(FOODS.map((f) => f.name));
  for (const m of MEALS) for (const [food] of m.parts) assert.ok(names.has(food) && TAGS[food], `${m.name}: ${food}`);
});

test("her hedefte, saatte ve öğün düzeninde öneriler bütçeye yakın çıkar", () => {
  for (const main of [2, 3, 4]) for (const snack of [0, 1, 2, 3]) for (const targetWeight of [62, 70, 78]) for (const hour of [8, 12, 17, 19, 23, 2]) {
    const r = run({ targetWeight }, { now: hour * 60, layout: { main, snack } });
    assert.ok(open(r).length > 0, `${main}+${snack} saat ${hour}: açık öğün yok`);
    for (const x of open(r)) {
      assert.ok(x.pick, `${main}+${snack} ${x.slot.label}: öneri yok`);
      const off = Math.abs(x.pick.total.kcal - x.budget) / x.budget;
      assert.ok(off < 0.45, `${main}+${snack} ${targetWeight} kg, saat ${hour}, ${x.pick.name}: ${x.pick.total.kcal} / ${x.budget}`);
    }
  }
});

test("seçilen sayı kadar öğün ve öneri çıkar, aynı yemek iki kez önerilmez", () => {
  for (const main of [2, 3, 4]) for (const snack of [0, 1, 2, 3]) {
    const slots = mealSlots({ main, snack });
    assert.equal(slots.filter((s) => s.type !== "ara").length, main);
    assert.equal(slots.filter((s) => s.type === "ara").length, snack);
    assert.ok(Math.abs(slots.reduce((t, s) => t + s.share, 0) - 1) < 1e-9);
    assert.deepEqual(slots.map((s) => s.time), slots.map((s) => s.time).sort(), "saat sırası");
    const r = run({}, { now: 6 * 60, layout: { main, snack } }), names = open(r).map((x) => x.pick.name);
    assert.equal(names.length, main + snack);
    assert.equal(new Set(names).size, names.length);
  }
});

test("toplam öneri günlük hedefe yakın", () => {
  for (const layout of [{ main: 2, snack: 0 }, { main: 3, snack: 1 }, { main: 4, snack: 3 }]) {
    const profile = base, goal = computeTargets(profile).kcal, r = run({}, { now: 6 * 60, layout });
    const sum = open(r).reduce((t, x) => t + x.pick.total.kcal, 0);
    assert.ok(Math.abs(sum - goal) / goal < 0.25, `${JSON.stringify(layout)}: ${sum} / ${goal}`);
  }
});

test("kilo alma hedefi vermeden daha yüksek kalorili öğün getirir", () => {
  assert.ok(open(run({ targetWeight: 78 }))[0].budget > open(run({ targetWeight: 62 }))[0].budget);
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
  assert.deepEqual(readLimits({ allergies: "çilek, pitaya", diet: "akdeniz" }).unknown, ["pitaya", "akdeniz"]);
  assert.deepEqual(readLimits({ allergies: "yok", diet: "" }).unknown, []);
});

test("yenmiş öğün işaretlenir, sıradaki önerilir", () => {
  const slots = mealSlots({ main: 3, snack: 1 });
  assert.equal(slotAt(12 * 60, slots), 1);
  assert.equal(slotAt(1 * 60, slots), 4);
  const meal = { name: "x", time: "11:40", items: [{ name: "x", grams: 100, kcal: 500, protein: 20, carbs: 50, fat: 20 }] };
  const r = run({}, { todayMeals: [meal] });
  assert.deepEqual(r.rows.map((x) => x.status), ["missed", "eaten", "open", "open"]);
  assert.equal(run({}, { now: 23 * 60 }).rows.at(-1).slot.id, "gece");
});

test("hedef aşılınca da öğün atlatılmaz", () => {
  const meal = { name: "x", time: "13:00", items: [{ name: "x", grams: 100, kcal: 2200, protein: 20, carbs: 50, fat: 20 }] };
  for (const x of open(run({}, { todayMeals: [meal], now: 14 * 60 }))) assert.ok(x.budget >= 100 && x.pick);
});

test("haftalık plandaki yemek önce önerilir", () => {
  const first = open(run({}, { now: 6 * 60 }))[0], other = MEALS.find((m) => m.type === "kahvalti" && m.name !== first.pick.name);
  const r = run({}, { now: 6 * 60, planned: { m1: other.name } });
  assert.equal(open(r)[0].pick.name, other.name);
  assert.ok(open(r)[0].planned);
});
