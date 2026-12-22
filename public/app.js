import * as L from "./logic.js";
import { FOODS } from "./foods.js";
import { dayMenu, mealSlots, slotAt, validLayout } from "./meals.js";
import { addPantry, addToList, fromPantry } from "./pantry.js";
import { ACTIVITIES, burnedKcal, dayBurn, fromProduct, makePlan, planSlots, remindersIcs, swapMeal, validBarcode } from "./plan.js";
import { calorieChart, lineChart } from "./charts.js";
import { METRICS, addBody, cleanMeasures, daily, editBody, history, metric, removeBody } from "./body.js";
import { REMINDERS, activityCard, aiCard, bodyView, challengesView, layoutFields, planView, remindersCard, shoppingText, waterCard } from "./extras.js";
import * as I from "./insights.js";
import { $, $$, Html, bar, clock, day, fmt, h, icon, n0, option, seg, uid } from "./ui.js";

const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);

/* ---------- Veri (yalnızca bu cihazda) ---------- */
const KEY = "fitbetter";
const empty = () => ({ profile: null, targets: null, meals: [], water: {}, cup: 200, waterGoal: 2000, weights: [], fastHours: 0, chat: [],
  activities: [], addBurn: false, customFoods: [], measures: [], challenges: {}, plan: null, shopped: [],
  layout: { main: 3, snack: 1 }, pantry: [], shopExtra: [], favorites: [], closed: {}, streakGoal: 7, netCarbs: false });
let state = load();

function load() {
  try {
    const s = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
    return { ...s, layout: validLayout(s.layout) };
  } catch {
    return empty();
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Yer dolduysa en eski öğünlerin küçük fotoğraflarını bırak, kayıtları koru.
    const old = state.meals.filter((m) => m.thumb);
    if (!old.length) return toast("Cihazda yer kalmadı. Ayarlar'dan yedek al.");
    for (const m of old.slice(0, Math.ceil(old.length / 2))) delete m.thumb;
    save();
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
let serverAi = false; // Uygulama kendi sunucusunda ve anahtarı .env içindeyse true
let planDay = 0;
let planTab = "hafta"; // hafta | dolap | liste
let progressTab = "ozet";
let range = 7;
let measureKey = "kilo"; // Beden sekmesinde grafiği ve geçmişi görünen ölçü

/* Cihaza kaydedilen kişisel API anahtarı; yedeğe girmesin diye ayrı durur. */
const AI_KEY = "fitbetter-ai";
let myAi = null;
try { myAi = JSON.parse(localStorage.getItem(AI_KEY)); } catch { /* bozuk kayıt: anahtar yok say */ }
const refreshAi = () => { aiOn = serverAi || Boolean(myAi?.key); };
refreshAi();

const lib = (name) => import(`./lib/${name}.js`).catch(() => { throw new Error("Gerekli dosya indirilemedi. İnternet bağlantını kontrol et."); });

/** Yapay zekâ isteği: varsa sunucudan, yoksa cihazdaki anahtarla. kind: analyze | suggest | coach */
async function callAi(kind, body, signal, onText) {
  if (!serverAi && myAi) return (await lib("browser-ai")).connect(myAi)[kind](body, signal, onText);
  const res = await post(`api/${kind}`, body, signal);
  if (kind !== "coach") return res.json();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) throw new Error("Bağlantı kesildi. Tekrar sor.");
    const lines = (buf + chunk.value).split("\n");
    buf = lines.pop();
    for (const msg of lines.map((l) => JSON.parse(l))) {
      if (msg.error) throw new Error(msg.error);
      if (msg.t) onText(msg.t);
      if (msg.done) return;
    }
  }
}

/** O günün hedefi; ayar açıksa yakılan kalori eklenir. */
const dayTargets = (d) => (state.addBurn ? L.withBurn(state.targets, dayBurn(state.activities, d)) : state.targets);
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
const TABS = [["bugun", "Bugün", "today"], ["plan", "Plan", "plan"], ["ekle", "Ekle", "plus"], ["ilerleme", "İlerleme", "chart"], ["koc", "Koç", "chat"]];
const VIEWS = { bugun: todayView, plan: () => planView(state, planDay, planTab, aiOn), ilerleme: progressView, koc: coachView, ayarlar: settingsView };

function render() {
  const ready = Boolean(state.profile);
  $("#nav").hidden = !ready;
  $("#nav").innerHTML = h`${TABS.map(([id, label, ic]) =>
    h`<button data-nav="${id}" class="${id === "ekle" && "add"}" ${id === view && new Html('aria-current="page"')}>${icon(ic)}${label}</button>`)}`;
  $("#view").innerHTML = ready ? VIEWS[view]() : onboardingView();
  tick();
}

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
  const t = dayTargets(date), sum = L.dayTotals(state.meals, date), left = t.kcal - sum.kcal;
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
      <button class="icon" data-nav="ayarlar" aria-label="Ayarlar">${icon("gear")}</button>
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
        <div class="bar"><i style="width:${Math.min(100, (sum[key] / t[key]) * 100)}%;background:var(--${key})"></i></div></div>`)}
        <div><div class="row between small"><span>Lif</span><span class="num">${n0(sum.fiber)} / ${n0(L.fiberGoal(t.kcal))} g</span></div>${bar(sum.fiber / L.fiberGoal(t.kcal), "muted")}</div>
        ${state.netCarbs && h`<div class="row between small"><span>Net karbonhidrat (karb. eksi lif)</span><span class="num">${n0(I.netCarbs(sum))} g</span></div>`}</section>
    </div>
    <div class="stack">
      <section class="card stack"><div class="row between"><h2>Öğünler</h2><button class="btn" data-nav="ekle">Öğün ekle</button></div>
        ${meals.length ? h`<ul class="meals">${meals.map(mealRow)}</ul>`
          : h`<p class="muted">Henüz kayıt yok. ${aiOn ? "Tabağının fotoğrafını çek ya da ne yediğini yaz." : "Listeden arayarak öğün ekleyebilirsin."}</p>`}
        ${isToday && meals.length > 0 && !state.closed[date] && h`<button class="btn wide" data-act="close-day">Günü kapat ve özeti gör</button>`}</section>
      ${meals.length > 0 && (state.closed[date] || !isToday) && dayCloseCard(date, isToday)}
      ${isToday && !state.closed[date] && ideasCard()}
      ${waterCard(state, date)}
      ${activityCard(state, date)}
      ${isToday && state.fastHours > 0 && h`<section class="card stack"><div class="row between"><h2>Son öğünden beri</h2><strong class="num" id="fast-time"></strong></div>
        <div class="bar"><i id="fast-bar" style="background:var(--brand-text);width:0"></i></div><p class="small muted" id="fast-note"></p></section>`}
    </div></div>`;
}

const PLAN_TEXT = { ver: "kilo verme", koru: "kilo koruma", al: "kilo alma" };
const STATUS = { eaten: "Kaydedildi", missed: "Kayıt yok" };
/** Günün her öğünü için hedef kiloya göre bir öneri (yapay zekâ kullanmaz). Sayı, seçilen öğün düzeninden gelir. */
function ideasCard() {
  const p = state.profile, today = L.dateKey(), todayMeals = state.meals.filter((m) => m.date === today), d = new Date();
  const planDayToday = state.plan?.days.find((x) => x.date === today);
  const planned = planDayToday ? Object.fromEntries(Object.entries(planDayToday.meals).filter(([, m]) => m).map(([id, m]) => [id, m.name])) : {};
  const now = d.getHours() * 60 + d.getMinutes(), current = slotAt(now, mealSlots(state.layout));
  const r = dayMenu({ profile: p, targets: dayTargets(today), todayMeals, now, layout: state.layout, page: ideaPage, planned });
  // Sıradaki öğün şimdiki saatle, ilerideki öğün kendi saatiyle kaydedilir; böylece doğru öğüne düşer.
  picks = r.rows.filter((x) => x.pick).map((x) => ({ ...x.pick, time: x.night || r.rows.indexOf(x) === current ? clock() : x.slot.time }));
  const check = r.limits.unknown.length ? `Şunu hazır öğünlerde süzemiyoruz: ${r.limits.unknown.join(", ")}. İçindekileri kontrol et.`
    : p.allergies ? "Alerjin için içindekileri kendin de kontrol et." : "";
  const { main, snack } = state.layout;
  const row = (x) => {
    const head = h`<span class="small muted">${x.slot.label}${x.slot.time && h`, <span class="num">${x.slot.time}</span>`}${x.planned && " · planından"}</span>`;
    if (x.status !== "open") return h`<li class="menu-row ${x.status}"><span class="grow">${head}<b class="clip">${x.eaten.map((m) => m.name).join(", ") || STATUS.missed}</b></span>
      ${x.status === "eaten" && h`<span class="small ok nowrap">${icon("check")} ${STATUS.eaten}</span>`}</li>`;
    if (!x.pick) return h`<li class="menu-row"><span class="grow">${head}<span class="muted">Uygun hazır öğün yok.</span></span></li>`;
    const i = picks.findIndex((m) => m.name === x.pick.name);
    return h`<li><button class="meal" data-pick="${i}"><span class="grow">${head}<b>${x.pick.name}</b>
      <span class="small muted" style="display:block">${x.pick.items.map((it) => `${it.name.split(",")[0]} ${n0(it.grams)} g`).join(", ")}</span></span>
      <span class="num nowrap" style="text-align:right">${n0(x.pick.total.kcal)} kcal<br><span class="small muted">${n0(x.pick.total.protein)} g protein</span></span></button></li>`;
  };
  const anyOpen = r.rows.some((x) => x.status === "open");
  return h`<section class="card stack"><div class="row between"><div class="grow"><h2>Bugünün öğün önerileri</h2>
      <p class="small muted">${p.targetWeight ? `${fmt(p.targetWeight)} kg hedefin` : `${PLAN_TEXT[r.goal]} hedefin`.replace(/^k/, "K")} için, günde ${main} ana${snack ? ` ve ${snack} ara` : ""} öğün</p></div>
      ${picks.length > 0 && h`<button class="btn" data-act="more-picks">Başka öner</button>`}</div>
    <ul class="meals">${r.rows.map(row)}</ul>
    ${!anyOpen && h`<p class="small muted">Bugünkü öğünlerin tamam.</p>`}
    ${picks.length > 0 && h`<p class="small muted">Öneriye dokunursan kaydetmeden önce miktarları değiştirebilirsin.</p>`}
    ${check && h`<p class="small muted">${check}</p>`}
    <div class="row wrap"><button class="btn" data-nav="ayarlar" data-goto="layout-card">Öğün sayısını değiştir</button>
      <button class="btn" data-nav="plan" data-pview="dolap">Elimdekilerle tarif bul</button></div>
    ${!p.targetWeight && h`<button class="btn citrus" data-nav="ayarlar">Hedef kilonu ekle</button>`}</section>`;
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

/* ---------- İlerleme ---------- */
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

function summaryView() {
  const days = Array.from({ length: range }, (_, i) => L.dayTotals(state.meals, L.shiftDay(L.dateKey(), -i))).filter((t) => t.kcal > 0);
  const avg = (k) => (days.length ? n0(days.reduce((s, t) => s + t[k], 0) / days.length) : "–");
  const kilos = history(state, "kilo"), todayKg = kilos.findLast((w) => w.date === L.dateKey())?.v;
  const w = I.weekReport(state.meals, dayTargets, range, L.dateKey());
  return h`${planCard()}${streakCard()}
    <section class="card stack"><div class="row between"><h2>Kalori</h2><div class="grow" style="max-width:190px">${seg("range", [[7, "7 gün"], [30, "30 gün"]], range)}</div></div>
      <div class="stats"><div><strong class="num">${w.onTarget}/${w.logged}</strong><span class="small muted">gün kalori hedefinde</span></div>
        <div><strong class="num">${avg("kcal")}</strong><span class="small muted">ortalama kcal</span></div>
        <div><strong class="num">${avg("protein")}</strong><span class="small muted">ortalama protein (g)</span></div></div>
      ${calorieChart(state, range)}
      ${w.logged > 0 && h`<p class="small muted">Son ${range} günde ${w.logged} gün kayıt girdin. Kalori ${w.onTarget} gün hedefin %10 yakınındaydı, protein hedefine ${w.protein} gün ulaştın.</p>`}</section>
    <section class="card stack"><h2>Kilo (kg)</h2>${lineChart({ points: daily(kilos), unit: "kg", target: state.profile.targetWeight })}
      <form class="row end" data-form="weight"><label class="grow">Bugünkü kilo<input name="kg" inputmode="decimal" required value="${todayKg && fmt(todayKg)}"></label>
        <button class="btn primary">Kaydet</button></form>
      <button class="btn" data-act="weight-history">Kilo geçmişi ve ölçüler</button></section>`;
}
function streakCard() {
  const n = L.streak(state.meals), g = I.streakGoal(n, state.streakGoal);
  const text = g.reached ? `${g.goal} günlük hedefine ulaştın.${g.next ? ` Sıradaki hedef ${g.next} gün olabilir.` : ""}`
    : n ? `Hedefe ${g.goal - n} gün kaldı. Her gün en az bir öğün kaydet.` : "Bugün bir öğün kaydedince serin başlar.";
  return h`<section class="card stack"><div class="row between"><h2>Seri</h2><strong class="num">${n} gün</strong></div>
    ${bar(g.done, "brand-text")}<p class="small muted">${text}</p>
    <div class="row between small"><span class="muted">Seri hedefi (gün)</span></div>${seg("sgoal", I.STREAK_GOALS.map((v) => [v, String(v)]), state.streakGoal)}
    ${g.earned.length > 0 && h`<div class="badges" aria-label="Kazanılan rozetler">${g.earned.map((m) => h`<span class="badge">${icon("check")} ${m} gün</span>`)}</div>`}
    ${g.upcoming && h`<p class="small muted">Sıradaki rozet: ${g.upcoming} gün.</p>`}</section>`;
}
function dayCloseCard(d, isToday) {
  const r = I.dayReview({ meals: state.meals.filter((m) => m.date === d), targets: dayTargets(d), water: state.water[d] ?? 0, waterGoal: state.waterGoal, burn: dayBurn(state.activities, d) });
  return h`<section class="card stack" id="day-close"><div class="row between"><h2>Gün özeti</h2>${isToday && h`<button class="btn" data-act="reopen-day">Günü aç</button>`}</div>
    <ul class="review">${r.lines.map((l) => h`<li class="${l.ok ? "ok" : "miss"}">${icon(l.ok ? "check" : "minus")}<span>${l.text}</span></li>`)}</ul>
    ${r.satiety != null && h`<p class="small muted">Günün tokluk puanı: ${r.satiety}/100 (${I.satietyLabel(r.satiety)})</p>`}
    <p class="notice">${r.note}</p></section>`;
}
function progressView() {
  const body = { ozet: summaryView, olcu: () => bodyView(state, measureKey), hedef: () => challengesView(state) }[progressTab]();
  return h`<div class="page"><h1>İlerleme</h1>${seg("ptab", [["ozet", "Özet"], ["olcu", "Beden"], ["hedef", "Meydan oku"]], progressTab)}${body}</div>`;
}

const aiNotice = () => h`<div class="notice stack"><p><b>Yapay zekâ kapalı.</b> Açmak için kendi API anahtarını ekle. Listeden ve barkodla öğün eklemek anahtarsız çalışır.</p><button class="btn citrus" data-nav="ayarlar" data-goto="ai-card">Anahtar ekle</button></div>`;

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
  return h`<div class="page"><h1>Ayarlar</h1>${!serverAi && aiCard(myAi)}
    <form class="card stack" data-form="targets"><h2>Günlük hedef</h2>
      <div class="two"><label>Kalori (kcal)<input name="kcal" inputmode="numeric" required value="${t.kcal}"></label>
        <label>Protein (g)<input name="protein" inputmode="numeric" required value="${t.protein}"></label></div>
      <p class="small muted">Yağ (${t.fat} g) ve karbonhidrat (${t.carbs} g) kalan kaloriden hesaplanır.</p>
      <p class="error" role="alert" hidden></p><button class="btn primary">Hedefi kaydet</button></form>
    <form class="card stack" data-form="layout" id="layout-card"><h2>Öğün düzeni</h2>
      <p class="small muted">Günde kaç ana ve ara öğün yediğini seç. Bugünkü öneriler ve haftalık plan bu sayıya göre hazırlanır.</p>
      ${layoutFields(state.layout)}<button class="btn primary">Kaydet</button></form>
    <form class="card stack" data-form="habits"><h2>Su, oruç ve hareket</h2>
      <div class="two"><label>Bardak (ml)<input name="cup" inputmode="numeric" required value="${state.cup}"></label>
        <label>Su hedefi (ml)<input name="waterGoal" inputmode="numeric" required value="${state.waterGoal}"></label></div>
      ${state.profile.pregnant ? h`<p class="small muted">Hamilelik ve emzirme döneminde oruç sayacı kapalıdır.</p>`
        : h`<label>Aralıklı oruç<select name="fastHours">${option(0, "Kapalı", state.fastHours)}${[12, 14, 16].map((v) => option(v, `${v} saat`, state.fastHours))}</select></label>
          <p class="small muted">Sayaç son öğününle başlar. Diyabetin, ilaç kullanımın veya yeme bozukluğu geçmişin varsa önce doktoruna danış.</p>`}
      <div class="check"><input type="checkbox" name="addBurn" id="burn" ${state.addBurn && "checked"}><label for="burn">Yaktığım kaloriyi günlük hedefe ekle</label></div>
      <p class="small muted">Hareket düzeyin zaten sporu kapsıyorsa kapalı bırak, yoksa iki kez sayılır. Açacaksan hareket düzeyini "Az" seç.</p>
      <div class="check"><input type="checkbox" name="netCarbs" id="net-carbs" ${state.netCarbs && "checked"}><label for="net-carbs">Net karbonhidratı göster (keto için)</label></div>
      <p class="error" role="alert" hidden></p><button class="btn primary">Kaydet</button></form>
    <form class="card stack" data-form="profile"><h2>Profil</h2>${profileFields(state.profile)}<button class="btn primary">Kaydet ve hedefi yeniden hesapla</button></form>
    ${remindersCard()}
    <section class="card stack"><h2>Verilerim</h2>
      <p class="small muted">Kayıtların yalnızca bu tarayıcıda durur. Tarayıcı verilerini silersen kaybolur, bu yüzden ara sıra yedek al.</p>
      <p class="small muted">Yapay zekâyı kullandığında fotoğrafın, yazdıkların ve günlük özetin Anthropic'e gönderilir. Sesle girişte konuşmanı tarayıcının kendi ses servisi yazıya çevirir. Barkod veya internette besin aradığında yalnızca barkod numarası ya da arama sözcüğün Open Food Facts'e gider.</p>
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
  stopCam();
  request = draft = null;
  sheet.innerHTML = "";
});

const sheetHead = (title) => h`<div class="row between"><h2 id="sheet-title">${title}</h2><button class="icon" data-act="close" aria-label="Kapat">${icon("close")}</button></div>`;
const draftError = () => draft.error && h`<p class="error" role="alert">${draft.error}</p>`;

function drawSheet() {
  const body = { input: inputStep, busy: busyStep, review: reviewStep, ideas: ideasStep, activity: activityStep, log: logStep }[draft.step];
  stopCam();
  sheet.innerHTML = h`<div class="sheet">${body()}</div>`;
  if (draft.step === "activity") drawBurn();
  if (draft.step === "review") drawSum();
  if (draft.step === "input" && draft.tab === "ara") drawFoods(draft.q ?? "");
}

const busyStep = () => h`${sheetHead(draft.busyTitle)}<div class="busy"><div class="spin"></div><p>${draft.busyText}</p><button class="btn" data-act="cancel">Vazgeç</button></div>`;

function inputStep() {
  const tab = (id, label) => h`<button data-tab="${id}" aria-pressed="${String(draft.tab === id)}">${label}</button>`;
  const body = draft.tab === "ara" ? listTab : draft.tab === "barkod" ? barcodeTab : !aiOn ? aiNotice : draft.tab === "foto" ? photoTab : describeTab;
  return h`${sheetHead("Öğün ekle")}<div class="seg">${tab("foto", "Fotoğraf")}${tab("anlat", "Anlat")}${tab("barkod", "Barkod")}${tab("ara", "Listeden")}</div>${draftError()}${body()}`;
}
const MAX_PHOTOS = 3;
const shots = (list, remove) => h`<div class="shots ${list.length === 1 && "one"}">${list.map((src, i) => h`<div><img src="data:image/jpeg;base64,${src}" alt="Öğün fotoğrafı ${i + 1}">
  ${remove && h`<button class="icon" data-rmphoto="${i}" aria-label="${i + 1}. fotoğrafı kaldır">${icon("close")}</button>`}</div>`)}</div>`;
function photoTab() {
  const { images = [], text } = draft;
  return h`${images.length > 0 && shots(images, true)}
    ${images.length < MAX_PHOTOS && h`<label class="pick ${images.length ? "btn" : "drop"}">${images.length ? "Başka açıdan fotoğraf ekle" : h`${icon("cam")}<span>Fotoğraf çek veya seç</span>`}<input type="file" accept="image/*" id="photo" multiple></label>`}
    <p class="small muted">${images.length ? `${images.length}/${MAX_PHOTOS} fotoğraf. ` : ""}Aynı tabağı farklı açılardan çekersen porsiyon daha iyi tahmin edilir.</p>
    <label>Not (isteğe bağlı)<input id="desc" maxlength="1500" placeholder="Örn. pilavı yarım yedim" value="${text}"></label>
    <button class="btn primary wide" data-act="analyze" ${!images.length && "disabled"}>Hesapla</button>`;
}
const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const describeTab = () => h`
  <label>Ne yedin?<textarea id="desc" maxlength="1500" placeholder="Örn. 2 haşlanmış yumurta, 1 dilim peynir, yarım simit ve çay">${draft.text}</textarea></label>
  <div class="row">${SR && h`<button class="btn row" data-act="mic">${icon("mic")}<span>Sesle anlat</span></button>`}<button class="btn primary grow" data-act="analyze">Hesapla</button></div>`;
const listTab = () => h`
  <label>Besin ara<input id="food-q" type="search" autocomplete="off" maxlength="80" placeholder="Örn. mercimek çorbası" value="${draft.q}"></label><div id="food-list" class="stack"></div>
  <button class="btn wide" data-act="blank">Kendi değerlerini gir</button>`;

const barcodeTab = () => h`
  <div class="scan" hidden><video id="cam" playsinline muted></video><i></i></div>
  <button class="btn primary wide" data-act="scan">Kamerayla tara</button>
  <form class="row end" data-form="barcode"><label class="grow">Barkod numarası<input name="code" inputmode="numeric" autocomplete="off" maxlength="14" required value="${draft.code}"></label><button class="btn">Bul</button></form>
  <p class="small muted">Ürün bilgileri gönüllülerin hazırladığı Open Food Facts'ten gelir. Ambalajdaki değerlerle karşılaştır.</p>`;

let cam = null;
function stopCam() {
  cam?.stream.getTracks().forEach((t) => t.stop());
  cam = null;
}
async function scan() {
  const mine = draft;
  const fails = (msg) => { if (draft === mine) { mine.error = msg; drawSheet(); } };
  if (!navigator.mediaDevices?.getUserMedia) return fails("Bu tarayıcı kamerayı açamıyor. Numarayı elle yaz.");
  let stream, read;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
    read = await (await lib("barcode")).createReader();
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop());
    return fails(e.name === "NotAllowedError" ? "Kamera izni verilmedi. Numarayı elle yazabilirsin." : stream ? e.message : "Kamera açılamadı. Numarayı elle yaz.");
  }
  const video = $("#cam");
  if (draft !== mine || !video || cam) return stream.getTracks().forEach((t) => t.stop());
  const me = (cam = { stream });
  video.srcObject = stream;
  video.parentElement.hidden = false;
  $("[data-act=scan]").hidden = true;
  await video.play().catch(() => {});
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  while (cam === me) {
    if (video.videoWidth) {
      // Yalnızca çerçevenin içini oku: hem hızlı hem yanlış okuma az.
      const w = video.videoWidth * 0.86, hh = video.videoHeight * 0.44;
      canvas.width = 800;
      canvas.height = Math.round((800 * hh) / w);
      ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - hh) / 2, w, hh, 0, 0, canvas.width, canvas.height);
      const code = await read(canvas).catch(() => null);
      if (cam !== me) return;
      if (code && validBarcode(code)) return lookUp(code);
    }
    await new Promise((ok) => setTimeout(ok, 150));
  }
}
function lookUp(code) {
  const d = draft;
  d.code = code;
  return withBusy("Ürün aranıyor", code, async (signal) => {
    let res;
    try {
      res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_tr,brands,serving_quantity,nutriments`, { signal });
    } catch (e) {
      if (e.name === "AbortError") throw e;
      throw new Error("Ürün veritabanına ulaşılamadı. İnternet bağlantını kontrol et.");
    }
    if (!res.ok && res.status !== 404) throw new Error("Ürün veritabanı şu an yanıt vermiyor. Biraz sonra dene.");
    const food = res.ok && fromProduct((await res.json()).product);
    if (!food) throw new Error("Ürün bulunamadı veya besin değerleri eksik. Listeden sekmesinde kendi değerlerini girebilirsin.");
    d.items.push(L.fromFood(food));
    Object.assign(d, { step: "review", note: "Miktarı yediğin kadar değiştir, değerler kendiliğinden güncellenir." });
  });
}

/** Geçmişteki tek kilo veya ölçü kaydını düzeltme. */
function logStep() {
  const m = metric(draft.key), today = L.dateKey();
  return h`${sheetHead(`${m.label} kaydı`)}<form class="stack" data-form="log" autocomplete="off"><div class="two">
      <label>${m.label} (${m.unit})<input name="v" inputmode="decimal" required value="${fmt(draft.v)}"></label>
      <label>Tarih<input type="date" name="date" required max="${today}" value="${draft.date}"></label></div>
    <p class="small muted">Bu, seçtiğin kaydı düzeltir. Yeni bir ölçüm için Beden ekranındaki formu kullan.</p>
    <p class="error" role="alert" hidden></p>
    <div class="row"><button type="button" class="btn danger" data-act="del-log">Sil</button><button class="btn primary grow">Kaydet</button></div></form>`;
}
function activityStep() {
  return h`${sheetHead("Hareket ekle")}<form class="stack" data-form="activity"><label>Ne yaptın?<select name="name">${ACTIVITIES.map((a) => option(a.name, a.name, draft.name))}</select></label>
    <label>Süre (dakika)<input name="min" inputmode="numeric" required value="30"></label><p class="num" id="burned"></p>
    <p class="small muted">Kilona göre ortalama bir tahmindir.</p><p class="error" role="alert" hidden></p><button class="btn primary">Kaydet</button></form>`;
}
const burnOf = (form) => burnedKcal(ACTIVITIES.find((a) => a.name === form.name.value).met, state.profile.weight, L.num(form.min.value));
function drawBurn() {
  const kcal = burnOf($("[data-form=activity]"));
  $("#burned").textContent = kcal > 0 ? `Yaklaşık ${n0(kcal)} kcal` : "";
}

/** Geçmişte elle, barkodla veya yapay zekâyla girilmiş, listede olmayan besinler. */
function ownFoods() {
  const known = new Set(FOODS.map((f) => f.name)), own = new Map();
  for (const m of state.meals) for (const i of m.items) if (!known.has(i.name)) own.set(i.name, i);
  return [...own.values()].reverse();
}

function recentMeals() {
  const seen = new Set();
  return state.meals.toReversed().filter((m) => {
    const key = m.items.map((i) => i.name + i.grams).join();
    return !seen.has(key) && seen.add(key);
  }).slice(0, 4);
}
const fullness = (items) => { const v = I.satiety(items); return v == null ? "" : `, tokluk ${v}`; };
const foodRow = (f, attr) => h`<li><button ${new Html(attr)}><span>${f.name}<br><span class="small muted">${f.unit}, ${n0(f.portion)} g${fullness(L.fromFood(f))}</span></span><span class="num muted nowrap">${n0((f.kcal * f.portion) / 100)} kcal</span></button></li>`;
function drawFoods(q) {
  const recents = q || draft.items.length ? [] : recentMeals(), favs = q ? [] : state.favorites;
  const foods = L.searchFoods(FOODS, q).slice(0, q ? 30 : 12);
  const mine = q ? L.searchFoods(state.customFoods, q).slice(0, 8) : [];
  const own = q ? L.searchFoods(ownFoods(), q).filter((f) => !mine.some((m) => m.name === f.name)).slice(0, 8) : [];
  const web = draft.web?.q === q.trim() ? draft.web : null, term = q.trim();
  $("#food-list").innerHTML = h`
    ${favs.length > 0 && h`<h3>Favorilerin</h3><ul class="foods">${favs.map((f, i) => h`<li><button data-favo="${i}">
      <span class="grow"><span class="clip">${f.name}</span><span class="small muted clip">${f.items.map((x) => x.name).join(", ")}</span></span><span class="num muted nowrap">${n0(L.sumItems(f.items).kcal)} kcal</span></button></li>`)}</ul>${!recents.length && h`<h3>Besinler</h3>`}`}
    ${recents.length > 0 && h`<h3>Son öğünlerin</h3><ul class="foods">${recents.map((m) => h`<li><button data-again="${m.id}">
      <span class="clip">${m.items.map((i) => i.name).join(", ")}</span><span class="num muted nowrap">${n0(L.sumItems(m.items).kcal)} kcal</span></button></li>`)}</ul><h3>Besinler</h3>`}
    ${mine.length > 0 && h`<h3>Listene eklediklerin</h3><ul class="foods">${mine.map((f) => foodRow(f, `data-cfood="${state.customFoods.indexOf(f)}"`))}</ul>`}
    ${own.length > 0 && h`<h3>Daha önce eklediklerin</h3><ul class="foods">${own.map((f) => h`<li><button data-own="${f.name}"><span>${f.name}<br><span class="small muted">${n0(f.grams)} g</span></span><span class="num muted nowrap">${n0(f.kcal)} kcal</span></button></li>`)}</ul>`}
    ${foods.length > 0 && h`${(mine.length > 0 || own.length > 0) && h`<h3>Besinler</h3>`}<ul class="foods">${foods.map((f) => foodRow(f, `data-food="${FOODS.indexOf(f)}"`))}</ul>`}
    ${term.length >= 2 && !foods.length && !mine.length && !own.length && !web && h`<p class="muted">Listede "${term}" yok. İnternette arayabilirsin.</p>`}
    ${web?.list && h`<h3>İnternetten bulunanlar</h3>${web.list.length
      ? h`<p class="small muted">Open Food Facts kullanıcılarının girdiği paket bilgileri. Dokunduğun ürün listene kalıcı eklenir.</p>
        <ul class="foods">${web.list.map((f, i) => h`<li><button data-web="${i}"><span>${f.name}<br><span class="small muted">100 g: ${n0(f.kcal)} kcal, ${fmt(f.protein)} g protein</span></span><span class="num muted nowrap">${n0((f.kcal * f.portion) / 100)} kcal<br><span class="small">${n0(f.portion)} g</span></span></button></li>`)}</ul>`
      : h`<p class="muted">İnternette de besin değeri olan bir sonuç çıkmadı.${aiOn ? " Yapay zekâya hesaplatabilir" : ""} ya da kendi değerlerini girebilirsin.</p>`}`}
    ${web?.error && h`<p class="error">${web.error}</p>`}
    ${term.length >= 2 && h`<div class="row wrap">${!web?.list && h`<button class="btn ${!foods.length && !mine.length && "primary"}" data-act="web-search" ${web?.loading && "disabled"}>${web?.loading ? "Aranıyor…" : `"${term}" için internette ara`}</button>`}
      ${aiOn && h`<button class="btn" data-act="ai-food">Yapay zekâya hesaplat</button>`}</div>`}`;
}

/** Open Food Facts metin araması; yalnızca arama sözcükleri gönderilir. */
async function webSearch() {
  const q = (draft.q ?? "").trim(), mine = draft;
  if (q.length < 2) return;
  mine.web = { q, loading: true };
  drawFoods(mine.q);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&langs=tr&page_size=24&fields=code,product_name,product_name_tr,brands,nutriments,serving_quantity`;
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(res.status === 429 ? "Çok sık arandı. Bir dakika sonra yeniden dene." : "Ürün veritabanı şu an yanıt vermiyor. Biraz sonra dene.");
    const seen = new Set(), list = [];
    for (const p of (await res.json()).hits ?? []) {
      const f = fromProduct(p);
      if (!f || f.kcal > 900 || seen.has(L.fold(f.name))) continue;
      seen.add(L.fold(f.name));
      list.push({ ...f, unit: f.portion === 100 ? "100 g" : "1 porsiyon" });
    }
    mine.web = { q, list: list.slice(0, 12) };
  } catch (e) {
    mine.web = { q, error: e.name === "AbortError" ? "Arama çok uzun sürdü. İnternet bağlantını kontrol et." : e.message === "Failed to fetch" ? "Ürün veritabanına ulaşılamadı. İnternet bağlantını kontrol et." : e.message };
  } finally {
    clearTimeout(timer);
  }
  if (draft === mine && $("#food-list")) drawFoods(mine.q);
}
/** İnternetten seçilen ürünü kalıcı listeye ekler (aynı adlı varsa günceller). */
function keepFood(f) {
  const food = { name: f.name, portion: f.portion, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber ?? 0, unit: f.unit };
  state.customFoods = [food, ...state.customFoods.filter((x) => L.fold(x.name) !== L.fold(f.name))].slice(0, 300);
  save();
  return food;
}

const CONFIDENCE = { dusuk: "Bu tahmin belirsiz, miktarları kontrol et.", orta: "Miktarları kontrol etmeni öneririz." };
const COLUMNS = [["grams", "Gram"], ["kcal", "kcal"], ["protein", "Protein"], ["carbs", "Karb."], ["fat", "Yağ"]];
function reviewStep() {
  const d = draft, warn = CONFIDENCE[d.confidence];
  return h`${sheetHead(d.id ? "Öğünü düzenle" : "Kontrol et ve kaydet")}
    ${d.images?.length > 1 ? shots(d.images) : d.image && h`<img class="photo" src="data:image/jpeg;base64,${d.image}" alt="Öğün fotoğrafı">`}
    ${draftError()}
    ${(d.note || warn) && h`<p class="notice">${warn} ${d.note}</p>`}
    <label>Öğün adı<input data-d="name" maxlength="80" value="${d.name}"></label>
    <div class="two"><label>Gün<input type="date" data-d="date" max="${L.dateKey()}" value="${d.date}"></label><label>Saat<input type="time" data-d="time" value="${d.time}"></label></div>
    ${d.items.map((it, i) => h`<div class="item" data-i="${i}">
      <div class="row"><input class="name grow" data-k="name" aria-label="Besin adı" maxlength="120" placeholder="Besin adı" value="${it.name}"><button class="icon" data-rm="${i}" aria-label="${it.name || "Besin"}: sil">${icon("close")}</button></div>
      <div class="five">${COLUMNS.map(([k, l]) => h`<label>${l}<input data-k="${k}" inputmode="decimal" value="${fmt(it[k])}"></label>`)}</div></div>`)}
    <button class="btn" data-act="more">Besin ekle</button>
    <fieldset class="feel"><legend>Yemeden önce ne kadar açtın?</legend><div class="chips">${I.FEEL.before.map(([v, l]) => feelChip("before", v, l))}</div></fieldset>
    <fieldset class="feel"><legend>Yedikten sonra nasıl hissettin?</legend><div class="chips">${I.FEEL.after.map(([v, l]) => feelChip("after", v, l))}</div></fieldset>
    <button class="btn" data-act="fav" aria-pressed="${String(favOn())}">${favOn() ? "Favorilerde" : "Favorilere ekle"}</button>
    ${aiOn && d.source === "ai" && d.items.length > 0 && h`<div class="row end"><label class="grow">Yanlış mı? Düzeltmeni yaz<input id="fix" maxlength="500" placeholder="Örn. pilav değil, bulgur"></label><button class="btn" data-act="fix">Düzelt</button></div>`}
    <div class="total"><p class="row between num"><b id="sum-k"></b><span class="small muted" id="sum-m"></span></p>
      <p class="small muted" id="sum-s"></p>
      <div class="row">${d.id && h`<button class="btn danger" data-act="delete">Sil</button>`}<button class="btn primary grow" data-act="save" ${!d.items.length && "disabled"}>Kaydet</button></div></div>`;
}
const favOn = () => draft.fav ?? (draft.items.length > 0 && I.isFav(state.favorites, draft.items));
const feelChip = (when, v, label) => h`<button type="button" data-feel="${when}:${v}" aria-pressed="${String(draft.feel?.[when] === v)}">${label}</button>`;
function drawSum() {
  const s = L.sumItems(draft.items), full = I.satiety(draft.items);
  $("#sum-s").textContent = full == null ? "" : `Tokluk puanı ${full}/100, ${I.satietyLabel(full)}`;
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
      <div class="row wrap"><button class="btn" data-idea="${i}">Öğün olarak ekle</button><button class="btn" data-act="idea-shop" data-i="${i}">Malzemeleri listeye ekle</button></div></article>`)}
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
    const clean = d.items.map(({ name, grams, kcal, protein, carbs, fat, fiber = 0 }) => ({ name, grams, kcal, protein, carbs, fat, fiber }));
    const images = (correction || d.tab === "foto") && d.images?.length ? d.images : undefined;
    // Fotoğrafın aslı saklanmadığı için eski kayıtlarda besin adları açıklama yerine geçer.
    const text = d.text || (images ? "" : clean.map((i) => `${i.name} ${i.grams} g`).join(", ").slice(0, 1500));
    const r = await callAi("analyze", { images, text, ...(correction && { correction, previous: clean }) }, signal);
    if (!r.is_food || !r.items.length) throw new Error("Burada yiyecek bulunamadı. Başka bir fotoğraf dene ya da ne yediğini yaz.");
    if (!images && !d.items.length) d.image = d.thumb = d.images = undefined;
    Object.assign(d, { items: correction ? r.items : [...d.items, ...r.items], note: r.note, confidence: r.confidence, source: "ai", step: "review" });
    if (d.autoName) d.name = r.meal_name;
  });
}

async function loadPhoto(files) {
  const mine = draft;
  try {
    for (const file of [...files].slice(0, MAX_PHOTOS - (mine.images?.length ?? 0))) await addPhoto(mine, file);
    mine.error = null;
  } catch {
    mine.error = "Bu dosya açılamadı. JPG veya PNG bir fotoğraf seç.";
  }
  if (draft === mine) drawSheet();
}
/** Fotoğrafı küçültüp taslağa ekler; ilki öğünün küçük resmi olur. */
async function addPhoto(mine, file) {
  const bmp = await createImageBitmap(file);
  const shrink = (size, quality) => {
    const f = Math.min(1, size / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * f));
    c.height = Math.max(1, Math.round(bmp.height * f));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", quality);
  };
  // Birden çok fotoğrafta istek büyümesin diye boyut biraz küçülür.
  mine.images = [...(mine.images ?? []), shrink(1200, 0.82).split(",")[1]];
  mine.thumbs = [...(mine.thumbs ?? []), shrink(140, 0.7)];
  Object.assign(mine, { image: mine.images[0], thumb: mine.thumbs[0] });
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
  if (d.feel?.before || d.feel?.after) meal.feel = d.feel;
  if (d.fav !== undefined && d.fav !== I.isFav(state.favorites, items)) state.favorites = I.toggleFav(state.favorites, meal);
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
  const p = state.profile, today = L.dateKey(), t = dayTargets(today), s = L.dayTotals(state.meals, today);
  const moves = state.activities.filter((a) => a.date === today).map((a) => `${a.name} ${a.min} dk`);
  const line = (v) => `${n0(v.kcal)} kcal, protein ${n0(v.protein)} g, karbonhidrat ${n0(v.carbs)} g, yağ ${n0(v.fat)} g`;
  const left = Object.fromEntries(["kcal", "protein", "carbs", "fat"].map((k) => [k, t[k] - s[k]]));
  const meals = state.meals.filter((m) => m.date === today).map((m) =>
    `- ${m.time} ${m.name} (${n0(L.sumItems(m.items).kcal)} kcal): ${m.items.map((i) => `${i.name} ${n0(i.grams)} g`).join(", ")}`.slice(0, 350));
  const week = Array.from({ length: 6 }, (_, i) => L.shiftDay(today, -1 - i))
    .map((d) => [d, L.dayTotals(state.meals, d)]).filter(([, v]) => v.kcal)
    .map(([d, v]) => `${d}: ${n0(v.kcal)} kcal, ${n0(v.protein)} g protein`);
  return [
    `Şu an: ${today} ${clock()}`,
    `Profil: ${p.sex === "kadin" ? "kadın" : "erkek"}, ${p.age} yaş, ${p.height} cm, ${p.weight} kg, hedef: ${PLAN_TEXT[L.goalOf(p)]}${p.targetWeight && !p.pregnant ? `, hedef kilo ${fmt(p.targetWeight)} kg` : ""}${p.pregnant ? ", hamile veya emziriyor" : ""}`,
    `Alerjiler: ${p.allergies || "yok"}. Beslenme tercihi: ${p.diet || "yok"}. Öğün düzeni: günde ${state.layout.main} ana, ${state.layout.snack} ara öğün`,
    `Günlük hedef: ${line(t)}`,
    `Bugün yenen: ${line(s)}`,
    `Kalan: ${line(left)}`,
    `Su: ${state.water[today] ?? 0} / ${state.waterGoal} ml. Lif: ${n0(s.fiber)} / ${L.fiberGoal(t.kcal)} g. Hareket: ${moves.join(", ") || "kayıt yok"}`,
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
    await callAi("coach", { context: context(), messages: history }, mine.ctl.signal, (t) => { bubble.textContent = reply += t; show(); });
    if (!reply) throw new Error("Yanıt gelmedi. Tekrar sor.");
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
const pantryRecipe = (name) => fromPantry({ pantry: state.pantry, profile: state.profile, targets: state.targets, limit: 99 }).find((m) => m.name === name);
function setWater(delta) {
  state.water[date] = Math.max(0, (state.water[date] ?? 0) + delta);
  save();
  render();
}
function download(text, type, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
const ACTS = {
  prev() { date = L.shiftDay(date, -1); render(); },
  next() { if (date < L.dateKey()) date = L.shiftDay(date, 1); render(); },
  "water+": () => setWater(state.cup),
  "water-": () => setWater(-state.cup),
  "more-picks"() { ideaPage++; render(); },
  suggest() { draft = { step: "ideas", pantry: state.pantry.join(", ") }; drawSheet(); sheet.showModal(); },
  "idea-shop"(b) {
    state.shopExtra = addToList(state.shopExtra, draft.ideas[b.dataset.i].ingredients.map((x) => x.slice(0, 60)));
    save();
    toast("Malzemeler alışveriş listesine eklendi.");
  },
  "pantry-add"(b) { state.pantry = addPantry(state.pantry, b.dataset.name); save(); render(); },
  "pantry-rm"(b) { state.pantry = state.pantry.filter((x) => x !== b.dataset.name); save(); render(); },
  "pantry-clear"() {
    const old = state.pantry;
    state.pantry = [];
    save();
    render();
    toast("Malzemeler temizlendi.", () => { state.pantry = old; save(); render(); });
  },
  "pantry-eat"(b) {
    const m = pantryRecipe(b.dataset.name);
    if (!m) return;
    const time = clock();
    draft = { step: "review", text: "", date: L.dateKey(), time, name: m.name, items: structuredClone(m.items) };
    drawSheet();
    sheet.showModal();
  },
  "pantry-shop"(b) {
    const m = pantryRecipe(b.dataset.name);
    if (!m) return;
    state.shopExtra = addToList(state.shopExtra, m.missing);
    save();
    render();
    toast(`${m.missing.join(", ")} listeye eklendi.`);
  },
  "shop-rm"(b) {
    const name = b.dataset.name;
    state.shopExtra = state.shopExtra.filter((x) => x !== name);
    state.shopped = state.shopped.filter((x) => x !== name);
    save();
    render();
  },
  "shop-clean"() {
    const n = state.shopExtra.filter((x) => state.shopped.includes(x)).length;
    state.shopExtra = state.shopExtra.filter((x) => !state.shopped.includes(x));
    save();
    render();
    toast(`${n} ürün listeden silindi.`);
  },
  "get-ideas"() {
    const d = draft;
    d.pantry = $("#pantry").value;
    withBusy("Fikirler hazırlanıyor", "Kalan hedefine uygun öğünler aranıyor.", async (signal) => {
      d.ideas = (await callAi("suggest", { context: context(), pantry: d.pantry }, signal)).ideas;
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
  more() { Object.assign(draft, { step: "input", tab: "ara", text: "", image: undefined, images: undefined, error: null }); drawSheet(); },
  fav(b) {
    draft.fav = !favOn();
    b.setAttribute("aria-pressed", String(draft.fav));
    b.textContent = draft.fav ? "Favorilerde" : "Favorilere ekle";
  },
  "close-day"() {
    state.closed = { ...state.closed, [date]: true };
    save();
    render();
    $("#day-close")?.scrollIntoView({ block: "start" });
  },
  "reopen-day"() {
    const { [date]: _, ...rest } = state.closed;
    state.closed = rest;
    save();
    render();
  },
  "web-search": webSearch,
  "ai-food"() {
    const q = (draft.q ?? "").trim();
    if (!q) return;
    Object.assign(draft, { tab: "anlat", text: q.includes(" g") || /\d/.test(q) ? q : `1 porsiyon ${q}` });
    analyze();
  },
  blank() { draft.items.push({ name: "", grams: 100, kcal: 0, protein: 0, carbs: 0, fat: 0 }); draft.step = "review"; drawSheet(); },
  save: saveMeal,
  delete() { deleteMeal(draft.id); },
  scan,
  "add-activity"() { draft = { step: "activity", name: state.activities.at(-1)?.name }; drawSheet(); sheet.showModal(); },
  "weight-history"() { progressTab = "olcu"; measureKey = "kilo"; render(); $("#body-history").scrollIntoView(); },
  "del-log"() {
    const { weights, measures } = state, { key, i } = draft;
    setBody(removeBody(state, key, i));
    sheet.close();
    render();
    toast("Kayıt silindi.", () => { setBody({ weights, measures }); render(); });
  },
  "del-activity"(b) {
    const old = state.activities;
    state.activities = old.filter((a) => a.id !== b.dataset.id);
    save();
    render();
    toast("Hareket silindi.", () => { state.activities = old; save(); render(); });
  },
  "plan-eat"(b) {
    const slot = planSlots(state.plan).find((x) => x.id === b.dataset.slot), { name, items } = state.plan.days[planDay].meals[slot.id], now = clock();
    draft = { step: "review", text: "", date: L.dateKey(), time: slot.time < now ? slot.time : now, name, items: structuredClone(items) };
    drawSheet();
    sheet.showModal();
  },
  "plan-swap"(b) {
    state.plan = swapMeal({ profile: state.profile, targets: state.targets, plan: state.plan, day: planDay, slotId: b.dataset.slot, seed: Date.now() });
    save();
    render();
  },
  async "share-list"() {
    const text = shoppingText(state);
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast("Liste kopyalandı."); }
    } catch (e) {
      if (e.name !== "AbortError") toast("Liste paylaşılamadı.");
    }
  },
  "ch-start"(b) { state.challenges[b.dataset.id] = { start: L.dateKey(), marks: [] }; save(); render(); },
  "ch-stop"(b) {
    const { id } = b.dataset, old = state.challenges[id];
    delete state.challenges[id];
    save();
    render();
    toast("Meydan okuma kaldırıldı.", () => { state.challenges[id] = old; save(); render(); });
  },
  "ch-mark"(b) {
    const run = state.challenges[b.dataset.id], today = L.dateKey();
    run.marks = run.marks.includes(today) ? run.marks.filter((d) => d !== today) : [...run.marks, today];
    save();
    render();
  },
  "ai-remove"() { localStorage.removeItem(AI_KEY); myAi = null; refreshAi(); render(); toast("Anahtar bu cihazdan silindi."); },
  "clear-chat"() {
    const old = state.chat;
    state.chat = [];
    save();
    render();
    toast("Sohbet temizlendi.", () => { state.chat = old; save(); render(); });
  },
  export() { download(JSON.stringify(state), "application/json", `fitbetter-yedek-${L.dateKey()}.json`); },
  import() { $("#import-file").click(); },
  wipe() {
    if (!confirm("Tüm öğünler, ölçüler, ayarlar ve kayıtlı API anahtarı kalıcı olarak silinsin mi?")) return;
    pending?.ctl.abort();
    localStorage.removeItem(KEY);
    localStorage.removeItem(AI_KEY);
    myAi = null;
    refreshAi();
    state = empty();
    view = "bugun";
    render();
  },
};

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { nav, act, edit, tab, food, again, rm, ask: question, idea, pick, own, goto, ptab, range: days, day: dayIndex, pview, water, glass, web, cfood, log, favo, feel, rmphoto, sgoal } = b.dataset;
  if (pview) planTab = pview;
  if (nav === "ekle") openAdd();
  else if (nav) {
    if (sheet.open) sheet.close();
    view = nav;
    if (nav === "bugun") date = L.dateKey();
    if (nav === "plan") planDay = Math.max(0, state.plan?.days.findIndex((d) => d.date === L.dateKey()) ?? 0);
    render();
    if (goto) $(`#${goto}`)?.scrollIntoView();
    else scrollTo(0, 0);
    $("#view").focus({ preventScroll: true });
  } else if (act) ACTS[act](b);
  else if (edit) openEdit(edit);
  else if (tab) { recog?.abort(); Object.assign(draft, { tab, error: null }); drawSheet(); }
  else if (food) { draft.items.push(L.fromFood(FOODS[food])); draft.step = "review"; drawSheet(); }
  else if (cfood) { draft.items.push(L.fromFood(state.customFoods[cfood])); draft.step = "review"; drawSheet(); }
  else if (web) {
    draft.items.push(L.fromFood(keepFood(draft.web.list[web])));
    Object.assign(draft, { step: "review", note: "Listene eklendi; bir dahaki sefere aramada doğrudan çıkar. Miktarı yediğin kadar değiştir." });
    drawSheet();
  }
  else if (again) { Object.assign(draft, { items: structuredClone(state.meals.find((m) => m.id === again).items), step: "review" }); drawSheet(); }
  else if (rm) { draft.items.splice(rm, 1); drawSheet(); }
  else if (favo) {
    const f = state.favorites[favo];
    draft.items.push(...structuredClone(f.items));
    if (draft.autoName) Object.assign(draft, { name: f.name, autoName: false });
    draft.step = "review";
    drawSheet();
  }
  else if (feel) {
    const [when, v] = feel.split(":");
    draft.feel = { ...draft.feel, [when]: draft.feel?.[when] === v ? undefined : v };
    for (const x of $$(`[data-feel^="${when}:"]`, sheet)) x.setAttribute("aria-pressed", String(x.dataset.feel === `${when}:${draft.feel[when]}`));
  }
  else if (rmphoto) {
    draft.images.splice(+rmphoto, 1);
    draft.thumbs?.splice(+rmphoto, 1);
    Object.assign(draft, { image: draft.images[0], thumb: draft.thumbs?.[0] });
    drawSheet();
  }
  else if (sgoal) { state.streakGoal = +sgoal; save(); render(); }
  else if (question) ask(question);
  else if (own) { draft.items.push(structuredClone(ownFoods().find((f) => f.name === own))); draft.step = "review"; drawSheet(); }
  else if (ptab) { progressTab = ptab; render(); }
  else if (log) {
    const { i, v, date: d } = history(state, measureKey).find((x) => x.i === +log);
    draft = { step: "log", key: measureKey, i, v, date: d };
    drawSheet();
    sheet.showModal();
  }
  else if (pview) { render(); scrollTo(0, 0); }
  else if (water) setWater(+water);
  else if (glass) {
    const i = +glass, cur = state.water[date] ?? 0;
    setWater((cur >= (i + 1) * state.cup ? i * state.cup : (i + 1) * state.cup) - cur);
  }
  else if (days) { range = +days; render(); }
  else if (dayIndex) { planDay = +dayIndex; render(); }
  else if (pick) {
    const { name, items, time } = picks[pick];
    draft = { step: "review", text: "", time, date: L.dateKey(), name, items: structuredClone(items) };
    drawSheet();
    sheet.showModal();
  }
  else if (idea) {
    const { title: name, grams, kcal, protein, carbs, fat, fiber } = draft.ideas[idea], time = clock();
    draft = { step: "review", text: "", time, date: L.dateKey(), name: mealName(time), items: [{ name, grams, kcal, protein, carbs, fat, fiber }] };
    drawSheet();
  }
});

sheet.addEventListener("input", (e) => {
  const t = e.target, { d, k } = t.dataset;
  if (draft.step === "activity") return drawBurn();
  if (t.id === "food-q") { draft.q = t.value; return drawFoods(t.value); }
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
  if (t.id === "photo" && t.files.length) return loadPhoto(t.files);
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
/** Yedekteki isteğe bağlı bölümleri denetler; bozuk olanı boş başlatır. */
function cleanExtras(b) {
  const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d), list = (v, ok) => (Array.isArray(v) ? v.filter(ok) : []);
  const planOk = Array.isArray(b.plan?.days) && b.plan.days.length === 7
    && b.plan.days.every((d) => isDay(d.date) && (Array.isArray(b.plan.slots) ? b.plan.slots : planSlots(b.plan)).every(({ id }) => d.meals?.[id] === null || Array.isArray(d.meals?.[id]?.items)));
  return {
    activities: list(b.activities, (a) => isDay(a.date) && a.min > 0 && Number.isFinite(a.kcal)),
    measures: cleanMeasures(b.measures),
    challenges: Object.fromEntries(Object.entries(b.challenges ?? {}).filter(([, c]) => isDay(c?.start) && Array.isArray(c.marks))),
    customFoods: list(b.customFoods, (f) => typeof f?.name === "string" && f.portion > 0 && ["kcal", "protein", "carbs", "fat"].every((k) => Number.isFinite(f[k]))),
    plan: planOk ? b.plan : null, shopped: list(b.shopped, (x) => typeof x === "string"),
    favorites: list(b.favorites, (f) => typeof f?.name === "string" && Array.isArray(f.items) && f.items.every((i) => typeof i?.name === "string" && Number.isFinite(i.kcal))).slice(0, 30),
    closed: Object.fromEntries(Object.entries(b.closed ?? {}).filter(([d, v]) => isDay(d) && v === true)),
    streakGoal: I.STREAK_GOALS.includes(b.streakGoal) ? b.streakGoal : 7, netCarbs: b.netCarbs === true,
    layout: validLayout(b.layout), pantry: list(b.pantry, (x) => typeof x === "string").slice(0, 60), shopExtra: list(b.shopExtra, (x) => typeof x === "string"), chat: list(b.chat, (m) => typeof m.content === "string"),
  };
}
$("#view").addEventListener("change", async (e) => {
  const input = e.target;
  if (input.id === "measure-key") { measureKey = input.value; return render(); }
  if (input.dataset.shop) {
    const name = input.dataset.shop;
    state.shopped = input.checked ? [...state.shopped, name] : state.shopped.filter((x) => x !== name);
    save();
    // Elle eklenenler işaretlenince "Alınanları sil" düğmesi görünsün.
    if (state.shopExtra.includes(name)) { render(); $(`[data-shop="${CSS.escape(name)}"]`)?.focus(); }
    return;
  }
  if (input.id !== "import-file" || !input.files[0]) return;
  const data = await input.files[0].text().then(JSON.parse).catch(() => null);
  input.value = "";
  if (!validBackup(data)) return toast("Bu dosya geçerli bir FitBetter yedeği değil.");
  if (!confirm("Bu cihazdaki kayıtlar yedektekilerle değiştirilsin mi?")) return;
  state = { ...empty(), ...data, ...cleanExtras(data) };
  save();
  render();
  toast("Yedek yüklendi.");
});

/** Kilo ve ölçü geçmişini kaydeder. Profil kilosu ve kalori hedefi her zaman en yeni kilo kaydına uyar. */
function setBody(next) {
  Object.assign(state, next);
  const kg = history(state, "kilo").at(-1)?.v;
  if (kg && kg !== state.profile.weight) {
    state.profile.weight = kg;
    // Elle kalori belirlenmediyse hedef, yeni kiloya göre güncellenir.
    if (!state.targets.manual) state.targets = L.computeTargets(state.profile);
  }
  save();
}
const goalNote = (before) => (state.targets.kcal === before ? "" : ` Yeni günlük hedefin ${n0(state.targets.kcal)} kcal.`);
/** Formdaki tarihi denetler; geçersizse null. */
const pastDay = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) && v >= "2000-01-01" && v <= L.dateKey() ? v : null);
function applyProfile(form) {
  const p = readProfile(form);
  if (!p) return;
  const old = state.profile, weightChanged = p.weight !== old?.weight;
  p.startWeight = old?.targetWeight === p.targetWeight ? old.startWeight : p.weight;
  state.profile = p;
  ideaPage = 0;
  state.targets = L.computeTargets(p);
  if (weightChanged) setBody(addBody(state, { kilo: p.weight }, L.dateKey(), clock()));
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
    Object.assign(state, { cup, waterGoal, fastHours: Number(form.fastHours?.value ?? 0), addBurn: form.addBurn.checked, netCarbs: form.netCarbs.checked });
    save();
    render();
    toast("Kaydedildi.");
  },
  weight(form) {
    const kg = L.num(form.kg.value);
    if (!(kg >= 30 && kg <= 300)) return toast("Kiloyu 30-300 kg arasında gir.");
    const before = state.targets.kcal;
    setBody(addBody(state, { kilo: Math.round(kg * 10) / 10 }, L.dateKey(), clock()));
    render();
    toast(`Kilo kaydedildi.${goalNote(before)}`);
  },
  chat(form) { ask(form.q.value); },
  layout(form) {
    state.layout = validLayout({ main: form.main.value, snack: form.snack.value });
    ideaPage = 0;
    save();
    render();
    toast(`Günde ${state.layout.main} ana${state.layout.snack ? `, ${state.layout.snack} ara` : ""} öğün için öneri yapılacak.`);
  },
  pantry(form) {
    state.pantry = addPantry(state.pantry, form.item.value);
    save();
    render();
    $("[data-form=pantry] input")?.focus();
  },
  "shop-add"(form) {
    state.shopExtra = addToList(state.shopExtra, form.item.value.split(/[,;\n]/).map((x) => x.trim().slice(0, 60)).filter(Boolean));
    save();
    render();
    $("[data-form=shop-add] input")?.focus();
  },
  plan(form) {
    const start = L.dateKey();
    state.layout = validLayout({ main: form.main.value, snack: form.snack.value });
    state.plan = makePlan({ profile: state.profile, targets: state.targets, style: form.style.value, start, seed: Date.now(), layout: state.layout });
    state.shopped = [];
    planDay = 0;
    save();
    render();
    toast("Yedi günlük plan hazır.");
  },
  activity(form) {
    const min = Math.round(L.num(form.min.value));
    if (!(min >= 1 && min <= 600)) return showError(form, "Süreyi 1-600 dakika arasında gir.");
    state.activities.push({ id: uid(), date, name: form.name.value, min, kcal: burnOf(form) });
    save();
    sheet.close();
    render();
    toast("Hareket kaydedildi.");
  },
  barcode(form) {
    const code = form.code.value.replace(/\D/g, "");
    if (!validBarcode(code)) { draft.code = code; return fail("Bu numara geçerli bir barkod değil. Rakamları kontrol et."); }
    lookUp(code);
  },
  body(form) {
    const values = {}, d = pastDay(form.date.value), before = state.targets.kcal;
    for (const { id, label, unit, min, max } of METRICS) {
      if (!form[id].value.trim()) continue;
      const v = Math.round(L.num(form[id].value) * 10) / 10;
      if (!(v >= min && v <= max)) return showError(form, `${label}: ${min}-${max} ${unit} arasında gir.`);
      values[id] = v;
    }
    const ids = Object.keys(values);
    if (!ids.length) return showError(form, "En az bir değer gir.");
    if (!d) return showError(form, "Bugün veya geçmiş bir tarih seç.");
    setBody(addBody(state, values, d, d === L.dateKey() ? clock() : undefined));
    if (!ids.includes(measureKey)) measureKey = ids[0];
    render();
    toast(`Geçmişe eklendi.${goalNote(before)}`);
  },
  log(form) {
    const { key, i } = draft, { label, unit, min, max } = metric(key), v = Math.round(L.num(form.v.value) * 10) / 10, d = pastDay(form.date.value), before = state.targets.kcal;
    if (!(v >= min && v <= max)) return showError(form, `${label}: ${min}-${max} ${unit} arasında gir.`);
    if (!d) return showError(form, "Bugün veya geçmiş bir tarih seç.");
    setBody(editBody(state, key, i, v, d));
    sheet.close();
    render();
    toast(`Kayıt düzeltildi.${goalNote(before)}`);
  },
  async ai(form) {
    const next = { key: form.key.value.trim() || myAi?.key, model: form.model.value }, btn = $(".primary", form);
    if (!/^sk-ant-/.test(next.key ?? "") || next.key.startsWith("sk-ant-admin")) return showError(form, "Anahtar sk-ant- ile başlamalı. Yönetici (admin) anahtarı kullanma.");
    btn.disabled = true;
    btn.textContent = "Deneniyor";
    try {
      await (await lib("browser-ai")).connect(next).test();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = "Dene ve kaydet";
      return showError(form, e.message);
    }
    myAi = next;
    localStorage.setItem(AI_KEY, JSON.stringify(myAi));
    refreshAi();
    render();
    toast("Yapay zekâ açıldı.");
  },
  reminders(form) {
    const on = [...new FormData(form).getAll("on")];
    if (!on.length) return showError(form, "En az bir hatırlatıcı seç.");
    const times = REMINDERS.filter(([id]) => on.includes(id)).map(([id, title]) => ({ title: `FitBetter: ${title}`, time: form[`t-${id}`].value }));
    download(remindersIcs(times, L.dateKey()), "text/calendar", "fitbetter-hatirlatici.ics");
  },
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
  serverAi = s.ai;
  refreshAi();
  if (state.profile && !sheet.open) render();
}).catch(() => {});
navigator.serviceWorker?.register("sw.js").catch(() => {});
