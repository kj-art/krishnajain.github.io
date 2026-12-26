'use strict';

// THE APP KEPT ON THE PHONE, so it opens with no signal: its own files, fetched fresh whenever there's a connection
// (so a change to the site arrives at once) and kept for when there isn't. GitHub isn't kept - the story and the
// scenes are the app's own business, in its storage.
const CACHE = 'mobile-writer-v9';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  '../shared/app.js', '../shared/github.js', '../shared/view.js', '../shared/lines.js'];    // what it shares with the site's other apps

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin)
    return;    // GitHub, and anything sent: straight through
  event.respondWith(fetch(request, { cache: 'no-cache' }) // asks the site every time, past the browser's own 10-minute copy
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    })
    .catch(() => caches.match(request, { ignoreSearch: true })));
});
