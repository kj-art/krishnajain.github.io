'use strict';

// AN APP KEPT ON THE PHONE, so it opens with no signal - the body of every app's service worker. Its own sw.js, beside
// its page, names its cache and its files and loads this:
//     const CACHE = 'mobile-writer-v9';
//     const FILES = ['./', 'index.html', ..., '../shared/app.js'];
//     importScripts('../shared/offline.js');
// Its files are fetched fresh whenever there's a connection (so a change to the site arrives at once) and kept for
// when there isn't. GitHub isn't kept - what an app reads and writes there is its own business, in its storage.

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

// An older copy of this app goes - only this app's: another app's cache has another name.
self.addEventListener('activate', (event) => {
  const app = CACHE.replace(/-v\d+$/, '');
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE && key.replace(/-v\d+$/, '') === app).map((key) => caches.delete(key))))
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
