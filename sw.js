/* KOREA FM 라디오 — Service Worker */
// ★ index.html이 sw.js?v=타임스탬프 로 등록하므로
//    이 파일 자체는 버전 관리 불필요 — 배포마다 자동으로 새 SW로 인식됨
// ★ v2.8.88 — 캐시 버전을 v2로 올려 새 index.html이 즉시 갱신되게 하고,
//    스트리밍 세그먼트(.aac·.m4s·.mp4·.m3u8·.ts 등)와 중계 서버 응답은 캐시에 잡히지 않게 함
const CACHE = 'kr-radio-cache-v2';
const SHELL = ['/'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting()) // 새 SW 즉시 활성화 대기
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(
        ks.filter(k => k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim()) // 열린 탭 즉시 제어
  );
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);

  // 스트리밍/외부 리소스는 캐시 없이 네트워크 직접 사용
  const passThrough = [
    'febc.net', 'bsod.kr', 'ebs.co.kr',
    'firebase', 'gstatic.com', 'googleapis.com',
    'cdnjs.cloudflare.com',
    'workers.dev' // ★ v2.8.88 — 기본 중계 서버(fm-relay) 응답은 캐시하지 않음
  ].some(h => u.hostname.includes(h)) ||
  u.pathname === '/api/stream' ||                                   // ★ v2.8.88 — 자체 중계 함수 응답 비캐시
  /\.(m3u8|ts|aac|m4s|mp4|mp3|m4a|ogg|cmfv|cmfa|pls)$/i.test(u.pathname);

  if (passThrough || e.request.cache === 'no-store') { // ★ v2.8.88 — no-store 요청(중계·주소 조회)도 비캐시
    e.respondWith(fetch(e.request));
    return;
  }

  // 네트워크 우선 — 성공 시 캐시 갱신, 실패 시 캐시 fallback
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r && r.status === 200 && r.type !== 'opaque') {
        const c = r.clone();
        caches.open(CACHE).then(ca => ca.put(e.request, c));
      }
      return r;
    }).catch(() => caches.match(e.request))
  );
});

// index.html에서 postMessage({ type: 'SKIP_WAITING' }) 수신 시 즉시 교체
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
