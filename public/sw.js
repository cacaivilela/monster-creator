// Service worker do Monster Creator — guarda o jogo para funcionar offline (como app instalado).
// Os arquivos do jogo (JS/CSS) têm nome com hash que muda a cada build, então em vez de
// listar todos, fazemos cache "em tempo de execução": o que for baixado fica guardado.
const CACHE = 'monster-creator-v1';
const BASE = '/monster-creator/';
const CORE = [
  BASE,
  BASE + 'index.html',
  BASE + 'manifest.webmanifest',
  BASE + 'icon-192.png',
  BASE + 'icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache-first: serve do cache; se não tiver, busca na rede e guarda uma cópia.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) =>
      hit || fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() =>
        // Sem rede e sem cache: para navegação, devolve a página inicial do jogo.
        (e.request.mode === 'navigate' ? caches.match(BASE) : undefined)
      )
    )
  );
});
