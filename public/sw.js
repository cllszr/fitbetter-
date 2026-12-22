// Ağ öncelikli: çevrimiçiyken hep güncel sürüm, çevrimdışıyken önbellek.
const CACHE = "fitbetter-v6";
const SHELL = ["./", "style.css", "app.js", "logic.js", "ui.js", "charts.js", "extras.js", "foods.js", "meals.js", "recipes.js", "plan.js", "pantry.js", "body.js", "insights.js", "icon.svg", "icon-192.png", "manifest.webmanifest"];

self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));

self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("fitbetter-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.includes("/api/")) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(e.request)) ?? Response.error()),
  );
});
