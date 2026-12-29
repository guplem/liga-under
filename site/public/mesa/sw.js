// Opens the referee desk without internet. Only the page and its files: never the Sheet or the script.
// With internet, the page always comes from the network, so an old one does not stay after an update.
const CACHE = `desk:${registration.scope}`; // Test and production live in the same origin.
const PAGE = new URL('./', registration.scope).href;
const LOGO = new URL('../brand/logo-96.webp', PAGE).href;
const PATIENCE = 10_000;

/** Keeps a page only when all its files are kept too, so the copy always opens. */
async function remember(response) {
  const html = await response.text();
  if (!html.includes('id="app"')) return; // The welcome page of a Wi-Fi, for example.
  const files = [...html.matchAll(/(?:src|href)="(\.\.\/[^"]+)"/g)].map(([, path]) => new URL(path, PAGE).href);
  const cache = await caches.open(CACHE);
  const addMissing = async (urls) => {
    const kept = await Promise.all(urls.map((url) => cache.match(url)));
    await cache.addAll(urls.filter((_, i) => !kept[i]));
  };
  await addMissing([...files, LOGO]);
  // The fonts are named in the styles.
  for (const file of files.filter((url) => url.endsWith('.css'))) {
    const styles = await (await cache.match(file)).text();
    await addMissing([...new Set([...styles.matchAll(/url\(["']?([^"')]+\.woff2)/g)].map(([, path]) => new URL(path, file).href))]);
  }
  await cache.put(PAGE, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  for (const { url } of await cache.keys()) if (/\.(js|css)$/.test(url) && !files.includes(url)) await cache.delete(url);
}

const fromNetwork = () => fetch(PAGE, { cache: 'no-cache' });

addEventListener('install', (event) => {
  skipWaiting();
  event.waitUntil(fromNetwork().then((response) => (response.ok ? remember(response) : undefined)));
});
addEventListener('activate', (event) => event.waitUntil(clients.claim()));

addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') {
    if (url.pathname !== new URL(PAGE).pathname) return;
    const answer = fromNetwork();
    event.waitUntil(answer.then((response) => (response.ok ? remember(response.clone()) : undefined)).catch(() => undefined));
    const slow = new Promise((_, fail) => setTimeout(() => fail(new Error('slow')), PATIENCE));
    event.respondWith(Promise.race([answer, slow])
      .then(async (response) => (response.ok ? response : (await caches.match(PAGE, { cacheName: CACHE })) ?? response))
      .catch(async () => (await caches.match(PAGE, { cacheName: CACHE })) ?? answer));
    return;
  }
  const asset = url.pathname.includes('/assets/');
  if (!asset && !url.pathname.includes('/brand/')) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const kept = await cache.match(request.url);
    // The name of an asset changes with its content, so its copy is never old.
    if (kept && asset) return kept;
    try {
      const response = await fetch(request);
      if (response.ok && !asset) event.waitUntil(cache.put(request.url, response.clone()));
      return response;
    } catch (error) {
      if (kept) return kept;
      throw error;
    }
  }));
});
