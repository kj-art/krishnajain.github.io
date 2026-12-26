'use strict';

// THE MOBILE WRITER KEPT ON THE PHONE, so it opens with no signal: its cache and its files - how they're kept is
// shared/offline.js, every app's.
const CACHE = 'mobile-writer-v10';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  '../shared/app.css', '../shared/app.js', '../shared/github.js', '../shared/view.js', '../shared/lines.js'];    // what it shares with the site's other apps
importScripts('../shared/offline.js');
