// 웹 푸시 받기 (서비스 워커). 화면이 닫혀 있어도 브라우저가 이 파일을 깨워 알림을 띄운다.
// 서버(PushService)가 보내는 내용: { title, body, url }. url 은 "/?event=<id>" — 누르면 그 이벤트 상세로.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let m = { title: 'SafeWatch', body: '', url: '/' };
  try { m = { ...m, ...e.data.json() }; } catch { /* 내용이 없거나 JSON 이 아님 */ }
  // 아이폰은 받은 푸시를 반드시 바로 보여줘야 한다(안 보이면 권한을 회수함)
  e.waitUntil(self.registration.showNotification(m.title, {
    body: m.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: { url: m.url },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.length > 0) {
      // 이미 열린 화면이 있으면 그 화면에 알려서(App.js) 상세를 연다 — 새로 로딩하지 않는다
      wins[0].postMessage({ type: 'open', url });
      return wins[0].focus();
    }
    return self.clients.openWindow(url);
  })());
});
