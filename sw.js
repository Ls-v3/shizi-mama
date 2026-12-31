const CACHE = 'zishu-shell-v40';
const CORE = [
  './',
  './index.html',
  './css/styles.css',
  './js/store.js',
  './js/dual-board.js',
  './js/pinyin-board.js',
  './js/read.js',
  './js/app.js',
  './vendor/hanzi-writer.min.js',
  './vendor/fonts/pinyin-regular.woff2',
  './audio/pinyin/a.mp3',
  './audio/pinyin/ai.mp3',
  './audio/pinyin/an.mp3',
  './audio/pinyin/ang.mp3',
  './audio/pinyin/ao.mp3',
  './audio/pinyin/b.mp3',
  './audio/pinyin/c.mp3',
  './audio/pinyin/ch.mp3',
  './audio/pinyin/d.mp3',
  './audio/pinyin/e.mp3',
  './audio/pinyin/ei.mp3',
  './audio/pinyin/en.mp3',
  './audio/pinyin/eng.mp3',
  './audio/pinyin/er.mp3',
  './audio/pinyin/f.mp3',
  './audio/pinyin/g.mp3',
  './audio/pinyin/h.mp3',
  './audio/pinyin/i.mp3',
  './audio/pinyin/ie.mp3',
  './audio/pinyin/in.mp3',
  './audio/pinyin/ing.mp3',
  './audio/pinyin/iu.mp3',
  './audio/pinyin/j.mp3',
  './audio/pinyin/k.mp3',
  './audio/pinyin/l.mp3',
  './audio/pinyin/m.mp3',
  './audio/pinyin/n.mp3',
  './audio/pinyin/o.mp3',
  './audio/pinyin/ong.mp3',
  './audio/pinyin/ou.mp3',
  './audio/pinyin/p.mp3',
  './audio/pinyin/q.mp3',
  './audio/pinyin/r.mp3',
  './audio/pinyin/s.mp3',
  './audio/pinyin/sh.mp3',
  './audio/pinyin/t.mp3',
  './audio/pinyin/u.mp3',
  './audio/pinyin/ui.mp3',
  './audio/pinyin/un.mp3',
  './audio/pinyin/v.mp3',
  './audio/pinyin/ve.mp3',
  './audio/pinyin/vn.mp3',
  './audio/pinyin/x.mp3',
  './audio/pinyin/z.mp3',
  './audio/pinyin/zh.mp3',
  './data/course.json',
  './data/reading/index.json',
  './data/reading/g1a.json',
  './data/reading/g1b.json',
  './data/reading/g2a.json',
  './data/reading/g2b.json',
  './data/reading/g3a.json',
  './data/reading/g3b.json',
  './data/reading/g4a.json',
  './data/reading/g4b.json',
  './data/reading/g5a.json',
  './data/reading/g5b.json',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(CORE); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function networkFirst(request, fallbackUrl) {
  return fetch(request)
    .then(function (response) {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    })
    .catch(function () {
      return caches.match(request).then(function (hit) {
        return hit || (fallbackUrl ? caches.match(fallbackUrl) : undefined);
      });
    });
}

function cacheFirst(request) {
  return caches.match(request).then(function (hit) {
    if (hit) return hit;
    return fetch(request).then(function (response) {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    });
  });
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(url.pathname) || request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './index.html'));
    return;
  }

  if (url.pathname.indexOf('/data/hanzi/') !== -1) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (url.pathname.indexOf('/data/course.json') !== -1) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.pathname.indexOf('/data/reading/') !== -1) {
    if (/index\.json$/.test(url.pathname)) event.respondWith(networkFirst(request));
    else event.respondWith(cacheFirst(request));
    return;
  }

  if (url.pathname.indexOf('/audio/pinyin/') !== -1) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(networkFirst(request));
});
