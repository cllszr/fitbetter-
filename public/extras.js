// Plan, hareket, ölçü, meydan okuma ve bağlantı ekranları. Yalnızca HTML üretir; olaylar app.js'te.
import * as L from "./logic.js";
import { HOW } from "./recipes.js";
import { CHALLENGES, STYLES, challengeProgress, dayBurn, planSlots, planTotals, shoppingList } from "./plan.js";
import { MAIN_COUNTS, SNACK_COUNTS, mealSlots } from "./meals.js";
import { INGREDIENTS, fromPantry, matches, shopName } from "./pantry.js";
import { METRICS, daily, history, metric } from "./body.js";
import { lineChart } from "./charts.js";
import { Html, bar, day, fmt, h, icon, n0, option, seg } from "./ui.js";

const itemText = (items) => items.map((i) => `${i.name.split(",")[0]} ${n0(i.grams)} g`).join(", ");

/* ---------- Plan ---------- */
const TYPE = { kahvalti: "Kahvaltı", ana: "Ana yemek", ara: "Ara öğün" };
const sameSlots = (a, b) => a.length === b.length && a.every((s, i) => s.id === b[i].id);

/** Ana ve ara öğün sayısı seçimi; ayarlarda ve plan formunda ortak. */
export const layoutFields = (layout) => h`<div class="two">
  <label>Ana öğün<select name="main">${MAIN_COUNTS.map((n) => option(n, `${n} ana öğün`, layout.main))}</select></label>
  <label>Ara öğün<select name="snack">${SNACK_COUNTS.map((n) => option(n, n ? `${n} ara öğün` : "Ara öğün yok", layout.snack))}</select></label></div>`;

export const PLAN_TABS = [["hafta", "Haftalık plan"], ["dolap", "Elimdekiler"], ["liste", "Alışveriş"]];
export function planView(state, dayIndex, tab, aiOn) {
  const body = tab === "dolap" ? pantryView(state, aiOn) : tab === "liste" ? listView(state) : weekView(state, dayIndex);
  return h`<div class="page"><h1>Plan</h1>${seg("pview", PLAN_TABS, tab)}${body}</div>`;
}

function weekView(state, dayIndex) {
  const { plan, targets } = state, today = L.dateKey(), want = mealSlots(state.layout);
  const styles = h`<label>Plan türü<select name="style">${Object.entries(STYLES).map(([id, s]) => option(id, s.label, plan?.style ?? "dengeli"))}</select></label>`;
  const form = h`<form class="card stack" data-form="plan">
    ${!plan && h`<p>Günlük ${n0(targets.kcal)} kcal hedefine, alerjilerine ve tercihlerine göre yedi günlük menü ve alışveriş listesi hazırlar.</p>`}
    ${styles}${layoutFields(state.layout)}<button class="btn primary">${plan ? "Planı yenile" : "Plan oluştur"}</button></form>`;
  if (!plan) return form;

  const slots = planSlots(plan), d = plan.days[dayIndex], total = planTotals(d), over = plan.days.at(-1).date < today;
  const stale = Math.abs(total.kcal - targets.kcal) / targets.kcal > 0.2;
  const meal = (slot) => {
    const m = d.meals[slot.id];
    if (!m) return h`<li><h3>${slot.label}</h3><p class="muted">Alerji ve tercihlerine uyan hazır öğün yok.</p></li>`;
    const sum = L.sumItems(m.items);
    return h`<li class="plan-meal"><div class="row between"><span class="small muted">${slot.label}, <span class="num">${slot.time}</span></span><span class="num small muted">${n0(sum.kcal)} kcal, ${n0(sum.protein)} g protein</span></div>
      <h3>${m.name}</h3><details><summary class="small">Malzemeler ve tarif</summary><p class="small">${itemText(m.items)}</p>${HOW[m.name] && h`<p class="small">${HOW[m.name]}</p>`}</details>
      <div class="row"><button class="btn" data-act="plan-eat" data-slot="${slot.id}">Yedim</button><button class="btn" data-act="plan-swap" data-slot="${slot.id}">Değiştir</button></div></li>`;
  };
  const notice = over ? "Bu plan bitti. Yeni hafta için yenile."
    : !sameSlots(slots, want) ? `Öğün sayın değişmiş. Yenilersen günde ${state.layout.main} ana${state.layout.snack ? `, ${state.layout.snack} ara` : ""} öğünlük plan hazırlanır.`
    : stale ? "Kalori hedefin değişmiş. Planı yenilersen yeni hedefine uyar." : "";
  return h`${notice && h`<p class="notice">${notice}</p>`}
    <div class="days" role="group" aria-label="Günler">${plan.days.map((x, i) => h`<button data-day="${i}" aria-pressed="${String(i === dayIndex)}"><span>${day(x.date, { weekday: "short" })}</span><b class="num">${day(x.date, { day: "numeric" })}</b></button>`)}</div>
    <section class="card stack"><div class="row between"><h2>${d.date === today ? "Bugün" : day(d.date, { weekday: "long", day: "numeric", month: "long" })}</h2><b class="num">${n0(total.kcal)} kcal</b></div>
      <ul class="meals">${slots.map(meal)}</ul>
      ${!over && h`<button class="btn" data-pview="liste">Alışveriş listesini aç</button>`}</section>
    ${form}`;
}

/* ---------- Elimdekiler ---------- */
const QUICK = ["Yumurta", "Domates", "Salatalık", "Yoğurt", "Beyaz peynir", "Tavuk göğsü", "Kıyma", "Patates", "Bulgur", "Pirinç", "Nohut", "Kırmızı mercimek", "Yulaf ezmesi", "Süt", "Muz", "Elma"];
function pantryView(state, aiOn) {
  const { pantry } = state, list = fromPantry({ pantry, profile: state.profile, targets: state.targets });
  const quick = QUICK.filter((q) => !pantry.some((p) => matches(p, q)));
  const listed = (names) => names.every((n) => state.shopExtra.some((x) => L.fold(x) === L.fold(n)));
  const recipe = (m) => h`<li class="plan-meal"><div class="row between"><span class="small muted">${TYPE[m.type]}</span><span class="num small muted">${n0(m.total.kcal)} kcal, ${n0(m.total.protein)} g protein</span></div>
    <h3>${m.name}</h3>
    <p class="small">${m.missing.length ? h`Eksik: <b>${m.missing.join(", ")}</b>` : h`<b class="ok">${icon("check")} Malzemelerin hepsi var</b>`}</p>
    <details><summary class="small">Malzemeler ve tarif</summary><p class="small">${itemText(m.items)}</p>${HOW[m.name] && h`<p class="small">${HOW[m.name]}</p>`}</details>
    <div class="row wrap"><button class="btn" data-act="pantry-eat" data-name="${m.name}">Yedim</button>
      ${m.missing.length > 0 && (listed(m.missing) ? h`<button class="btn" data-pview="liste">Eksikler listede</button>`
        : h`<button class="btn" data-act="pantry-shop" data-name="${m.name}">Eksikleri listeye ekle</button>`)}</div></li>`;
  return h`<section class="card stack"><h2>Evde ne var?</h2>
      <p class="small muted">Elindeki malzemeleri ekle; bunlarla yapabileceğin tarifleri hedefine göre porsiyonlayıp gösterelim.</p>
      <form class="row end" data-form="pantry" autocomplete="off"><label class="grow">Malzeme<input name="item" list="ingredients" maxlength="200" placeholder="Örn. yumurta, ıspanak" required></label><button class="btn">Ekle</button></form>
      <datalist id="ingredients">${INGREDIENTS.map((x) => h`<option value="${x}">`)}</datalist>
      ${pantry.length > 0 && h`<div class="chips pantry">${pantry.map((p) => h`<button class="on" data-act="pantry-rm" data-name="${p}" aria-label="${p}: çıkar">${p} ${icon("close")}</button>`)}</div>`}
      ${quick.length > 0 && h`<p class="small muted">Hızlı ekle</p><div class="chips">${quick.slice(0, 10).map((q) => h`<button data-act="pantry-add" data-name="${q}">+ ${q}</button>`)}</div>`}
      ${pantry.length > 0 && h`<button class="btn" data-act="pantry-clear">Hepsini temizle</button>`}</section>
    ${pantry.length > 0 && h`<section class="card stack"><h2>Yapabileceklerin</h2>
      ${list.length ? h`<ul class="meals">${list.map(recipe)}</ul>` : h`<p class="muted">Bu malzemelerle eşleşen hazır tarif bulamadık. Birkaç malzeme daha ekle.</p>`}
      ${state.profile.allergies && h`<p class="small muted">Alerjin için içindekileri kendin de kontrol et.</p>`}</section>`}
    ${aiOn && h`<button class="btn wide" data-act="suggest">Yapay zekâdan tarif iste</button>`}`;
}

/* ---------- Alışveriş listesi ---------- */
function planList(state) {
  const today = L.dateKey();
  return state.plan && state.plan.days.at(-1).date >= today ? shoppingList(state.plan, today) : null;
}
const amount = (g) => (g >= 1000 ? `${fmt(g / 1000)} kg` : `${n0(g)} g`);
function listView(state) {
  const plan = planList(state), got = state.shopped, extra = state.shopExtra;
  const row = (x) => h`<li><label class="check"><input type="checkbox" data-shop="${x.name}" ${got.includes(x.name) && "checked"}><span class="grow">${shopName(x.name)}</span><span class="num muted">${amount(x.grams)}</span></label></li>`;
  const mine = (name) => h`<li class="shop-row"><label class="check grow"><input type="checkbox" data-shop="${name}" ${got.includes(name) && "checked"}><span class="grow">${name}</span></label>
    <button class="icon" data-act="shop-rm" data-name="${name}" aria-label="${name}: listeden çıkar">${icon("close")}</button></li>`;
  const empty = !extra.length && !plan;
  return h`<section class="card stack"><div class="row between"><h2>Alışveriş listesi</h2>${!empty && h`<button class="btn" data-act="share-list">Paylaş</button>`}</div>
      <form class="row end" data-form="shop-add" autocomplete="off"><label class="grow">Listeye ekle<input name="item" list="ingredients" maxlength="200" placeholder="Örn. süt, ekmek" required></label><button class="btn">Ekle</button></form>
      <datalist id="ingredients">${INGREDIENTS.map((x) => h`<option value="${x}">`)}</datalist>
      ${empty && h`<p class="muted">Liste boş. Elle ekleyebilir, Elimdekiler bölümünden tariflerin eksiklerini ekleyebilir ya da haftalık plan oluşturabilirsin.</p>`}
      ${extra.length > 0 && h`<h3>Eklediklerin</h3><ul class="foods">${extra.map(mine)}</ul>
        ${extra.some((x) => got.includes(x)) && h`<button class="btn" data-act="shop-clean">Alınanları listeden sil</button>`}`}
      ${plan && h`<h3>Haftalık plan için</h3><p class="small muted">Bugünden plan sonuna kadar, tek kişilik. Et, balık ve haşlananlar pişmiş ağırlıktır, çiğ olarak biraz fazla al.</p>
        <ul class="foods">${plan.buy.map(row)}</ul>
        ${plan.cook.length > 0 && h`<h3>Evde hazırlanacaklar</h3><p class="small muted">Pişmiş ağırlıklarıdır. Malzemeleri kendi tarifine göre al.</p><ul class="foods">${plan.cook.map(row)}</ul>`}`}</section>`;
}
export function shoppingText(state) {
  const plan = planList(state), got = state.shopped;
  const lines = (xs) => xs.filter((x) => !got.includes(x.name)).map((x) => `- ${shopName(x.name)}: ${amount(x.grams)}`);
  const parts = [["Alışveriş listesi", state.shopExtra.filter((x) => !got.includes(x)).map((x) => `- ${x}`)]];
  if (plan) parts.push(["Haftalık plan için", lines(plan.buy)], ["Evde hazırlanacaklar", lines(plan.cook)]);
  return parts.filter(([, l]) => l.length).map(([t, l]) => `${t}\n${l.join("\n")}`).join("\n\n");
}

/* ---------- Su ---------- */
const GLASS = "M5 4h14l-1.8 22.5a2 2 0 0 1-2 1.5H8.8a2 2 0 0 1-2-1.5z";
/** Dokunulan bardağa kadar doldurur; dolu son bardağa dokunmak onu boşaltır. */
export function waterCard(state, date) {
  const water = state.water[date] ?? 0, goal = state.waterGoal, cup = state.cup;
  const count = Math.min(20, Math.max(Math.ceil(goal / cup), Math.ceil(water / cup)));
  const glass = (i) => {
    const f = Math.min(1, Math.max(0, (water - i * cup) / cup)), next = f === 0 && water <= i * cup && water > (i - 1) * cup;
    return h`<button class="glass" data-glass="${i}" aria-label="${i + 1}. bardak: ${f === 1 ? "dolu, boşaltmak için dokun" : "doldurmak için dokun"}">
      <svg viewBox="0 0 24 30" aria-hidden="true"><clipPath id="gc${i}"><path d="${GLASS}"/></clipPath>
      ${f > 0 && new Html(`<rect clip-path="url(#gc${i})" x="0" y="${4 + 24 * (1 - f)}" width="24" height="${24 * f + 1}" fill="var(--water)"/>`)}
      <path d="${GLASS}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
      ${next && new Html('<path d="M12 12v8M8 16h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>')}</svg></button>`;
  };
  const sizes = [...new Set([cup, 330, 500])].sort((a, b) => a - b);
  const left = goal - water;
  return h`<section class="card stack water" aria-label="Su"><div class="row between"><div><h2>Su</h2>
      <p class="num"><b class="big">${fmt(water / 1000)} L</b> <span class="muted">/ ${fmt(goal / 1000)} L</span></p></div>
      <div class="water-pct num" style="--p:${Math.min(100, (water / goal) * 100)}%"><span>%${n0(Math.min(999, (water / goal) * 100))}</span></div></div>
    <div class="glasses" role="group" aria-label="Bardaklar, her biri ${cup} ml">${Array.from({ length: count }, (_, i) => glass(i))}</div>
    <p class="small muted">${left > 0 ? `Hedefe ${n0(left)} ml kaldı. Her bardak ${n0(cup)} ml.` : "Bugünkü su hedefin tamam."}</p>
    <div class="water-add"><button class="icon" data-act="water-" aria-label="${n0(cup)} ml geri al" ${!water && "disabled"}>${icon("minus")}</button>
      ${sizes.map((ml) => h`<button class="btn num" data-water="${ml}">+${n0(ml)} ml</button>`)}</div></section>`;
}

/* ---------- Hareket ---------- */
export function activityCard(state, date) {
  const list = state.activities.filter((a) => a.date === date);
  return h`<section class="card stack"><div class="row between"><div><h2>Hareket</h2><p class="num muted">${list.length ? `${n0(list.reduce((s, a) => s + a.min, 0))} dk, yaklaşık ${n0(dayBurn(state.activities, date))} kcal` : "Kayıt yok"}</p></div>
      <button class="btn" data-act="add-activity">Hareket ekle</button></div>
    ${list.length > 0 && h`<ul class="meals">${list.map((a) => h`<li class="row between"><span class="grow">${a.name}<br><span class="small muted num">${n0(a.min)} dk, ${n0(a.kcal)} kcal</span></span>
      <button class="icon" data-act="del-activity" data-id="${a.id}" aria-label="${a.name}: sil">${icon("close")}</button></li>`)}</ul>`}</section>`;
}

/* ---------- Beden: kilo ve ölçüler ---------- */
const signed = (d) => (Math.abs(d) < 0.05 ? "0" : `${d > 0 ? "+" : ""}${fmt(d)}`);
export function bodyView(state, key) {
  const today = L.dateKey(), m = metric(key), all = METRICS.map((x) => ({ ...x, list: history(state, x.id) })), filled = all.filter((x) => x.list.length);
  const field = ({ id, label, unit, list }) => h`<label>${label} (${unit})<input name="${id}" inputmode="decimal" autocomplete="off">
    <span class="small muted num">${list.length ? `Son: ${fmt(list.at(-1).v)}` : "Kayıt yok"}</span></label>`;
  const list = all.find((x) => x.id === m.id).list;
  const rows = list.map((x, k) => ({ ...x, diff: k ? x.v - list[k - 1].v : null })).reverse();
  const row = (x) => h`<li><button data-log="${x.i}" aria-label="${day(x.date, { day: "numeric", month: "long", year: "numeric" })}, ${fmt(x.v)} ${m.unit}: düzenle">
    <span>${day(x.date, { day: "numeric", month: "long", year: "numeric" })}${x.time && h`<br><span class="small muted num">${x.time}</span>`}</span>
    <span class="num nowrap end"><b>${fmt(x.v)} ${m.unit}</b><br><span class="small muted">${x.diff === null ? "ilk kayıt" : `${signed(x.diff)} ${m.unit}`}</span></span></button></li>`;
  return h`<form class="card stack" data-form="body" autocomplete="off"><h2>Yeni ölçüm</h2>
      <p class="small muted">Yalnızca ölçtüklerini doldur. Her kayıt geçmişe eklenir, eskiler silinmez.</p>
      <div class="two">${all.map(field)}</div>
      <label>Tarih<input type="date" name="date" value="${today}" max="${today}" required></label>
      <p class="error" role="alert" hidden></p><button class="btn primary">Kaydet</button></form>
    ${filled.length > 0 && h`<section class="card stack"><h2>Güncel değerler</h2>
      <table><thead><tr><th scope="col">Ölçü</th><th scope="col">Son</th><th scope="col">İlk kayda göre</th></tr></thead>
        <tbody>${filled.map((x) => h`<tr><td>${x.label}</td><td>${fmt(x.list.at(-1).v)} ${x.unit}</td><td>${x.list.length > 1 ? `${signed(x.list.at(-1).v - x.list[0].v)} ${x.unit}` : "–"}</td></tr>`)}</tbody></table></section>`}
    <section class="card stack" id="body-history"><h2>Grafik ve geçmiş</h2>
      <label>Göster<select id="measure-key">${METRICS.map((x) => option(x.id, x.label, m.id))}</select></label>
      ${list.length > 0 ? h`${lineChart({ points: daily(list), unit: m.unit, target: m.id === "kilo" ? state.profile.targetWeight : undefined })}
        <h3>${m.label} geçmişi</h3><p class="small muted">Düzeltmek veya silmek için kayda dokun.</p>
        <ul class="foods">${rows.slice(0, 10).map(row)}</ul>
        ${rows.length > 10 && h`<details><summary>Daha eski ${rows.length - 10} kayıt</summary><ul class="foods">${rows.slice(10).map(row)}</ul></details>`}`
        : h`<p class="muted">${m.label} için henüz kayıt yok.</p>`}</section>`;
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
