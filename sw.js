/* 百家小灶 Service Worker：静态资源预缓存 + 离线兜底 */
const VERSION = "bj-xiaozao-v9";
const CORE = [
  "./",
  "./index.html",
  "./explore.html",
  "./recognize.html",
  "./messages.html",
  "./report.html",
  "./history.html",
  "./community.html",
  "./peicai.html",
  "./publish.html",
  "./recipe.html",
  "./profile.html",
  "./achievements.html",
  "./404.html",
  "./offline.html",
  "./styles.css",
  "./app/shell.css",
  "./app/pages.css",
  "./peicai.css",
  "./data.js",
  "./foods_images.js",
  "./rules.js",
  "./dishes.js",
  "./app/ui.js",
  "./app/api.js",
  "./app/ai-client.js",
  "./app/assistant.js",
  "./app/auth.js",
  "./app/db.js",
  "./app/repo.js",
  "./app/checkin.js",
  "./app/cuisine.js",
  "./app/tour.js",
  "./app/history.js",
  "./app/achievements.js",
  "./app/ai.js",
  "./app/shell.js",
  "./app/home.js",
  "./app/kitchen.js",
  "./app/recognize.js",
  "./app/messages.js",
  "./app/report.js",
  "./app/community.js",
  "./app/recipe.js",
  "./app/publish.js",
  "./app/profile.js",
  "./app/achievements-page.js",
  "./peicai.js",
  "./app.js",
  "./assets/recog/signatures.json",
  "./favicon.svg",
  "./manifest.webmanifest"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).catch(() =>
        caches.match(req).then((r) => r || caches.match("./offline.html"))
      )
    );
    return;
  }

  // 代码与样式走网络优先，避免更新后被旧缓存卡住；图片等静态资源缓存优先
  const isCode = /\.(?:js|css|json|webmanifest)$/.test(url.pathname) || url.pathname.endsWith("/");
  if (isCode) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => hit);
    })
  );
});
