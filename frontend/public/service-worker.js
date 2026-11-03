// Service worker — version durcie.
//
// Un service worker est PERSISTANT : si une réponse piégée (hébergement piraté,
// proxy, mauvais déploiement) y est mise en cache une seule fois, elle est
// resservie à chaque visite, même après correction du serveur. Cette version :
//  - ne met en cache que des réponses saines (HTTP 200, même origine, bon type) ;
//  - purge tous les anciens caches à l'activation (changer CACHE_VERSION suffit
//    à nettoyer un cache suspect chez tous les utilisateurs) ;
//  - ne met JAMAIS en cache une redirection ni une réponse d'une autre origine.
const CACHE_VERSION = 'succes-concours-v2';
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/app-icon.svg'];

function reponseSaine(response, attendu) {
  if (!response || response.status !== 200 || response.type !== 'basic' || response.redirected) return false;
  const type = response.headers.get('content-type') || '';
  return !attendu || attendu.test(type);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (reponseSaine(response, /text\/html/i)) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => (
      cached || fetch(request).then((response) => {
        if (reponseSaine(response)) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      })
    ))
  );
});
