/* 폴리 러시 — Service Worker (완전 오프라인 PWA)
 * install: 앱 셸(단일 HTML) + manifest + 아이콘 3종을 전부 precache
 * fetch: cache-first (오프라인에서도 즉시 로드), 내비게이션은 index.html 폴백
 * activate: 구버전 캐시 정리 + 즉시 클레임
 * rev 2026-12-31 (v3): 대형 맵(블록 12m·도로 폭 7.2m)·양쪽 가드레일·바닥 충돌、 가속 입력에 초시계 시작、
 *   부드러운 코너、 뱅크/월라이드·뱅크 물리、 새 대표 트랙 '썸머 스피드웨이'、 온라인 1위 기록 기준 비교
 * rev 2026-12-31 (v2): 온라인 랭킹(v2) — /api/* 요청은 캐시하지 않고 Network-Only로 항상 최신 데이터
 * rev 2026-12-31 (v1): 최초 릴리스 — 로우폴리 3D 타임어택, 고스트, 에디터, 리버리 차고
 */
const CACHE_NAME = 'polytrack-offline-v3';
const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('polytrack-offline-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 온라인 랭킹 API는 절대 캐시하지 않음 — Network-Only (항상 최신 랭킹)
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            cache.put(req, res.clone());
          }
          return res;
        }).catch(() => {
          if (req.mode === 'navigate') {
            return cache.match('/index.html').then((r) => r || cache.match('/'));
          }
          return new Response('오프라인 상태입니다.', {
            status: 503,
            statusText: 'Offline',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      })
    )
  );
});
