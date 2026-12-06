import { Platform } from 'react-native';

// 백엔드 서버 주소 (도메인 + https, 2026-11-19). 바꿀 일이 생기면 여기 한 곳만 고친다.
// 코드를 안 고치고 바꾸려면 실행할 때 덮어쓴다:  EXPO_PUBLIC_API_URL=https://새주소 npx expo start
// 웹 배포 빌드는 EXPO_PUBLIC_API_URL="" 로 만든다 → 화면과 같은 주소의 /api 로 요청 (nginx 가 넘겨줌)
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://safewatch.co.kr';
// 이용약관·개인정보처리방침 (frontend/public/terms.html, 웹과 같은 서버)
export const TERMS_URL = `${API_URL}/terms.html`;

// 로그인하면 받은 토큰. 이후 요청에 자동으로 붙는다.
// 저장소에도 둬서 새로고침·앱을 껐다 켜도 로그인이 유지된다(토큰 2시간 만료는 그대로).
// 웹은 브라우저 저장소, 폰 앱은 기기 보안 저장소(안드로이드 키스토어·아이폰 키체인 — 다른 앱이 못 읽음).
function tokenStore() {
  if (Platform.OS === 'web') return globalThis.localStorage ?? null;
  const SecureStore = require('expo-secure-store');
  return { getItem: SecureStore.getItem, setItem: SecureStore.setItem, removeItem: SecureStore.deleteItemAsync };
}
let store = null;
try { store = tokenStore(); } catch { /* 저장소를 막은 브라우저 */ }
let token = store?.getItem('safewatch.token') ?? null;
export const hasToken = () => !!token;
export const setToken = (t) => {
  token = t;
  t ? store?.setItem('safewatch.token', t) : store?.removeItem('safewatch.token');
};

// 로그인한 상태에서 서버가 401 을 주면(토큰 만료 2시간, 위조 등) 부를 함수. App 이 로그인 화면으로 연결한다.
// 로그인 화면의 "비밀번호 틀림" 401 은 토큰이 없을 때라 여기 걸리지 않는다.
let onExpired = () => {};
export const setOnExpired = (fn) => { onExpired = fn; };

// 서버에 요청을 보내고 JSON 을 돌려준다.
// 실패하면 서버가 보낸 사유 문구를 그대로 에러로 던진다 — 화면에 그대로 띄우면 된다.
// 입력값 검증 실패(400)는 detail 이 뭉뚱그린 문구라, 칸별 사유(errors)의 첫 번째를 쓴다.
export async function api(path, options = {}) {
  const res = await fetch(API_URL + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* JSON 이 아닌 응답 */ }
  if (res.status === 401 && token) {
    setToken(null);
    onExpired();
    throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요');
  }
  // nginx 가 로그인·가입 시도를 IP 당 분당 10번으로 막는다(무차별 대입 방지). 본문이 JSON 이 아니라 여기서 문구를 정한다
  if (res.status === 429) throw new Error('시도가 너무 많습니다. 1분 뒤 다시 시도해 주세요');
  if (!res.ok) {
    const fieldError = body?.errors && Object.values(body.errors)[0];
    throw new Error(fieldError ?? body?.detail ?? `요청 실패 (${res.status})`);
  }
  return body;
}
