import * as L from "./logic.js";
import { FOODS } from "./foods.js";
import { pickMeals } from "./meals.js";

/* ---------- Yardımcılar ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
class Html extends String {}
/** Şablona konan her değer otomatik kaçırılır; yalnızca h`` çıktısı ham geçer. */
function h(parts, ...vals) {
  const one = (v) =>
    v instanceof Html ? String(v)
      : Array.isArray(v) ? v.map(one).join("")
      : v == null || v === false ? ""
      : String(v).replace(/[&<>"']/g, (c) => ESC[c]);
  return new Html(parts.reduce((out, p, i) => out + one(vals[i - 1]) + p));
}
const ICONS = {
  today: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  cam: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  send: '<path d="M4 12h15M13 6l6 6-6 6"/>',
};
const icon = (n) => new Html(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`);
const nf = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const n0 = (v) => nf.format(Math.round(v) || 0);
const fmt = (v) => String(Math.round((v || 0) * 10) / 10).replace(".", ",");
const day = (key, opt) => L.parseKey(key).toLocaleDateString("tr-TR", opt);
const clock = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);

/* ---------- Veri (yalnızca bu cihazda) ---------- */
const KEY = "fitbetter";
const empty = () => ({ profile: null, targets: null, meals: [], water: {}, cup: 200, waterGoal: 2000, weights: [], fastHours: 0, chat: [] });
let state = load();

function load() {
  try {
    return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return empty();
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    toast("Cihazda yer kalmadı. Ayarlar'dan yedek al.");
  }
}
// Uygulama iki sekmede açıksa birbirlerinin kaydını ezmesinler.
addEventListener("storage", (e) => {
  if (e.key === KEY || e.key === null) {
    state = load();
    render();
  }
});

let view = "bugun";
let date = L.dateKey();
let aiOn = false;
let hasServer = false; // GitHub Pages gibi sunucusuz yayında false kalır
let ideaPage = 0; // "Başka öner" ile artar
let picks = [];
let pending = null; // Koça sorulmuş, yanıtı süren soru: { q, ctl }

let toastTimer;
function toast(msg, undo) {
  const el = $("#toast");
  el.innerHTML = h`<span>${msg}</span>${undo && h`<button>Geri al</button>`}`;
  if (undo) $("button", el).onclick = () => { undo(); el.classList.remove("on"); };
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), undo ? 6000 : 3500);
}

async function post(url, body, signal) {
  let res;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("Sunucuya ulaşılamadı. Uygulamanın çalıştığından emin ol.");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Bir hata oluştu.");
  return res;
}

/* ---------- Ekranlar ---------- */
const TABS = [["bugun", "Bugün", "today"], ["ilerleme", "İlerleme", "chart"], ["ekle", "Ekle", "plus"], ["koc", "Koç", "chat"], ["ayarlar", "Ayarlar", "gear"]];
const VIEWS = { bugun: todayView, ilerleme: progressView, koc: coachView, ayarlar: settingsView };

function render() {
  const ready = Boolean(state.profile);
  $("#nav").hidden = !ready;
  $("#nav").innerHTML = h`${TABS.map(([id, label, ic]) =>
    h`<button data-nav="${id}" class="${id === "ekle" && "add"}" ${id === view && new Html('aria-current="page"')}>${icon(ic)}${label}</button>`)}`;
  $("#view").innerHTML = ready ? VIEWS[view]() : onboardingView();
  tick();
}

const option = (v, label, cur) => h`<option value="${v}" ${v === cur && "selected"}>${label}</option>`;

function profileFields(p) {
  return h`
    <div class="two">
      <label>Cinsiyet<select name="sex">${option("kadin", "Kadın", p.sex)}${option("erkek", "Erkek", p.sex)}</select></label>
      <label>Yaş<input name="age" inputmode="numeric" required value="${p.age}"></label>
      <label>Boy (cm)<input name="height" inputmode="decimal" required value="${p.height && fmt(p.height)}"></label>
      <label>Kilo (kg)<input name="weight" inputmode="decimal" required value="${p.weight && fmt(p.weight)}"></label>
    </div>
    <label>Hareket düzeyi<select name="activity">
      ${option("az", "Az: çoğunlukla oturuyorum", p.activity)}
      ${option("hafif", "Hafif: haftada 1-3 gün spor", p.activity)}
      ${option("orta", "Orta: haftada 3-5 gün spor", p.activity)}
      ${option("yuksek", "Yüksek: neredeyse her gün spor", p.activity)}</select></label>
    <label>Hedef kilo (kg)<input name="targetWeight" inputmode="decimal" required value="${p.targetWeight && fmt(p.targetWeight)}"></label>
    <p class="small muted">Kilonu korumak istiyorsan şu anki kilonu yaz. Günlük kalorin ve öğün önerilerin buna göre ayarlanır.</p>
    <label>Alerjiler<input name="allergies" maxlength="300" placeholder="Örn. fındık, süt" value="${p.allergies}"></label>
    <label>Beslenme tercihi<input name="diet" maxlength="300" placeholder="Örn. vejetaryen" value="${p.diet}"></label>
    <div class="check"><input type="checkbox" name="pregnant" id="preg" ${p.pregnant && "checked"}><label for="preg">Hamileyim veya emziriyorum</label></div>
    <p class="error" role="alert" hidden></p>`;
}

function showError(form, msg) {
  const el = $(".error", form);
  el.textContent = msg;
  el.hidden = false;
}

function readProfile(form) {
  const f = new FormData(form);
  const p = {
    sex: f.get("sex"), age: L.num(f.get("age")), height: L.num(f.get("height")), weight: L.num(f.get("weight")),
    activity: f.get("activity"), targetWeight: L.num(f.get("targetWeight")),
    allergies: f.get("allergies").trim(), diet: f.get("diet").trim(), pregnant: f.has("pregnant"),
  };
  const bad =
    !(p.age >= 18 && p.age <= 100) ? "Uygulama 18 yaş ve üzeri içindir. Yaşı 18-100 arasında gir."
      : !(p.height >= 120 && p.height <= 230) ? "Boyu 120-230 cm arasında gir."
      : !(p.weight >= 30 && p.weight <= 300) ? "Kiloyu 30-300 kg arasında gir."
      : !(p.targetWeight <= 300) ? "Hedef kiloyu gir."
      : p.targetWeight < L.minTargetWeight(p.height) ? `Boyuna göre sağlıklı aralığın alt sınırı ${fmt(L.minTargetWeight(p.height))} kg. Hedefini bunun altında belirleme.`
      : null;
  if (bad) return void showError(form, bad);
  return p;
}

function onboardingView() {
  return h`<div class="page">
    <div class="stack"><img src="icon.svg" alt="" width="64" height="64">
      <h1>FitBetter'a hoş geldin</h1>
      <p class="muted">Günlük hedefini hesaplamak için birkaç bilgi yeterli. Bilgilerin bu cihazda saklanır.</p></div>
    <form class="card stack" data-form="onboard">${profileFields({ activity: "hafif" })}
      <button class="btn primary wide">Hedefimi hesapla</button>
      <p class="small muted">Hesaplanan değerler tahmindir, tıbbi tavsiye değildir.</p></form></div>`;
}

function todayView() {
  const t = state.targets, sum = L.dayTotals(state.meals, date), left = t.kcal - sum.kcal;
  const C = 2 * Math.PI * 92, part = Math.min(1, sum.kcal / t.kcal);
  const isToday = date === L.dateKey();
  const meals = state.meals.filter((m) => m.date === date);
  const water = state.water[date] ?? 0;
  const mealRow = (m) => h`<li><button class="meal" data-edit="${m.id}">
    ${m.thumb ? h`<img class="thumb" src="${m.thumb}" alt="">` : h`<span class="thumb num">${m.time}</span>`}
    <span class="grow"><b class="clip">${m.name}</b><span class="small muted clip">${m.thumb && `${m.time}, `}${m.items.map((i) => i.name).join(", ")}</span></span>
    <span class="num nowrap">${n0(L.sumItems(m.items).kcal)} kcal</span></button></li>`;
  return h`<div class="today">
    <header class="row between">
      <button class="icon" data-act="prev" aria-label="Önceki gün">${icon("left")}</button>
      <h1>${isToday ? "Bugün" : day(date, { day: "numeric", month: "long", weekday: "long" })}</h1>
      <button class="icon" data-act="next" aria-label="Sonraki gün" ${isToday && "disabled"}>${icon("right")}</button>
    </header>
    <div class="stack">
      <section class="card hero" aria-label="Kalori özeti">
        <div class="ring"><svg viewBox="0 0 208 208" aria-hidden="true"><circle class="track" cx="104" cy="104" r="92"/>
          ${part > 0 && h`<circle class="fill" cx="104" cy="104" r="92" stroke-dasharray="${C * part} ${C}"/>`}</svg>
          <div><strong class="num">${n0(Math.abs(left))}</strong><span class="muted">${left >= 0 ? "kcal kaldı" : "kcal fazla"}</span></div></div>
        <dl><div><dt>Yenen</dt><dd class="num">${n0(sum.kcal)}</dd></div><div><dt>Hedef</dt><dd class="num">${n0(t.kcal)}</dd></div></dl>
      </section>
      <section class="card macros" aria-label="Makrolar">${L.MACROS.map(({ key, label }) => h`<div>
        <div class="row between small"><span><i class="dot" style="background:var(--${key})"></i>${label}</span><span class="num">${n0(sum[key])} / ${n0(t[key])} g</span></div>
        <div class="bar"><i style="width:${Math.min(100, (sum[key] / t[key]) * 100)}%;background:var(--${key})"></i></div></div>`)}</section>
    </div>
    <div class="stack">
      <section class="card stack"><div class="row between"><h2>Öğünler</h2><button class="btn" data-nav="ekle">Öğün ekle</button></div>
        ${meals.length ? h`<ul class="meals">${meals.map(mealRow)}</ul>`
          : h`<p class="muted">Henüz kayıt yok. ${aiOn ? "Tabağının fotoğrafını çek ya da ne yediğini yaz." : "Listeden arayarak öğün ekleyebilirsin."}</p>`}</section>
      ${isToday && ideasCard()}
      <section class="card stack"><div class="row between"><div><h2>Su</h2><p class="num muted">${n0(water)} / ${n0(state.waterGoal)} ml</p></div>
        <div class="row"><button class="icon" data-act="water-" aria-label="${state.cup} ml azalt" ${!water && "disabled"}>${icon("minus")}</button>
        <button class="btn num" data-act="water+">+${state.cup} ml</button></div></div>
        <div class="bar"><i style="width:${Math.min(100, (water / state.waterGoal) * 100)}%;background:var(--water)"></i></div></section>
      ${isToday && state.fastHours > 0 && h`<section class="card stack"><div class="row between"><h2>Son öğünden beri</h2><strong class="num" id="fast-time"></strong></div>
        <div class="bar"><i id="fast-bar" style="background:var(--brand-text);width:0"></i></div><p class="small muted" id="fast-note"></p></section>`}
    </div></div>`;
}

const PLAN_TEXT = { ver: "kilo verme", koru: "kilo koruma", al: "kilo alma" };
/** Hedef kiloya göre kendiliğinden gelen öğün önerileri (yapay zekâ kullanmaz). */
function ideasCard() {
  const p = state.profile, todayMeals = state.meals.filter((m) => m.date === L.dateKey());
  const r = pickMeals({ profile: p, targets: state.targets, todayMeals, hour: new Date().getHours(), page: ideaPage });
  picks = r.meals;
  const check = r.limits.unknown.length ? `Şunu hazır öğünlerde süzemiyoruz: ${r.limits.unknown.join(", ")}. İçindekileri kontrol et.`
    : p.allergies ? "Alerjin için içindekileri kendin de kontrol et." : "";
  return h`<section class="card stack"><div class="row between"><div class="grow"><h2>${r.slot.label} önerileri</h2>
      <p class="small muted">${p.targetWeight ? `${fmt(p.targetWeight)} kg hedefin` : `${PLAN_TEXT[r.goal]} hedefin`.replace(/^k/, "K")} için yaklaşık ${n0(r.budget)} kcal</p></div>
      ${r.pages > 1 && h`<button class="btn" data-act="more-picks">Başka öner</button>`}</div>
    ${picks.length ? h`<ul class="meals">${picks.map((m, i) => h`<li><button class="meal" data-pick="${i}"><span class="grow"><b>${m.name}</b>
      <span class="small muted" style="display:block">${m.items.map((it) => `${it.name.split(",")[0]} ${n0(it.grams)} g`).join(", ")}</span></span>
      <span class="num nowrap" style="text-align:right">${n0(m.total.kcal)} kcal<br><span class="small muted">${n0(m.total.protein)} g protein</span></span></button></li>`)}</ul>`
      : h`<p class="muted">Alerji ve tercihlerine uyan hazır öğün bulamadık.</p>`}
    ${check && h`<p class="small muted">${check}</p>`}
    ${!p.targetWeight && h`<button class="btn citrus" data-nav="ayarlar">Hedef kilonu ekle</button>`}
    ${aiOn && h`<button class="btn" data-act="suggest">Evdeki malzemelerle tarif öner</button>`}</section>`;
}

/** Oruç sayacını günceller. */
function tick() {
  const el = $("#fast-time");
  if (!el) return;
  const start = L.lastMealTime(state.meals);
  if (!start) {
    el.textContent = "–";
    $("#fast-note").textContent = "İlk öğününü kaydedince sayaç başlar.";
    return;
  }
  const min = Math.floor((Date.now() - start) / 60000), goal = state.fastHours * 60;
  const end = new Date(start + goal * 60000);
  el.textContent = `${Math.floor(min / 60)} sa ${min % 60} dk`;
  $("#fast-bar").style.width = Math.min(100, (min / goal) * 100) + "%";
  $("#fast-note").textContent = min >= goal
    ? `${state.fastHours} saatlik hedef tamamlandı. Acıktıysan yemek zamanı.`
    : `${state.fastHours} saatlik hedefin bitişi: ${L.dateKey(end) === L.dateKey() ? "bugün" : "yarın"} ${clock(end)}`;
}
setInterval(tick, 30_000);

/* ---------- Grafikler ---------- */
// Dar ekranda çizim alanı da daralır ki yazılar küçülmesin.
let W = 560;
const H = 220, PAD = { l: 50, r: 12, t: 24, b: 28 };

function frame(max, min, ticks, body) {
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - min) / (max - min));
  return h`<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="group">
    ${ticks.map((t) => h`<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${PAD.l - 8}" y="${y(t) + 5}" text-anchor="end">${nf1.format(t)}</text>`)}
    ${body(y)}</svg><div class="tip" hidden></div></div>`;
}
const hit = (x, w, tipY, label) =>
  h`<rect class="hit" x="${x}" y="${PAD.t}" width="${w}" height="${H - PAD.t - PAD.b}" tabindex="0" role="img" aria-label="${label}" data-tip="${label}" data-x="${x + w / 2}" data-y="${tipY}"/>`;
const tableView = (heads, rows) => h`<details><summary class="small">Tablo olarak göster</summary><table>
  <thead><tr>${heads.map((c) => h`<th scope="col">${c}</th>`)}</tr></thead>
  <tbody>${rows.map((r) => h`<tr>${r.map((c) => h`<td>${c}</td>`)}</tr>`)}</tbody></table></details>`;

function calorieChart() {
  const days = Array.from({ length: 7 }, (_, i) => L.shiftDay(L.dateKey(), i - 6));
  const vals = days.map((d) => L.dayTotals(state.meals, d).kcal), goal = state.targets.kcal;
  const top = Math.max(goal, ...vals) * 1.05;
  const step = [500, 1000, 2000, 5000].find((s) => top / s <= 5) ?? 10000;
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const slot = (W - PAD.l - PAD.r) / 7, bw = 24;
  const label = (i) => `${day(days[i], { day: "numeric", month: "short" })}: ${vals[i] ? n0(vals[i]) + " kcal" : "kayıt yok"}`;
  const column = (v, i, y) => {
    const x = PAD.l + slot * i + (slot - bw) / 2, r = Math.min(4, y(0) - y(v));
    return h`${v > 0 && h`<path class="mark" d="M${x} ${y(0)}V${y(v) + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z"/>`}
      <text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${day(days[i], { weekday: "short" })}</text>`;
  };
  return h`${frame(max, 0, ticks, (y) => h`${vals.map((v, i) => column(v, i, y))}
      <line class="ref" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(goal)}" y2="${y(goal)}"/>
      ${vals.map((v, i) => hit(PAD.l + slot * i, slot, y(v), label(i)))}`)}
    <p class="small muted">Kesikli çizgi: günlük hedef, ${n0(goal)} kcal</p>
    ${tableView(["Gün", "kcal"], days.map((d, i) => [day(d, { day: "numeric", month: "long" }), vals[i] ? n0(vals[i]) : "kayıt yok"]))}`;
}

function weightChart() {
  const ws = state.weights.slice(-60);
  if (ws.length < 2) return h`<p class="muted">Grafik için en az iki farklı günde kilo kaydet.</p>`;
  const target = state.profile.targetWeight;
  const kg = ws.map((w) => w.kg), lo = Math.min(...kg, target ?? Infinity), hi = Math.max(...kg, target ?? -Infinity);
  const step = [1, 2, 5, 10, 20, 50].find((s) => (hi - lo) / s <= 3) ?? 100;
  const min = Math.floor((lo - 0.3) / step) * step, max = Math.ceil((hi + 0.3) / step) * step;
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const t0 = +L.parseKey(ws[0].date), t1 = +L.parseKey(ws.at(-1).date), x0 = PAD.l + 24, x1 = W - PAD.r - 30;
  const xs = ws.map((w) => x0 + ((+L.parseKey(w.date) - t0) / (t1 - t0)) * (x1 - x0));
  const short = (k) => day(k, { day: "numeric", month: "short" });
  const hitAt = (x, i, y) => {
    const a = i ? (xs[i - 1] + x) / 2 : x - 12, b = i < xs.length - 1 ? (x + xs[i + 1]) / 2 : x + 12;
    return hit(a, b - a, y(kg[i]), `${short(ws[i].date)}: ${nf1.format(kg[i])} kg`);
  };
  return h`${frame(max, min, ticks, (y) => h`
      ${target && h`<line class="ref" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(target)}" y2="${y(target)}"/>`}
      <path class="line" d="${xs.map((x, i) => `${i ? "L" : "M"}${x} ${y(kg[i])}`).join("")}"/>
      ${xs.map((x, i) => (ws.length <= 14 || i === xs.length - 1) && h`<circle class="pt" r="5" cx="${x}" cy="${y(kg[i])}"/>`)}
      <text x="${xs.at(-1)}" y="${y(kg.at(-1)) - 11}" text-anchor="middle">${nf1.format(kg.at(-1))}</text>
      <text x="${x0}" y="${H - 6}" text-anchor="middle">${short(ws[0].date)}</text>
      <text x="${x1}" y="${H - 6}" text-anchor="middle">${short(ws.at(-1).date)}</text>
      ${xs.map((x, i) => hitAt(x, i, y))}`)}
    ${target && h`<p class="small muted">Kesikli çizgi: hedef kilo, ${fmt(target)} kg</p>`}
    ${tableView(["Gün", "kg"], ws.toReversed().map((w) => [day(w.date, { day: "numeric", month: "long", year: "numeric" }), nf1.format(w.kg)]))}`;
}

function planCard() {
  const p = state.profile, plan = L.weightPlan(p, state.targets.kcal);
  if (!plan) return h`<section class="card row between"><p class="grow">Hedef kilonu ekle, kalorin ve önerilerin ona göre ayarlansın.</p><button class="btn citrus" data-nav="ayarlar">Ekle</button></section>`;
  const left = fmt(Math.abs(plan.left));
  const text = plan.goal !== "koru" ? `Hedefine ${left} kg kaldı.${plan.weeks ? ` Günlük ${n0(state.targets.kcal)} kcal ile tahminen ${plan.weeks} hafta sürer.` : ""}`
    : p.pregnant ? "Bu dönemde kilo koruma hedefi uyguluyoruz."
    : "Hedef kilondasın. Kalorin kilonu koruyacak şekilde ayarlı.";
  return h`<section class="card stack"><div class="row between"><h2>Hedef kilo</h2><strong class="num">${fmt(p.weight)} / ${fmt(p.targetWeight)} kg</strong></div>
    ${plan.done !== null && h`<div class="bar"><i style="width:${plan.done * 100}%;background:var(--brand-text)"></i></div>
      <p class="row between small muted num"><span>Başlangıç: ${fmt(plan.start)} kg</span><span>%${n0(plan.done * 100)}</span></p>`}
    <p>${text}</p></section>`;
}

function progressView() {
  W = innerWidth < 600 ? 330 : 560;
  const week = Array.from({ length: 7 }, (_, i) => L.dayTotals(state.meals, L.shiftDay(L.dateKey(), -i))).filter((t) => t.kcal > 0);
  const avg = (k) => (week.length ? n0(week.reduce((s, t) => s + t[k], 0) / week.length) : "–");
  const todayKg = state.weights.find((w) => w.date === L.dateKey())?.kg;
  return h`<div class="page"><h1>İlerleme</h1>
    <section class="card stats" aria-label="Son 7 günün özeti">
      <div><strong class="num">${L.streak(state.meals)}</strong><span class="small muted">gün üst üste kayıt</span></div>
      <div><strong class="num">${avg("kcal")}</strong><span class="small muted">ortalama kcal</span></div>
      <div><strong class="num">${avg("protein")}</strong><span class="small muted">ortalama protein (g)</span></div></section>
    ${planCard()}
    <section class="card stack"><h2>Son 7 gün (kcal)</h2>${calorieChart()}</section>
    <section class="card stack"><h2>Kilo (kg)</h2>${weightChart()}
      <form class="row end" data-form="weight"><label class="grow">Bugünkü kilo<input name="kg" inputmode="decimal" required value="${todayKg && fmt(todayKg)}"></label>
        <button class="btn primary">Kaydet</button></form></section></div>`;
}

const aiNotice = () => h`<div class="notice"><b>Yapay zekâ kapalı.</b> ${hasServer ? "Proje klasöründeki .env dosyasına API anahtarını ekleyip uygulamayı yeniden başlat." : "Bu web sürümünde fotoğraf analizi ve koç yok."} Öğünlerini listeden arayarak ekleyebilirsin.</div>`;

function coachView() {
  const prompts = ["Bugün nasıl gidiyorum?", "Akşam ne yesem?", "Proteini nasıl artırırım?"];
  const msgs = pending ? [...state.chat, { role: "user", content: pending.q }] : state.chat;
  return h`<div class="page"><div class="row between"><h1>Koç</h1>${state.chat.length > 0 && h`<button class="btn" data-act="clear-chat" ${pending && "disabled"}>Temizle</button>`}</div>
    ${!aiOn && aiNotice()}
    <div class="chat" id="chat" aria-live="polite">${msgs.length ? msgs.map((m) => h`<div class="msg ${m.role}">${m.content}</div>`)
      : h`<p class="muted">Koç, bugünkü kayıtlarını ve hedeflerini görerek yanıt verir.</p>
        ${aiOn && h`<div class="chips">${prompts.map((p) => h`<button data-ask="${p}">${p}</button>`)}</div>`}`}</div>
    <form class="composer" data-form="chat"><textarea name="q" aria-label="Koça mesaj" placeholder="Bir şey sor" maxlength="2000" required ${!aiOn && "disabled"}></textarea>
      <button class="btn primary" aria-label="Gönder" ${(!aiOn || pending) && "disabled"}>${icon("send")}</button></form></div>`;
}

function settingsView() {
  const t = state.targets;
  return h`<div class="page"><h1>Ayarlar</h1>${!aiOn && aiNotice()}
    <form class="card stack" data-form="targets"><h2>Günlük hedef</h2>
      <div class="two"><label>Kalori (kcal)<input name="kcal" inputmode="numeric" required value="${t.kcal}"></label>
        <label>Protein (g)<input name="protein" inputmode="numeric" required value="${t.protein}"></label></div>
      <p class="small muted">Yağ (${t.fat} g) ve karbonhidrat (${t.carbs} g) kalan kaloriden hesaplanır.</p>
      <p class="error" role="alert" hidden></p><button class="btn primary">Hedefi kaydet</button></form>
    <form class="card stack" data-form="habits"><h2>Su ve oruç</h2>
      <div class="two"><label>Bardak (ml)<input name="cup" inputmode="numeric" required value="${state.cup}"></label>
        <label>Su hedefi (ml)<input name="waterGoal" inputmode="numeric" required value="${state.waterGoal}"></label></div>
      ${state.profile.pregnant ? h`<p class="small muted">Hamilelik ve emzirme döneminde oruç sayacı kapalıdır.</p>`
        : h`<label>Aralıklı oruç<select name="fastHours">${option(0, "Kapalı", state.fastHours)}${[12, 14, 16].map((v) => option(v, `${v} saat`, state.fastHours))}</select></label>
          <p class="small muted">Sayaç son öğününle başlar. Diyabetin, ilaç kullanımın veya yeme bozukluğu geçmişin varsa önce doktoruna danış.</p>`}
      <p class="error" role="alert" hidden></p><button class="btn primary">Kaydet</button></form>
    <form class="card stack" data-form="profile"><h2>Profil</h2>${profileFields(state.profile)}<button class="btn primary">Kaydet ve hedefi yeniden hesapla</button></form>
    <section class="card stack"><h2>Verilerim</h2>
      <p class="small muted">Kayıtların yalnızca bu tarayıcıda durur. Tarayıcı verilerini silersen kaybolur, bu yüzden ara sıra yedek al.</p>
      <p class="small muted">Yapay zekâyı kullandığında fotoğrafın, yazdıkların ve günlük özetin Anthropic'e gönderilir. Sesle girişte konuşmanı tarayıcının kendi ses servisi yazıya çevirir.</p>
      <div class="row wrap"><button class="btn" data-act="export">Yedek indir</button><button class="btn" data-act="import">Yedek yükle</button><button class="btn danger" data-act="wipe">Tüm verileri sil</button></div>
      <input type="file" id="import-file" accept="application/json,.json" hidden></section></div>`;
}

/* ---------- Öğün penceresi ---------- */
const sheet = $("#sheet");
let draft = null; // Düzenlenen öğün; step: input | busy | review | ideas
let request = null;

function mealName(time) {
  const t = +time.slice(0, 2);
  return t < 5 ? "Gece atıştırması" : t < 11 ? "Kahvaltı" : t < 16 ? "Öğle yemeği" : t < 18 ? "Ara öğün" : t < 23 ? "Akşam yemeği" : "Gece atıştırması";
}
function openAdd() {
  const time = clock();
  draft = { step: "input", tab: aiOn ? "foto" : "ara", text: "", items: [], name: mealName(time), autoName: true, time, date };
  drawSheet();
  sheet.showModal();
}
function openEdit(id) {
  draft = { ...structuredClone(state.meals.find((m) => m.id === id)), step: "review", text: "" };
  drawSheet();
  sheet.showModal();
}
sheet.addEventListener("close", () => {
  if (sheet.open) return; // olay gecikmeli gelir; bu arada yeniden açılmış olabilir
  request?.abort();
  recog?.abort();
  request = draft = null;
  sheet.innerHTML = "";
});

const sheetHead = (title) => h`<div class="row between"><h2 id="sheet-title">${title}</h2><button class="icon" data-act="close" aria-label="Kapat">${icon("close")}</button></div>`;
const draftError = () => draft.error && h`<p class="error" role="alert">${draft.error}</p>`;

function drawSheet() {
  const body = { input: inputStep, busy: busyStep, review: reviewStep, ideas: ideasStep }[draft.step];
  sheet.innerHTML = h`<div class="sheet">${body()}</div>`;
  if (draft.step === "review") drawSum();
  if (draft.step === "input" && draft.tab === "ara") drawFoods("");
}

const busyStep = () => h`${sheetHead(draft.busyTitle)}<div class="busy"><div class="spin"></div><p>${draft.busyText}</p><button class="btn" data-act="cancel">Vazgeç</button></div>`;

function inputStep() {
  const tab = (id, label) => h`<button data-tab="${id}" aria-pressed="${String(draft.tab === id)}">${label}</button>`;
  const body = draft.tab === "ara" ? listTab : !aiOn ? aiNotice : draft.tab === "foto" ? photoTab : describeTab;
  return h`${sheetHead("Öğün ekle")}<div class="seg">${tab("foto", "Fotoğraf")}${tab("anlat", "Anlat")}${tab("ara", "Listeden")}</div>${draftError()}${body()}`;
}
function photoTab() {
  const { image, text } = draft;
  return h`${image && h`<img class="photo" src="data:image/jpeg;base64,${image}" alt="Seçilen öğün fotoğrafı">`}
    <label class="pick ${image ? "btn" : "drop"}">${image ? "Fotoğrafı değiştir" : h`${icon("cam")}<span>Fotoğraf çek veya seç</span>`}<input type="file" accept="image/*" id="photo"></label>
    <label>Not (isteğe bağlı)<input id="desc" maxlength="1500" placeholder="Örn. pilavı yarım yedim" value="${text}"></label>
    <button class="btn primary wide" data-act="analyze" ${!image && "disabled"}>Hesapla</button>`;
}
const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const describeTab = () => h`
  <label>Ne yedin?<textarea id="desc" maxlength="1500" placeholder="Örn. 2 haşlanmış yumurta, 1 dilim peynir, yarım simit ve çay">${draft.text}</textarea></label>
  <div class="row">${SR && h`<button class="btn row" data-act="mic">${icon("mic")}<span>Sesle anlat</span></button>`}<button class="btn primary grow" data-act="analyze">Hesapla</button></div>`;
const listTab = () => h`
  <label>Besin ara<input id="food-q" type="search" autocomplete="off" placeholder="Örn. mercimek çorbası"></label><div id="food-list" class="stack"></div>
  <button class="btn wide" data-act="blank">Kendi değerlerini gir</button>`;

function recentMeals() {
  const seen = new Set();
  return state.meals.toReversed().filter((m) => {
    const key = m.items.map((i) => i.name + i.grams).join();
    return !seen.has(key) && seen.add(key);
  }).slice(0, 4);
}
function drawFoods(q) {
  const recents = q || draft.items.length ? [] : recentMeals();
  const foods = L.searchFoods(FOODS, q).slice(0, q ? 30 : 12);
  $("#food-list").innerHTML = h`
    ${recents.length > 0 && h`<h3>Son öğünlerin</h3><ul class="foods">${recents.map((m) => h`<li><button data-again="${m.id}">
      <span class="clip">${m.items.map((i) => i.name).join(", ")}</span><span class="num muted nowrap">${n0(L.sumItems(m.items).kcal)} kcal</span></button></li>`)}</ul><h3>Besinler</h3>`}
    ${foods.length ? h`<ul class="foods">${foods.map((f) => h`<li><button data-food="${FOODS.indexOf(f)}">
      <span>${f.name}<br><span class="small muted">${f.unit}, ${f.portion} g</span></span><span class="num muted nowrap">${n0((f.kcal * f.portion) / 100)} kcal</span></button></li>`)}</ul>`
      : h`<p class="muted">Listede bulunamadı. Kendi değerlerini girebilirsin.</p>`}`;
}

const CONFIDENCE = { dusuk: "Bu tahmin belirsiz, miktarları kontrol et.", orta: "Miktarları kontrol etmeni öneririz." };
const COLUMNS = [["grams", "Gram"], ["kcal", "kcal"], ["protein", "Protein"], ["carbs", "Karb."], ["fat", "Yağ"]];
function reviewStep() {
  const d = draft, warn = CONFIDENCE[d.confidence];
  return h`${sheetHead(d.id ? "Öğünü düzenle" : "Kontrol et ve kaydet")}
    ${d.image && h`<img class="photo" src="data:image/jpeg;base64,${d.image}" alt="Öğün fotoğrafı">`}
    ${draftError()}
    ${(d.note || warn) && h`<p class="notice">${warn} ${d.note}</p>`}
    <label>Öğün adı<input data-d="name" maxlength="80" value="${d.name}"></label>
    <div class="two"><label>Gün<input type="date" data-d="date" max="${L.dateKey()}" value="${d.date}"></label><label>Saat<input type="time" data-d="time" value="${d.time}"></label></div>
    ${d.items.map((it, i) => h`<div class="item" data-i="${i}">
      <div class="row"><input class="name grow" data-k="name" aria-label="Besin adı" maxlength="120" placeholder="Besin adı" value="${it.name}"><button class="icon" data-rm="${i}" aria-label="${it.name || "Besin"}: sil">${icon("close")}</button></div>
      <div class="five">${COLUMNS.map(([k, l]) => h`<label>${l}<input data-k="${k}" inputmode="decimal" value="${fmt(it[k])}"></label>`)}</div></div>`)}
    <button class="btn" data-act="more">Besin ekle</button>
    ${aiOn && d.source === "ai" && d.items.length > 0 && h`<div class="row end"><label class="grow">Yanlış mı? Düzeltmeni yaz<input id="fix" maxlength="500" placeholder="Örn. pilav değil, bulgur"></label><button class="btn" data-act="fix">Düzelt</button></div>`}
    <div class="total"><p class="row between num"><b id="sum-k"></b><span class="small muted" id="sum-m"></span></p>
      <div class="row">${d.id && h`<button class="btn danger" data-act="delete">Sil</button>`}<button class="btn primary grow" data-act="save" ${!d.items.length && "disabled"}>Kaydet</button></div></div>`;
}
function drawSum() {
  const s = L.sumItems(draft.items);
  $("#sum-k").textContent = `Toplam ${n0(s.kcal)} kcal`;
  $("#sum-m").textContent = `Protein ${n0(s.protein)}, karb. ${n0(s.carbs)}, yağ ${n0(s.fat)} g`;
}

function ideasStep() {
  const { ideas, pantry } = draft;
  return h`${sheetHead("Öğün fikirleri")}${!aiOn && aiNotice()}${draftError()}
    ${aiOn && h`<label>Evde ne var? (isteğe bağlı)<input id="pantry" maxlength="500" placeholder="Örn. yumurta, ıspanak, yoğurt" value="${pantry}"></label>
      <button class="btn wide ${!ideas && "primary"}" data-act="get-ideas">${ideas ? "Yeni fikirler getir" : "Fikir getir"}</button>`}
    ${ideas?.map((x, i) => h`<article class="card stack"><div><h3>${x.title}</h3><p class="small muted num">${n0(x.kcal)} kcal, ${n0(x.protein)} g protein, ${n0(x.minutes)} dk</p></div><p>${x.why}</p>
      <details><summary>Tarif</summary><ul>${x.ingredients.map((s) => h`<li>${s}</li>`)}</ul><br><ol>${x.steps.map((s) => h`<li>${s}</li>`)}</ol></details>
      <button class="btn" data-idea="${i}">Öğün olarak ekle</button></article>`)}
    ${ideas && state.profile.allergies && h`<p class="small muted">Alerjin için malzemeleri ve etiketleri kendin de kontrol et.</p>`}`;
}

async function withBusy(busyTitle, busyText, fn) {
  const mine = draft, back = draft.step;
  Object.assign(mine, { step: "busy", busyTitle, busyText, error: null });
  drawSheet();
  request = new AbortController();
  try {
    await fn(request.signal);
  } catch (e) {
    mine.step = back;
    if (e.name !== "AbortError") mine.error = e.message;
  }
  if (draft === mine) drawSheet();
}

function analyze(correction) {
  const d = draft;
  return withBusy(correction ? "Düzeltiliyor" : "Hesaplanıyor", "Besinler ve porsiyonlar inceleniyor.", async (signal) => {
    const clean = d.items.map(({ name, grams, kcal, protein, carbs, fat }) => ({ name, grams, kcal, protein, carbs, fat }));
    const image = correction || d.tab === "foto" ? d.image : undefined;
    // Fotoğrafın aslı saklanmadığı için eski kayıtlarda besin adları açıklama yerine geçer.
    const text = d.text || (image ? "" : clean.map((i) => `${i.name} ${i.grams} g`).join(", ").slice(0, 1500));
    const r = await (await post("api/analyze", { image, text, ...(correction && { correction, previous: clean }) }, signal)).json();
    if (!r.is_food || !r.items.length) throw new Error("Burada yiyecek bulunamadı. Başka bir fotoğraf dene ya da ne yediğini yaz.");
    if (!image && !d.items.length) d.image = d.thumb = undefined;
    Object.assign(d, { items: correction ? r.items : [...d.items, ...r.items], note: r.note, confidence: r.confidence, source: "ai", step: "review" });
    if (d.autoName) d.name = r.meal_name;
  });
}

async function loadPhoto(file) {
  const mine = draft;
  try {
    const bmp = await createImageBitmap(file);
    const shrink = (size, quality) => {
      const f = Math.min(1, size / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bmp.width * f));
      c.height = Math.max(1, Math.round(bmp.height * f));
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", quality);
    };
    Object.assign(mine, { image: shrink(1400, 0.85).split(",")[1], thumb: shrink(140, 0.7), error: null });
  } catch {
    mine.error = "Bu dosya açılamadı. JPG veya PNG bir fotoğraf seç.";
  }
  if (draft === mine) drawSheet();
}

let recog = null;
function dictate(btn) {
  if (recog) return recog.stop();
  const label = $("span", btn), mine = draft, before = mine.text;
  recog = new SR();
  Object.assign(recog, { lang: "tr-TR", interimResults: true, continuous: true });
  recog.onresult = (e) => {
    if (draft !== mine) return;
    const heard = [...e.results].map((r) => r[0].transcript.trim()).join(" ");
    mine.text = [before, heard].filter(Boolean).join(" ").slice(0, 1500);
    const box = $("#desc");
    if (box) box.value = mine.text;
  };
  recog.onerror = (e) => {
    if (e.error === "aborted" || e.error === "no-speech") return;
    if (draft !== mine) return;
    mine.error = e.error === "not-allowed" ? "Mikrofon izni verilmedi." : "Ses tanıma çalışmadı. Yazarak dene.";
    drawSheet();
  };
  recog.onend = () => { recog = null; label.textContent = "Sesle anlat"; };
  recog.start();
  label.textContent = "Dinliyor, bitir";
}

function saveMeal() {
  const d = draft;
  const items = d.items.filter((i) => i.name.trim() || i.kcal > 0).map((i) => ({ ...i, name: i.name.trim() || "Besin" }));
  if (!items.length) return fail("En az bir besin gir.");
  if (!d.date || !d.time || d.date > L.dateKey()) return fail("Geçerli bir gün ve saat gir.");
  const meal = { id: d.id ?? uid(), date: d.date, time: d.time, name: d.name.trim() || mealName(d.time), items, thumb: d.thumb, source: d.source };
  state.meals = [...state.meals.filter((m) => m.id !== meal.id), meal].sort(byTime);
  save();
  date = meal.date;
  view = "bugun";
  sheet.close();
  render();
  toast("Öğün kaydedildi.");
}
function fail(msg) {
  draft.error = msg;
  drawSheet();
  $(".error", sheet).scrollIntoView({ block: "center" });
}
function deleteMeal(id) {
  const meal = state.meals.find((m) => m.id === id);
  state.meals = state.meals.filter((m) => m.id !== id);
  save();
  sheet.close();
  render();
  toast("Öğün silindi.", () => { state.meals = [...state.meals, meal].sort(byTime); save(); render(); });
}

/* ---------- Koç ---------- */
/** Yapay zekâya her istekte gönderilen günlük özet. */
function context() {
  const p = state.profile, t = state.targets, today = L.dateKey(), s = L.dayTotals(state.meals, today);
  const line = (v) => `${n0(v.kcal)} kcal, protein ${n0(v.protein)} g, karbonhidrat ${n0(v.carbs)} g, yağ ${n0(v.fat)} g`;
  const left = Object.fromEntries(Object.keys(s).map((k) => [k, t[k] - s[k]]));
  const meals = state.meals.filter((m) => m.date === today).map((m) =>
    `- ${m.time} ${m.name} (${n0(L.sumItems(m.items).kcal)} kcal): ${m.items.map((i) => `${i.name} ${n0(i.grams)} g`).join(", ")}`.slice(0, 350));
  const week = Array.from({ length: 6 }, (_, i) => L.shiftDay(today, -1 - i))
    .map((d) => [d, L.dayTotals(state.meals, d)]).filter(([, v]) => v.kcal)
    .map(([d, v]) => `${d}: ${n0(v.kcal)} kcal, ${n0(v.protein)} g protein`);
  return [
    `Şu an: ${today} ${clock()}`,
    `Profil: ${p.sex === "kadin" ? "kadın" : "erkek"}, ${p.age} yaş, ${p.height} cm, ${p.weight} kg, hedef: ${PLAN_TEXT[L.goalOf(p)]}${p.targetWeight && !p.pregnant ? `, hedef kilo ${fmt(p.targetWeight)} kg` : ""}${p.pregnant ? ", hamile veya emziriyor" : ""}`,
    `Alerjiler: ${p.allergies || "yok"}. Beslenme tercihi: ${p.diet || "yok"}`,
    `Günlük hedef: ${line(t)}`,
    `Bugün yenen: ${line(s)}`,
    `Kalan: ${line(left)}`,
    `Su: ${state.water[today] ?? 0} / ${state.waterGoal} ml`,
    `Önceki günler: ${week.join("; ") || "kayıt yok"}`,
    `Bugünkü öğünler:\n${meals.join("\n") || "kayıt yok"}`,
  ].join("\n").slice(0, 3900);
}

async function ask(question) {
  const q = question.trim();
  if (!q || pending || !aiOn) return;
  let history = [...state.chat.slice(-20), { role: "user", content: q }];
  while (history[0].role !== "user") history = history.slice(1); // API ilk mesajın kullanıcıdan olmasını ister
  const mine = (pending = { q, ctl: new AbortController() });
  render();
  const bubble = document.createElement("div");
  bubble.className = "msg assistant";
  bubble.textContent = "Yazıyor…";
  const show = () => {
    if (view !== "koc") return;
    if (!bubble.isConnected) $("#chat").append(bubble); // ekran yeniden çizildiyse geri tak
    bubble.scrollIntoView({ block: "center" });
  };
  show();
  let reply = "", error = null;
  try {
    const res = await post("api/coach", { context: context(), messages: history }, mine.ctl.signal);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "", done = false;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const lines = (buf + chunk.value).split("\n");
      buf = lines.pop();
      for (const msg of lines.map((l) => JSON.parse(l))) {
        if (msg.error) throw new Error(msg.error);
        if (msg.done) done = true;
        if (msg.t) { bubble.textContent = reply += msg.t; show(); }
      }
    }
    if (!done || !reply) throw new Error("Bağlantı kesildi. Tekrar sor.");
  } catch (e) {
    error = e;
  }
  const box = () => (view === "koc" ? $(".composer textarea") : null);
  const typed = box()?.value ?? "";
  pending = null;
  if (!error) {
    state.chat = [...state.chat, { role: "user", content: q }, { role: "assistant", content: reply }].slice(-60);
    save();
  }
  if (error?.name === "AbortError") return;
  if (view === "koc") {
    render();
    box().value = typed || (error ? q : ""); // başarısız soruyu kaybetme
    $("#chat").lastElementChild?.scrollIntoView({ block: "center" });
  }
  if (error) toast(error.message);
}

/* ---------- Olaylar ---------- */
function setWater(delta) {
  state.water[date] = Math.max(0, (state.water[date] ?? 0) + delta);
  save();
  render();
}
const ACTS = {
  prev() { date = L.shiftDay(date, -1); render(); },
  next() { if (date < L.dateKey()) date = L.shiftDay(date, 1); render(); },
  "water+": () => setWater(state.cup),
  "water-": () => setWater(-state.cup),
  "more-picks"() { ideaPage++; render(); },
  suggest() { draft = { step: "ideas", pantry: "" }; drawSheet(); sheet.showModal(); },
  "get-ideas"() {
    const d = draft;
    d.pantry = $("#pantry").value;
    withBusy("Fikirler hazırlanıyor", "Kalan hedefine uygun öğünler aranıyor.", async (signal) => {
      d.ideas = (await (await post("api/suggest", { context: context(), pantry: d.pantry }, signal)).json()).ideas;
      d.step = "ideas";
    });
  },
  close() { sheet.close(); },
  cancel() { request?.abort(); },
  analyze() {
    if (draft.tab === "anlat" && !draft.text.trim()) return fail("Ne yediğini yaz.");
    recog?.abort();
    analyze();
  },
  fix() {
    const correction = $("#fix").value.trim();
    if (correction) analyze(correction);
  },
  mic: dictate,
  more() { Object.assign(draft, { step: "input", tab: "ara", text: "", image: undefined, error: null }); drawSheet(); },
  blank() { draft.items.push({ name: "", grams: 100, kcal: 0, protein: 0, carbs: 0, fat: 0 }); draft.step = "review"; drawSheet(); },
  save: saveMeal,
  delete() { deleteMeal(draft.id); },
  "clear-chat"() {
    const old = state.chat;
    state.chat = [];
    save();
    render();
    toast("Sohbet temizlendi.", () => { state.chat = old; save(); render(); });
  },
  export() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: "application/json" }));
    a.download = `fitbetter-yedek-${L.dateKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  import() { $("#import-file").click(); },
  wipe() {
    if (!confirm("Tüm öğünler, kilolar ve ayarlar kalıcı olarak silinsin mi?")) return;
    pending?.ctl.abort();
    localStorage.removeItem(KEY);
    state = empty();
    view = "bugun";
    render();
  },
};

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { nav, act, edit, tab, food, again, rm, ask: question, idea, pick } = b.dataset;
  if (nav === "ekle") openAdd();
  else if (nav) {
    view = nav;
    if (nav === "bugun") date = L.dateKey();
    render();
    scrollTo(0, 0);
    $("#view").focus({ preventScroll: true });
  } else if (act) ACTS[act](b);
  else if (edit) openEdit(edit);
  else if (tab) { recog?.abort(); Object.assign(draft, { tab, error: null }); drawSheet(); }
  else if (food) { draft.items.push(L.fromFood(FOODS[food])); draft.step = "review"; drawSheet(); }
  else if (again) { Object.assign(draft, { items: structuredClone(state.meals.find((m) => m.id === again).items), step: "review" }); drawSheet(); }
  else if (rm) { draft.items.splice(rm, 1); drawSheet(); }
  else if (question) ask(question);
  else if (pick) {
    const { name, items } = picks[pick];
    draft = { step: "review", text: "", time: clock(), date: L.dateKey(), name, items: structuredClone(items) };
    drawSheet();
    sheet.showModal();
  }
  else if (idea) {
    const { title: name, grams, kcal, protein, carbs, fat } = draft.ideas[idea], time = clock();
    draft = { step: "review", text: "", time, date: L.dateKey(), name: mealName(time), items: [{ name, grams, kcal, protein, carbs, fat }] };
    drawSheet();
  }
});

sheet.addEventListener("input", (e) => {
  const t = e.target, { d, k } = t.dataset;
  if (t.id === "food-q") return drawFoods(t.value);
  if (t.id === "desc") return void (draft.text = t.value);
  if (d) {
    draft[d] = t.value;
    if (d === "name") draft.autoName = false;
  }
  if (!k) return;
  const box = t.closest(".item"), i = +box.dataset.i;
  if (k === "name") return void (draft.items[i].name = t.value);
  const v = L.num(t.value);
  if (!(v >= 0 && v < 100000)) return; // yarım veya hatalı giriş; kutudan çıkınca son geçerli değere döner
  if (k === "grams") {
    draft.items[i] = L.scaleItem(draft.items[i], v);
    for (const [m] of COLUMNS.slice(1)) $(`[data-k=${m}]`, box).value = fmt(draft.items[i][m]);
  } else draft.items[i][k] = v;
  drawSum();
});
sheet.addEventListener("change", (e) => {
  const t = e.target, { k } = t.dataset;
  if (t.id === "photo" && t.files[0]) return loadPhoto(t.files[0]);
  if (k && k !== "name") t.value = fmt(draft.items[+t.closest(".item").dataset.i][k]);
});

function validBackup(b) {
  const nums = (o, keys) => keys.every((k) => Number.isFinite(o?.[k]));
  const macros = ["kcal", "protein", "carbs", "fat"], dayRe = /^\d{4}-\d\d-\d\d$/;
  return nums(b?.profile, ["age", "height", "weight"]) && nums(b.targets, macros)
    && Array.isArray(b.weights) && b.weights.every((w) => dayRe.test(w.date) && nums(w, ["kg"]))
    && Array.isArray(b.meals) && b.meals.every((m) => m.id && typeof m.name === "string" && dayRe.test(m.date) && /^\d\d:\d\d$/.test(m.time)
      && Array.isArray(m.items) && m.items.every((i) => typeof i.name === "string" && nums(i, ["grams", ...macros])));
}
$("#view").addEventListener("change", async (e) => {
  const input = e.target;
  if (input.id !== "import-file" || !input.files[0]) return;
  const data = await input.files[0].text().then(JSON.parse).catch(() => null);
  input.value = "";
  if (!validBackup(data)) return toast("Bu dosya geçerli bir FitBetter yedeği değil.");
  if (!confirm("Bu cihazdaki kayıtlar yedektekilerle değiştirilsin mi?")) return;
  state = { ...empty(), ...data };
  save();
  render();
  toast("Yedek yüklendi.");
});

function setWeight(kg) {
  const today = L.dateKey();
  state.weights = [...state.weights.filter((w) => w.date !== today), { date: today, kg }].sort((a, b) => a.date.localeCompare(b.date));
  state.profile.weight = kg;
  // Elle kalori belirlenmediyse hedef, yeni kiloya göre güncellenir.
  if (!state.targets.manual) state.targets = L.computeTargets(state.profile);
}
function applyProfile(form) {
  const p = readProfile(form);
  if (!p) return;
  const old = state.profile, weightChanged = p.weight !== old?.weight;
  p.startWeight = old?.targetWeight === p.targetWeight ? old.startWeight : p.weight;
  state.profile = p;
  ideaPage = 0;
  state.targets = L.computeTargets(p);
  if (weightChanged) setWeight(p.weight);
  if (p.pregnant) state.fastHours = 0;
  save();
  render();
  scrollTo(0, 0);
  toast(p.pregnant && p.targetWeight < p.weight
    ? "Bu dönemde kilo verme yerine kilo koruma hedefi belirledik. Doktoruna danış."
    : `Günlük hedefin ${n0(state.targets.kcal)} kcal.`);
}
const FORMS = {
  onboard: applyProfile,
  profile: applyProfile,
  targets(form) {
    const kcal = Math.round(L.num(form.kcal.value)), protein = Math.round(L.num(form.protein.value)), min = L.MIN_KCAL[state.profile.sex];
    if (!(kcal >= min && kcal <= 6000)) return showError(form, `Kaloriyi ${n0(min)} ile 6.000 arasında gir. Daha düşük hedefler uzman takibi gerektirir.`);
    if (!(protein >= 20 && protein * 4 <= kcal * 0.4)) return showError(form, `Proteini 20 ile ${Math.floor(kcal / 10)} g arasında gir.`);
    state.targets = { ...L.splitMacros(kcal, protein), manual: true };
    save();
    render();
    toast("Hedef kaydedildi.");
  },
  habits(form) {
    const cup = Math.round(L.num(form.cup.value)), waterGoal = Math.round(L.num(form.waterGoal.value));
    if (!(cup >= 20 && cup <= 2000)) return showError(form, "Bardağı 20-2000 ml arasında gir.");
    if (!(waterGoal >= 500 && waterGoal <= 6000)) return showError(form, "Su hedefini 500-6000 ml arasında gir.");
    Object.assign(state, { cup, waterGoal, fastHours: Number(form.fastHours?.value ?? 0) });
    save();
    render();
    toast("Kaydedildi.");
  },
  weight(form) {
    const kg = L.num(form.kg.value);
    if (!(kg >= 30 && kg <= 300)) return toast("Kiloyu 30-300 kg arasında gir.");
    const before = state.targets.kcal;
    setWeight(kg);
    save();
    render();
    toast(state.targets.kcal === before ? "Kilo kaydedildi." : `Kilo kaydedildi. Yeni günlük hedefin ${n0(state.targets.kcal)} kcal.`);
  },
  chat(form) { ask(form.q.value); },
};
document.addEventListener("submit", (e) => {
  e.preventDefault();
  FORMS[e.target.dataset.form](e.target);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  if (e.target.matches(".composer textarea") && !e.shiftKey) { e.preventDefault(); if (!pending) e.target.form.requestSubmit(); }
  if (e.target.id === "fix") ACTS.fix();
});

function showTip(e) {
  const mark = e.target.closest?.(".hit");
  for (const t of $$(".tip")) t.hidden = true;
  if (!mark) return;
  const box = mark.closest(".chart"), t = $(".tip", box), scale = box.clientWidth / $("svg", box).viewBox.baseVal.width;
  t.textContent = mark.dataset.tip;
  t.hidden = false;
  const half = t.offsetWidth / 2;
  t.style.left = Math.min(box.clientWidth - half, Math.max(half, mark.dataset.x * scale)) + "px";
  t.style.top = mark.dataset.y * scale - 8 + "px";
}
document.addEventListener("pointerover", showTip);
document.addEventListener("focusin", showTip);

// Uygulama gece yarısını açık geçerse "Bugün" yeni güne geçsin.
let lastDay = L.dateKey();
document.addEventListener("visibilitychange", () => {
  const today = L.dateKey();
  if (document.hidden || lastDay === today) return tick();
  if (date === lastDay) date = today;
  lastDay = today;
  if (view === "bugun") render();
});

render();
fetch("api/status").then((r) => r.json()).then((s) => {
  hasServer = true;
  aiOn = s.ai;
  if (state.profile && !sheet.open) render();
}).catch(() => {});
navigator.serviceWorker?.register("sw.js").catch(() => {});
