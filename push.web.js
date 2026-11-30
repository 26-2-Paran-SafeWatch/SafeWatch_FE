// 푸시 알림 켜기·끄기 — 웹(홈 화면 웹앱·브라우저). 안드로이드 앱은 push.native.js (같은 함수 이름, Metro 가 플랫폼별로 고른다).
//
// 흐름: 서비스 워커(public/sw.js) 등록 → 사용자가 버튼을 누르면 브라우저에 구독 요청(권한 창) → 받은 구독 정보를 서버에 등록
// 서버는 등록 직후 확인 알림을 하나 보내고, 이후 내 장치의 새 위험 이벤트(주의·높음)를 보낸다.
import { Platform } from 'react-native';
import { api } from './api';

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const supported = web && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// 아이폰·아이패드는 홈 화면에 추가해서 연 웹앱에서만 푸시가 된다(iOS 16.4+)
const ios = web && /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = web && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);

let ready = null; // { reg, key } — 버튼을 누른 순간 바로 구독하려고 미리 준비해 둔다

// 'on' | 'off' | 'denied' | 'ios-install' | 'unsupported'
export async function pushState() {
  if (ios && !standalone) return 'ios-install';
  if (!supported) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    if (!ready) ready = api('/api/push/vapid-public-key').then(({ publicKey }) => ({ reg, key: toBytes(publicKey) }));
    const sub = await reg.pushManager.getSubscription();
    if (sub) await register(sub); // 다른 계정으로 로그인했을 수 있어서 이 기기를 지금 계정으로 다시 등록
    return sub ? 'on' : 'off';
  } catch {
    return 'unsupported';
  }
}

// 버튼에서 부른다. 사파리는 사용자 동작 직후에만 권한 창을 띄우므로 구독 요청을 맨 먼저 한다.
export async function enablePush() {
  const { reg, key } = await ready;
  let sub;
  try {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  } catch {
    throw new Error(Notification.permission === 'denied'
      ? '알림이 차단되어 있습니다. 브라우저(또는 아이폰 설정 → 알림)에서 SafeWatch 알림을 허용해 주세요'
      : '알림을 켜지 못했습니다');
  }
  await register(sub);
}

// 로그아웃할 때 — 이 기기로 남의(다음에 로그인할 사람의) 알림이 오지 않게 서버와 브라우저 양쪽에서 지운다.
export async function disablePush() {
  if (!supported) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api('/api/push/subscriptions', { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

// 알림을 눌렀을 때 열 이벤트 id. 화면이 닫혀 있었으면 주소(?event=)로, 열려 있었으면 서비스 워커 메시지로 온다.
export function onOpenEvent(open) {
  if (!web) return () => {};
  const fromUrl = (url) => new URL(url, location.origin).searchParams.get('event');
  const first = fromUrl(location.href);
  if (first) {
    open(first);
    history.replaceState(null, '', '/'); // 새로고침해도 다시 열리지 않게
  }
  if (!supported) return () => {};
  const onMessage = (e) => e.data?.type === 'open' && fromUrl(e.data.url) && open(fromUrl(e.data.url));
  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => navigator.serviceWorker.removeEventListener('message', onMessage);
}

function register(sub) {
  const { endpoint, keys } = sub.toJSON();
  return api('/api/push/subscriptions', { method: 'POST', body: JSON.stringify({ kind: 'web', endpoint, keys }) });
}

// VAPID 공개 키(base64url) → 브라우저가 받는 바이트 배열
function toBytes(b64url) {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
