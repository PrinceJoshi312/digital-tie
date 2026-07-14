const CACHE_NAME = 'digital-tie-cache-v2';

const ASSETS = [
    '/',
    '/static/manifest.json',
    '/static/css/style.css',
    '/static/js/main.js',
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
        caches.keys().then(keys =>
            Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {

    // Don't cache Socket.IO or API calls
    if (
        event.request.url.includes('/socket.io/') ||
        event.request.url.includes('/api/')
    ) {
        return;
    }

    event.respondWith(
        caches.match(event.request).then(cached => {

            const networkFetch = fetch(event.request)
                .then(response => {

                    if (
                        response &&
                        response.status === 200 &&
                        event.request.method === 'GET'
                    ) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME)
                            .then(cache => cache.put(event.request, clone));
                    }

                    return response;
                });

            return cached || networkFetch;
        })
    );
});