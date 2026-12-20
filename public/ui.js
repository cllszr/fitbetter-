// Ekranların ortak yardımcıları: güvenli şablon, simgeler, biçimler.
import * as L from "./logic.js";

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export class Html extends String {}
/** Şablona konan her değer otomatik kaçırılır; yalnızca h`` çıktısı ham geçer. */
export function h(parts, ...vals) {
  const one = (v) =>
    v instanceof Html ? String(v)
      : Array.isArray(v) ? v.map(one).join("")
      : v == null || v === false ? ""
      : String(v).replace(/[&<>"']/g, (c) => ESC[c]);
  return new Html(parts.reduce((out, p, i) => out + one(vals[i - 1]) + p));
}

const ICONS = {
  today: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  plan: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  cam: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  send: '<path d="M4 12h15M13 6l6 6-6 6"/>',
};
export const icon = (n) => new Html(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`);

const nf = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
export const n0 = (v) => nf.format(Math.round(v) || 0);
export const n1 = (v) => nf1.format(v || 0);
export const fmt = (v) => String(Math.round((v || 0) * 10) / 10).replace(".", ",");
export const day = (key, opt) => L.parseKey(key).toLocaleDateString("tr-TR", opt);
export const clock = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const option = (v, label, cur) => h`<option value="${v}" ${v === cur && "selected"}>${label}</option>`;
export const bar = (part, color) => h`<div class="bar"><i style="width:${Math.min(100, Math.max(0, part * 100) || 0)}%;background:var(--${color})"></i></div>`;
export const seg = (name, items, cur) =>
  h`<div class="seg">${items.map(([id, label]) => h`<button type="button" data-${new Html(name)}="${id}" aria-pressed="${String(String(id) === String(cur))}">${label}</button>`)}</div>`;
