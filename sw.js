const CACHE_NAME = 'digital-tie-static-v9';
const ASSETS = [
    '/static/manifest.json',
    '/static/css/style.css',
    '/static/js/main.js',
    '/static/js/login.js',
    '/static/js/socket.io.min.js',
    '/static/images/icon-192.png',
    '/static/images/icon-512.png'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => Promise.all(
            keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
        )).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    const requestUrl = new URL(request.url);
    // Navigation, API, screen-stream, and Socket.IO requests always go to the server.
    if (request.method !== 'GET' || requestUrl.origin !== self.location.origin ||
        !requestUrl.pathname.startsWith('/static/')) return;
    event.respondWith(
        fetch(request).then(response => {
            if (response.ok) {
                const responseForCache = response.clone();

                caches.open(CACHE_NAME)
                    .then(cache => cache.put(request, responseForCache))
                    .catch(error => console.warn('[SW] Cache update failed:', error));
            }
            return response;
        }).catch(() => caches.match(request).then(cached => cached || Response.error()))
    );
});
