/* **عاملُ نسخة الآيفون** (أمرُ المالك ١/١/٢٠٢٧) — نطاقُه `__BASE__/` وحدَه، وبناؤه __BUILD__.
 *
 * ١) **الصفحةُ من الشبكة دائماً** — فكلُّ فتحٍ على آخر نسخة؛ والمحفوظةُ لمن لا شبكةَ عنده أو انتظر ٦ ثوانٍ وحدَه.
 * ٢) **الملفّاتُ المبصومة** (`_expo/` و`assets/` و`vendor/`) من المخزن: اسمُها يتبدّل مع محتواها.
 * ٣) **ولا شيءَ غيرهما**: الخادمُ والخريطةُ و`version.json` إلى الشبكة. */
const CACHE = "taxo-n-__BUILD__"; // __NAME__
const BASE = "__BASE__";
const WAIT_MS = 6000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(`${BASE}/index.html`, { cache: "no-store" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("taxo-n-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(`${BASE}/`)) return;
  if (request.mode === "navigate") {
    const network = fetch(request).then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(`${BASE}/index.html`, copy)));
      return response;
    });
    event.respondWith(
      Promise.race([network, new Promise((_, no) => setTimeout(() => no(new Error("slow")), WAIT_MS))]).catch(async () => (await caches.match(`${BASE}/index.html`)) ?? network),
    );
    return;
  }
  const path = url.pathname.slice(BASE.length);
  if (!/^\/(_expo|assets|vendor)\//.test(path)) return;
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ??
        fetch(request).then((response) => {
          if (response.ok && !/text\/html/.test(response.headers.get("content-type") || "")) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
          }
          return response;
        }),
    ),
  );
});
