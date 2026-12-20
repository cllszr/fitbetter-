// Plan, hareket, ölçü, meydan okuma ve bağlantı ekranları. Yalnızca HTML üretir; olaylar app.js'te.
import * as L from "./logic.js";
import { HOW } from "./recipes.js";
import { CHALLENGES, PLAN_SLOTS, STYLES, challengeProgress, dayBurn, planTotals, shoppingList } from "./plan.js";
import { lineChart } from "./charts.js";
import { bar, day, fmt, h, icon, n0, option } from "./ui.js";

const itemText = (items) => items.map((i) => `${i.name.split(",")[0]} ${n0(i.grams)} g`).join(", ");

/** Alışverişte pişirme şekli gerekmez: "Tavuk göğsü, ızgara" -> "Tavuk göğsü". */
const shopName = (n) => n.replace(/, (ızgara|haşlanmış|fırın|kuru|süzülmüş|yağsız)$/, "");

/* ---------- Plan ---------- */
export function planView(state, dayIndex) {
  const { plan, targets } = state, today = L.dateKey();
  const styles = h`<label class="grow">Plan türü<select name="style">${Object.entries(STYLES).map(([id, s]) => option(id, s.label, plan?.style ?? "dengeli"))}</select></label>`;
  const form = h`<form class="card stack" data-form="plan">
    ${!plan && h`<p>Günlük ${n0(targets.kcal)} kcal hedefine, alerjilerine ve tercihlerine göre yedi günlük menü ve alışveriş listesi hazırlar.</p>`}
    <div class="row end">${styles}<button class="btn primary">${plan ? "Yenile" : "Plan oluştur"}</button></div></form>`;
  if (!plan) return h`<div class="page"><h1>Haftalık plan</h1>${form}</div>`;

  const d = plan.days[dayIndex], total = planTotals(d), over = plan.days.at(-1).date < today;
  const stale = Math.abs(total.kcal - targets.kcal) / targets.kcal > 0.2;
  const meal = (slot) => {
    const m = d.meals[slot.id];
    if (!m) return h`<li><h3>${slot.label}</h3><p class="muted">Alerji ve tercihlerine uyan hazır öğün yok.</p></li>`;
    const sum = L.sumItems(m.items);
    return h`<li class="plan-meal"><div class="row between"><span class="small muted">${slot.label}</span><span class="num small muted">${n0(sum.kcal)} kcal, ${n0(sum.protein)} g protein</span></div>
      <h3>${m.name}</h3><details><summary class="small">Malzemeler ve tarif</summary><p class="small">${itemText(m.items)}</p>${HOW[m.name] && h`<p class="small">${HOW[m.name]}</p>`}</details>
      <div class="row"><button class="btn" data-act="plan-eat" data-slot="${slot.id}">Yedim</button><button class="btn" data-act="plan-swap" data-slot="${slot.id}">Değiştir</button></div></li>`;
  };
  const list = shoppingList(plan, today), got = state.shopped ?? [];
  const row = (x) => h`<li><label class="check"><input type="checkbox" data-shop="${x.name}" ${got.includes(x.name) && "checked"}><span class="grow">${shopName(x.name)}</span><span class="num muted">${x.grams >= 1000 ? `${fmt(x.grams / 1000)} kg` : `${n0(x.grams)} g`}</span></label></li>`;
  return h`<div class="page"><h1>Haftalık plan</h1>
    ${over ? h`<p class="notice">Bu plan bitti. Yeni hafta için yenile.</p>` : stale && h`<p class="notice">Kalori hedefin değişmiş. Planı yenilersen yeni hedefine uyar.</p>`}
    ${form}
    <div class="days" role="group" aria-label="Günler">${plan.days.map((x, i) => h`<button data-day="${i}" aria-pressed="${String(i === dayIndex)}"><span>${day(x.date, { weekday: "short" })}</span><b class="num">${day(x.date, { day: "numeric" })}</b></button>`)}</div>
    <section class="card stack"><div class="row between"><h2>${d.date === today ? "Bugün" : day(d.date, { weekday: "long", day: "numeric", month: "long" })}</h2><b class="num">${n0(total.kcal)} kcal</b></div>
      <ul class="meals">${PLAN_SLOTS.map(meal)}</ul></section>
    ${!over && h`<section class="card stack"><div class="row between"><h2>Alışveriş listesi</h2><button class="btn" data-act="share-list">Paylaş</button></div>
      <p class="small muted">Bugünden plan sonuna kadar, tek kişilik. Et, balık ve haşlananlar pişmiş ağırlıktır, çiğ olarak biraz fazla al.</p>
      <ul class="foods">${list.buy.map(row)}</ul>
      ${list.cook.length > 0 && h`<h3>Evde hazırlanacaklar</h3><p class="small muted">Pişmiş ağırlıklarıdır. Malzemeleri kendi tarifine göre al.</p><ul class="foods">${list.cook.map(row)}</ul>`}</section>`}</div>`;
}
export function shoppingText(state) {
  const list = shoppingList(state.plan, L.dateKey()), got = state.shopped ?? [];
  const lines = (xs) => xs.filter((x) => !got.includes(x.name)).map((x) => `- ${shopName(x.name)}: ${n0(x.grams)} g`).join("\n");
  return `Alışveriş listesi\n${lines(list.buy)}\n\nEvde hazırlanacaklar\n${lines(list.cook)}`;
}

/* ---------- Hareket ---------- */
export function activityCard(state, date) {
  const list = state.activities.filter((a) => a.date === date);
  return h`<section class="card stack"><div class="row between"><div><h2>Hareket</h2><p class="num muted">${list.length ? `${n0(list.reduce((s, a) => s + a.min, 0))} dk, yaklaşık ${n0(dayBurn(state.activities, date))} kcal` : "Kayıt yok"}</p></div>
      <button class="btn" data-act="add-activity">Hareket ekle</button></div>
    ${list.length > 0 && h`<ul class="meals">${list.map((a) => h`<li class="row between"><span class="grow">${a.name}<br><span class="small muted num">${n0(a.min)} dk, ${n0(a.kcal)} kcal</span></span>
      <button class="icon" data-act="del-activity" data-id="${a.id}" aria-label="${a.name}: sil">${icon("close")}</button></li>`)}</ul>`}</section>`;
}

/* ---------- Ölçüler ---------- */
export const MEASURES = [["bel", "Bel"], ["kalca", "Kalça"], ["gogus", "Göğüs"], ["omuz", "Omuz"], ["kol", "Üst kol"], ["uyluk", "Uyluk"]];
export function measuresView(state, key) {
  const today = state.measures.find((m) => m.date === L.dateKey()) ?? {};
  const points = (k) => state.measures.filter((m) => m[k]).map((m) => ({ date: m.date, v: m[k] }));
  const rows = MEASURES.map(([k, label]) => [label, points(k)]).filter(([, p]) => p.length);
  const change = (p) => (p.length < 2 ? "–" : `${p.at(-1).v > p[0].v ? "+" : ""}${fmt(p.at(-1).v - p[0].v)} cm`);
  return h`<form class="card stack" data-form="measures"><h2>Bugünkü ölçüler (cm)</h2><p class="small muted">Yalnızca ölçtüklerini doldur. Haftada bir, aynı saatte ölçmek yeterli.</p>
      <div class="three">${MEASURES.map(([k, label]) => h`<label>${label}<input name="${k}" inputmode="decimal" value="${today[k] && fmt(today[k])}"></label>`)}</div>
      <p class="error" role="alert" hidden></p><button class="btn primary">Kaydet</button></form>
    ${rows.length > 0 && h`<section class="card stack"><h2>Değişim</h2>
      <table><thead><tr><th scope="col">Ölçü</th><th scope="col">Son</th><th scope="col">Başlangıçtan beri</th></tr></thead>
        <tbody>${rows.map(([label, p]) => h`<tr><td>${label}</td><td>${fmt(p.at(-1).v)} cm</td><td>${change(p)}</td></tr>`)}</tbody></table>
      <label>Grafik<select id="measure-key">${MEASURES.map(([k, l]) => option(k, l, key))}</select></label>${lineChart({ points: points(key), unit: "cm" })}</section>`}`;
}

/* ---------- Meydan okumalar ---------- */
export function challengesView(state) {
  const today = L.dateKey();
  return h`${CHALLENGES.map((c) => {
    const p = challengeProgress(c, state, today);
    return h`<section class="card stack"><div class="row between"><h2>${c.title}</h2>${p && h`<b class="num">${p.done} / ${c.days}</b>`}</div><p class="muted">${c.text}</p>
      ${p && bar(p.done / c.days, "brand-text")}
      ${!p ? h`<button class="btn" data-act="ch-start" data-id="${c.id}">Başla</button>`
        : p.finished ? h`<p><b>Tamamladın.</b></p><button class="btn" data-act="ch-stop" data-id="${c.id}">Listeden kaldır</button>`
        : h`<div class="row">${c.manual ? h`<button class="btn grow ${!p.todayDone && "primary"}" data-act="ch-mark" data-id="${c.id}" aria-pressed="${String(p.todayDone)}">${p.todayDone ? "Bugün yapıldı, geri al" : "Bugün yaptım"}</button>`
            : h`<p class="grow small muted">${p.todayDone ? "Bugünkü hedef tamam." : "Kayıtlarından otomatik işaretlenir."}</p>`}<button class="btn" data-act="ch-stop" data-id="${c.id}">Bırak</button></div>`}</section>`;
  })}<p class="small muted">Kaçırdığın gün ilerlemeni sıfırlamaz, kaldığın yerden devam edersin.</p>`;
}

/* ---------- Ayar kartları ---------- */
export const MODELS = [["claude-opus-5-5", "Opus 5.5 (en iyi sonuç)"], ["claude-sonnet-5-5", "Sonnet 5.5 (daha ucuz)"], ["claude-haiku-5-5", "Haiku 5.5 (en ucuz)"]];
export function aiCard(ai) {
  return h`<form class="card stack" data-form="ai" id="ai-card" autocomplete="off"><h2>Yapay zekâ</h2>
    <p class="small">${ai ? "Açık. Fotoğraf analizi, yazıyla analiz, tarif önerisi ve koç çalışıyor." : "Fotoğraf analizi, yazıyla analiz, tarif önerisi ve koç için kendi Claude API anahtarını ekle. Kullanım ücretlidir ve senin hesabına yazılır."}</p>
    <label>API anahtarı<input name="key" type="password" autocomplete="off" spellcheck="false" placeholder="${ai ? "Kayıtlı. Değiştirmek için yenisini yaz" : "sk-ant-..."}" ${!ai && "required"}></label>
    <label>Model<select name="model">${MODELS.map(([id, l]) => option(id, l, ai?.model ?? MODELS[0][0]))}</select></label>
    <details><summary class="small">Anahtar nasıl alınır, güvenli mi?</summary><div class="stack small">
      <p>platform.claude.com adresinde hesap aç, kredi yükle ve API Keys bölümünden bir anahtar oluştur. Hesabına düşük bir aylık harcama sınırı koy.</p>
      <p>Anahtar yalnızca bu cihazın tarayıcısında saklanır ve sadece Anthropic'e gönderilir. Yedek dosyasına eklenmez. Ortak kullanılan bir cihazda ekleme. Telefonunu kaybedersen anahtarı aynı sayfadan sil.</p></div></details>
    <p class="error" role="alert" hidden></p>
    <div class="row wrap"><button class="btn primary">Dene ve kaydet</button>${ai && h`<button type="button" class="btn danger" data-act="ai-remove">Anahtarı sil</button>`}</div></form>`;
}
export const REMINDERS = [["kahvalti", "Kahvaltını kaydet", "09:00"], ["ogle", "Öğle yemeğini kaydet", "13:30"], ["aksam", "Akşam yemeğini kaydet", "20:00"], ["su", "Su içmeyi unutma", "16:00"]];
export const remindersCard = () => h`<form class="card stack" data-form="reminders"><h2>Hatırlatıcılar</h2>
  <p class="small muted">Seçtiklerini telefonunun takvimine her gün çalan alarm olarak ekler. İndirilen dosyayı açıp onaylaman yeterli. Kaldırmak için takvimden silersin.</p>
  ${REMINDERS.map(([id, label, time]) => h`<div class="row"><div class="check grow"><input type="checkbox" name="on" value="${id}" id="r-${id}" checked><label for="r-${id}">${label}</label></div><input type="time" name="t-${id}" value="${time}" aria-label="${label}: saat" class="time" required></div>`)}
  <p class="error" role="alert" hidden></p><button class="btn">Takvime ekle</button></form>`;
