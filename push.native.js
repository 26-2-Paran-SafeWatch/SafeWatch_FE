// 푸시 알림 켜기·끄기 — 안드로이드 앱. 웹은 push.web.js (같은 함수 이름, Metro 가 플랫폼별로 고른다).
//
// 흐름: 알림 권한 → Expo 푸시 토큰(ExponentPushToken[...]) → 서버에 등록(kind: expo)
// 서버(PushService)가 Expo 푸시 서버로 보내면 Expo 가 FCM 으로 폰에 전달한다. 서버는 등록 직후 확인 알림을 하나 보낸다.
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

// 앱을 보고 있을 때 온 알림도 위에 띄운다(기본값은 앱이 열려 있으면 숨김)
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let token = null;

async function getToken() {
  if (Platform.OS === 'android') {
    // 서버는 채널을 지정하지 않는다 → 'default' 채널로 온다. 중요도 높음 = 화면 위에 팝업 + 소리
    await Notifications.setNotificationChannelAsync('default', {
      name: '위험 운전 알림',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

function register() {
  return api('/api/push/subscriptions', { method: 'POST', body: JSON.stringify({ kind: 'expo', endpoint: token }) });
}

// 'on' | 'off' | 'denied' | 'unsupported'
export async function pushState() {
  try {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return canAskAgain ? 'off' : 'denied';
    token = await getToken();
    await register(); // 다른 계정으로 로그인했을 수 있어서 이 폰을 지금 계정으로 다시 등록
    return 'on';
  } catch {
    return 'unsupported';
  }
}

export async function enablePush() {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') throw new Error('알림 권한이 거부되었습니다. 설정 → 앱 → SafeWatch → 알림에서 허용해 주세요');
  token = await getToken();
  await register();
}

// 로그아웃할 때 — 이 폰으로 다음 사람에게 내 알림이 가지 않게
export async function disablePush() {
  if (!token) return;
  await api('/api/push/subscriptions', { method: 'DELETE', body: JSON.stringify({ endpoint: token }) }).catch(() => {});
  token = null;
}

// 알림을 눌렀을 때 열 이벤트 id. 서버가 data.url 에 "/?event=<id>" 를 넣어 보낸다.
export function onOpenEvent(open) {
  const idOf = (response) => (response?.notification.request.content.data?.url ?? '').match(/[?&]event=([0-9a-f-]+)/)?.[1];
  const first = idOf(Notifications.getLastNotificationResponse()); // 꺼져 있던 앱을 알림으로 연 경우
  if (first) {
    open(first);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener((r) => idOf(r) && open(idOf(r)));
  return () => sub.remove();
}
