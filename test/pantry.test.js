import test from "node:test";
import assert from "node:assert/strict";
import * as K from "../public/pantry.js";
import { TAGS } from "../public/meals.js";
import { computeTargets } from "../public/logic.js";

const profile = { sex: "kadin", age: 30, height: 165, weight: 70, startWeight: 70, activity: "hafif", targetWeight: 62, allergies: "", diet: "" };
const find = (pantry, over = {}) => K.fromPantry({ pantry, profile: { ...profile, ...over }, targets: computeTargets(profile) });

test("malzeme adları eklerle eşleşir ama karışmaz", () => {
  assert.ok(K.matches("tavuk", "Tavuk göğsü"));
  assert.ok(K.matches("Domatesler", "Domates"));
  assert.ok(K.matches("peynir", "Lor peyniri"));
  assert.ok(K.matches("mercimek", "Kırmızı mercimek"));
  assert.ok(K.matches("ıspanak", "Ispanak"));
  assert.ok(!K.matches("bal", "Ton balığı konservesi"));
  assert.ok(!K.matches("balık", "Bal"));
  assert.ok(!K.matches("et", "Zeytin"));
  assert.ok(K.matches("ekmek", "Tam buğday ekmeği"));
  assert.ok(K.matches("balık", "Ton balığı konservesi"));
});

test("eldekilerle yapılabilecekler önce, eksikler doğru", () => {
  const list = find(["yumurta", "domates", "biber", "ekmek"]);
  assert.ok(list.length > 0);
  assert.equal(list[0].missing.length, 0, list[0].name);
  assert.ok(list.some((m) => m.name === "Menemen ve tam buğday ekmeği" && m.missing.length === 0));
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].missing.length <= list[i].missing.length);
  const salad = find(["tavuk", "marul"]).find((m) => m.name === "Avokadolu tavuk salatası");
  assert.deepEqual(salad.missing, ["Avokado"]);
});

test("alerji ve tercih eldekilerde de süzülür", () => {
  for (const m of find(["yumurta", "süt", "tavuk", "yoğurt"], { diet: "vegan" }))
    assert.ok(m.items.every((i) => !TAGS[i.name].some((t) => ["et", "balik", "sut", "yumurta", "bal"].includes(t))), m.name);
  assert.deepEqual(find([]), []);
});

test("malzeme ve liste eklemede tekrar olmaz", () => {
  assert.deepEqual(K.addPantry(["Yumurta"], "yumurta, Domates ve  süt,,"), ["Yumurta", "Domates", "süt"]);
  assert.deepEqual(K.addToList(["Süt"], ["süt", "Avokado"]), ["Süt", "Avokado"]);
  assert.ok(K.INGREDIENTS.includes("Kırmızı mercimek") && !K.INGREDIENTS.includes("Zeytinyağı"));
});
