// Kilo ve beden ölçülerinin geçmişi. Her giriş ayrı kayıttır; aynı gün birden çok kayıt olabilir.
// weights: [{ date, time?, kg }], measures: [{ date, time?, bel?, kalca?, ... }]

export const METRICS = [
  { id: "kilo", label: "Kilo", unit: "kg", min: 30, max: 300 },
  ...[["bel", "Bel"], ["kalca", "Kalça"], ["gogus", "Göğüs"], ["omuz", "Omuz"], ["kol", "Üst kol"], ["uyluk", "Uyluk"]]
    .map(([id, label]) => ({ id, label, unit: "cm", min: 10, max: 250 })),
];
export const metric = (id) => METRICS.find((m) => m.id === id) ?? METRICS[0];
const isWeight = (id) => id === "kilo";
const when = (x) => `${x.date} ${x.time ?? ""}`;
const sorted = (list) => list.toSorted((a, b) => when(a).localeCompare(when(b)));

/** Bir ölçünün eskiden yeniye kayıtları. i: kaynak dizideki sıra (düzeltme ve silme için). */
export function history(state, id) {
  const list = isWeight(id) ? state.weights.map((w, i) => ({ i, date: w.date, time: w.time, v: w.kg }))
    : state.measures.map((m, i) => ({ i, date: m.date, time: m.time, v: m[id] })).filter((x) => x.v);
  return sorted(list);
}
/** Grafik için gün başına son kayıt. */
export const daily = (points) => [...new Map(points.map((p) => [p.date, { date: p.date, v: p.v }])).values()];

/** Girilen değerleri yeni kayıt olarak ekler. O gün son girilenle aynı olan değer yinelenmez. */
export function addBody(state, values, date, time) {
  const at = time ? { date, time } : { date };
  const fresh = Object.entries(values).filter(([id, v]) => {
    const last = history(state, id).at(-1);
    return !(last && last.date === date && last.v === v);
  });
  const { kilo, ...rest } = Object.fromEntries(fresh);
  return {
    weights: kilo ? sorted([...state.weights, { ...at, kg: kilo }]) : state.weights,
    measures: Object.keys(rest).length ? sorted([...state.measures, { ...at, ...rest }]) : state.measures,
  };
}

/** Tek kaydı siler; aynı girişteki diğer ölçüler kalır. */
export function removeBody(state, id, i) {
  if (isWeight(id)) return { weights: state.weights.filter((_, k) => k !== i), measures: state.measures };
  const measures = state.measures.flatMap((m, k) => {
    if (k !== i) return [m];
    const { [id]: _, ...rest } = m;
    return METRICS.some((x) => rest[x.id]) ? [rest] : [];
  });
  return { weights: state.weights, measures };
}

/** Tek kaydın değerini veya gününü düzeltir. Günü değişen ölçü ayrı bir kayıt olur. */
export function editBody(state, id, i, v, date) {
  const old = (isWeight(id) ? state.weights : state.measures)[i];
  const swap = (list, next) => list.map((x, k) => (k === i ? next : x));
  if (old.date === date) {
    return isWeight(id) ? { weights: swap(state.weights, { ...old, kg: v }), measures: state.measures }
      : { weights: state.weights, measures: swap(state.measures, { ...old, [id]: v }) };
  }
  const moved = { date, ...(isWeight(id) ? { kg: v } : { [id]: v }) }, rest = removeBody(state, id, i);
  return isWeight(id) ? { ...rest, weights: sorted([...rest.weights, moved]) } : { ...rest, measures: sorted([...rest.measures, moved]) };
}

/** Yedekten gelen ölçülerde yalnızca geçerli alanları bırakır. */
export function cleanMeasures(list) {
  if (!Array.isArray(list)) return [];
  return sorted(list.filter((m) => /^\d{4}-\d\d-\d\d$/.test(m?.date)).map((m) => ({
    date: m.date, ...(/^\d\d:\d\d$/.test(m.time) && { time: m.time }),
    ...Object.fromEntries(METRICS.filter((x) => x.id !== "kilo" && Number.isFinite(m[x.id]) && m[x.id] > 0).map((x) => [x.id, m[x.id]])),
  })).filter((m) => METRICS.some((x) => m[x.id])));
}
