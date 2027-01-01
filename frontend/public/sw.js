// Lets the installed app open when the server can't be reached. The collection itself lives in the app's own storage.
const CACHE = 'app';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(fetch('/', { cache: 'no-cache' }).then((res) => keep(res)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { pathname, origin } = new URL(e.request.url);
  if (e.request.method !== 'GET' || origin !== location.origin || pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    // Always the newest page; the kept one only when there is no answer.
    const page = fetch(e.request.url, { cache: 'no-cache' });
    e.respondWith(page.then((res) => res.clone()).catch(async () => (await caches.match('/')) ?? Response.error()));
    e.waitUntil(page.then((res) => keep(res)).catch(() => undefined));
  } else if (/^\/(_expo|assets)\//.test(pathname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request))); // hashed names: they never change
  }
});

/** Keep a page with every file it needs, screens not opened yet included, and drop the previous build's. */
async function keep(res) {
  if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) return;
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  if (html === (await (await cache.match('/'))?.text())) return;
  const files = new Set(html.match(/\/_expo\/[^"]+\.js/g));
  // Files name other files; the loop also visits the ones added on the way.
  for (const f of files) {
    if (!f.endsWith('.js')) continue;
    const code = await (await fetch(f)).text();
    for (const [found] of code.matchAll(/\/_expo\/static\/js\/web\/[^"]+\.js|\/assets\/[^"]+(?:_(?:400Regular|700Bold)|\/bar|\/ledge-\w+|extra-condensed-latin-700-normal)\.\w+\.(?:ttf|webp|woff2)/g)) files.add(found);
  }
  await cache.addAll([...files]);
  await cache.put('/', res); // last, so a kept page always has its files
  for (const old of await cache.keys()) {
    const path = decodeURI(new URL(old.url).pathname);
    if (path !== '/' && !files.has(path)) await cache.delete(old);
  }
}
