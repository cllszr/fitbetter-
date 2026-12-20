// Kalori sütunları ve zaman çizgisi. Üzerine gelince ipucu app.js'teki showTip ile çıkar.
import * as L from "./logic.js";
import { day, fmt, h, n0, n1 } from "./ui.js";

// Dar ekranda çizim alanı da daralır ki yazılar küçülmesin.
const width = () => (innerWidth < 600 ? 330 : 560);
const H = 220, PAD = { l: 50, r: 12, t: 24, b: 28 };

function frame(W, max, min, ticks, body) {
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - min) / (max - min));
  return h`<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="group">
    ${ticks.map((t) => h`<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${PAD.l - 8}" y="${y(t) + 5}" text-anchor="end">${n1(t)}</text>`)}
    ${body(y)}</svg><div class="tip" hidden></div></div>`;
}
const hit = (x, w, tipY, label) =>
  h`<rect class="hit" x="${x}" y="${PAD.t}" width="${w}" height="${H - PAD.t - PAD.b}" tabindex="0" role="img" aria-label="${label}" data-tip="${label}" data-x="${x + w / 2}" data-y="${tipY}"/>`;
const tableView = (heads, rows) => h`<details><summary class="small">Tablo olarak göster</summary><table>
  <thead><tr>${heads.map((c) => h`<th scope="col">${c}</th>`)}</tr></thead>
  <tbody>${rows.map((r) => h`<tr>${r.map((c) => h`<td>${c}</td>`)}</tr>`)}</tbody></table></details>`;
const short = (k) => day(k, { day: "numeric", month: "short" });

export function calorieChart(state, count) {
  const W = width(), days = Array.from({ length: count }, (_, i) => L.shiftDay(L.dateKey(), i - count + 1));
  const vals = days.map((d) => L.dayTotals(state.meals, d).kcal), goal = state.targets.kcal;
  const top = Math.max(goal, ...vals) * 1.05;
  const step = [500, 1000, 2000, 5000].find((s) => top / s <= 5) ?? 10000;
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const slot = (W - PAD.l - PAD.r) / count, bw = Math.min(24, slot - 2);
  const label = (i) => `${short(days[i])}: ${vals[i] ? n0(vals[i]) + " kcal" : "kayıt yok"}`;
  const column = (v, i, y) => {
    const x = PAD.l + slot * i + (slot - bw) / 2, r = Math.min(4, bw / 2, y(0) - y(v));
    const name = count <= 7 ? day(days[i], { weekday: "short" }) : i % 7 === 2 ? short(days[i]) : "";
    return h`${v > 0 && h`<path class="mark" d="M${x} ${y(0)}V${y(v) + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z"/>`}
      ${name && h`<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${name}</text>`}`;
  };
  return h`${frame(W, max, 0, ticks, (y) => h`${vals.map((v, i) => column(v, i, y))}
      <line class="ref" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(goal)}" y2="${y(goal)}"/>
      ${vals.map((v, i) => hit(PAD.l + slot * i, slot, y(v), label(i)))}`)}
    <p class="small muted">Kesikli çizgi: günlük hedef, ${n0(goal)} kcal</p>
    ${tableView(["Gün", "kcal"], days.map((d, i) => [day(d, { day: "numeric", month: "long" }), vals[i] ? n0(vals[i]) : "kayıt yok"]))}`;
}

/** points: [{ date, v }] tarih sıralı. target verilirse kesikli çizgi olur. */
export function lineChart({ points, unit, target }) {
  const ps = points.slice(-60);
  if (ps.length < 2) return h`<p class="muted">Grafik için en az iki farklı günde kayıt gerekir.</p>`;
  const W = width(), vs = ps.map((p) => p.v), lo = Math.min(...vs, target ?? Infinity), hi = Math.max(...vs, target ?? -Infinity);
  const step = [1, 2, 5, 10, 20, 50].find((s) => (hi - lo) / s <= 3) ?? 100;
  const min = Math.floor((lo - 0.3) / step) * step, max = Math.ceil((hi + 0.3) / step) * step;
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const t0 = +L.parseKey(ps[0].date), t1 = +L.parseKey(ps.at(-1).date), x0 = PAD.l + 24, x1 = W - PAD.r - 30;
  const xs = ps.map((p) => x0 + ((+L.parseKey(p.date) - t0) / (t1 - t0)) * (x1 - x0));
  const hitAt = (x, i, y) => {
    const a = i ? (xs[i - 1] + x) / 2 : x - 12, b = i < xs.length - 1 ? (x + xs[i + 1]) / 2 : x + 12;
    return hit(a, b - a, y(vs[i]), `${short(ps[i].date)}: ${n1(vs[i])} ${unit}`);
  };
  return h`${frame(W, max, min, ticks, (y) => h`
      ${target && h`<line class="ref" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(target)}" y2="${y(target)}"/>`}
      <path class="line" d="${xs.map((x, i) => `${i ? "L" : "M"}${x} ${y(vs[i])}`).join("")}"/>
      ${xs.map((x, i) => (ps.length <= 14 || i === xs.length - 1) && h`<circle class="pt" r="5" cx="${x}" cy="${y(vs[i])}"/>`)}
      <text x="${xs.at(-1)}" y="${y(vs.at(-1)) - 11}" text-anchor="middle">${n1(vs.at(-1))}</text>
      <text x="${x0}" y="${H - 6}" text-anchor="middle">${short(ps[0].date)}</text>
      <text x="${x1}" y="${H - 6}" text-anchor="middle">${short(ps.at(-1).date)}</text>
      ${xs.map((x, i) => hitAt(x, i, y))}`)}
    ${target && h`<p class="small muted">Kesikli çizgi: hedef, ${fmt(target)} ${unit}</p>`}
    ${tableView(["Gün", unit], ps.toReversed().map((p) => [day(p.date, { day: "numeric", month: "long", year: "numeric" }), n1(p.v)]))}`;
}
