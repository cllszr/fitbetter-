import test from "node:test";
import assert from "node:assert/strict";
import * as B from "../public/body.js";

const start = () => ({ weights: [{ date: "2026-12-01", kg: 80 }], measures: [{ date: "2026-12-01", bel: 92, kalca: 104 }] });
const add = (s, ...a) => ({ ...s, ...B.addBody(s, ...a) });
const vals = (s, id) => B.history(s, id).map((x) => x.v);

test("aynı günkü her değişiklik geçmişte kalır, grafik günün sonuncusunu alır", () => {
  let s = add(start(), { kilo: 79, bel: 91 }, "2026-12-10", "08:00");
  s = add(s, { kilo: 78.5 }, "2026-12-10", "20:00");
  assert.deepEqual(vals(s, "kilo"), [80, 79, 78.5]);
  assert.deepEqual(B.daily(B.history(s, "kilo")).map((p) => p.v), [80, 78.5]);
  assert.deepEqual(vals(s, "bel"), [92, 91]);
  assert.deepEqual(vals(add(s, { kilo: 78.5 }, "2026-12-10", "20:01"), "kilo"), [80, 79, 78.5]);
});

test("geçmiş tarihli kayıt sıraya girer, son değeri değiştirmez", () => {
  const s = add(start(), { kilo: 83 }, "2026-11-01");
  assert.deepEqual(vals(s, "kilo"), [83, 80]);
});

test("düzeltme ve silme yalnızca seçilen ölçüyü etkiler", () => {
  const s = start();
  let t = { ...s, ...B.editBody(s, "bel", 0, 90, "2026-12-01") };
  assert.deepEqual([vals(t, "bel"), vals(t, "kalca")], [[90], [104]]);
  t = { ...s, ...B.editBody(s, "bel", 0, 90, "2026-11-20") };
  assert.equal(B.history(t, "bel")[0].date, "2026-11-20");
  assert.equal(B.history(t, "kalca")[0].date, "2026-12-01");
  t = { ...s, ...B.removeBody(s, "bel", 0) };
  assert.deepEqual([vals(t, "bel"), vals(t, "kalca")], [[], [104]]);
  assert.deepEqual(B.removeBody(t, "kalca", 0).measures, []);
  assert.deepEqual(B.removeBody(s, "kilo", 0).weights, []);
  assert.deepEqual(s, start());
});

test("yedekteki bozuk ölçüler ayıklanır", () => {
  assert.deepEqual(B.cleanMeasures([{ date: "2026-12-02", bel: 90, kol: "x", z: 1 }, { date: "bozuk", bel: 1 }, null, { date: "2026-12-01" }]), [{ date: "2026-12-02", bel: 90 }]);
  assert.deepEqual(B.cleanMeasures(undefined), []);
});
