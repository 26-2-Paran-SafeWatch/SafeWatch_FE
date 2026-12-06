import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Animated, Easing, FlatList, Linking, Pressable, RefreshControl, Text, View } from 'react-native';
import { TERMS_URL, api, hasToken, setOnExpired, setToken } from './api';
import { ND, formatTime, hhmm, levelOf, riskOf, statusOf, useLoop } from './common';
import DeviceRegister from './DeviceRegister';
import EventDetail from './EventDetail';
import Landing from './Landing';
import Login from './Login';
import { disablePush, enablePush, onOpenEvent, pushState } from './push';
import { THEMES, ThemeContext, useTheme, useTimeMode } from './styles';

// 숫자가 바뀌면 이전 값에서 새 값까지 올라가며 보여준다.
function useCountUp(target, ms = 900) {
  const [value, setValue] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const from = current.current;
    const start = Date.now();
    let raf;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / ms);
      current.current = Math.round(from + (target - from) * (1 - (1 - p) ** 3));
      setValue(current.current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

function LiveBadge({ ok }) {
  const { C, s } = useTheme();
  const v = useLoop(800);
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] });
  return (
    <View style={s.live}>
      <Animated.View style={[s.liveDot, { backgroundColor: ok ? C.green : C.red, opacity }]} />
      <Text style={s.liveText}>{ok ? 'LIVE' : 'OFFLINE'}</Text>
    </View>
  );
}

function ErrorBanner({ message }) {
  const { s } = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, useNativeDriver: ND }).start(); }, []);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] });
  return (
    <Animated.View style={[s.error, { opacity: v, transform: [{ translateY }] }]}>
      <Text style={s.errorText}>서버에 연결할 수 없습니다 — {message}</Text>
    </Animated.View>
  );
}

function Stat({ value, label }) {
  const { s } = useTheme();
  return (
    <View style={s.stat}>
      <Text style={s.statNum}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

// 알림 버튼 글자. unsupported(푸시 안 되는 브라우저)면 버튼을 숨긴다.
const ALERT_LABEL = { on: 'ALERT ON', off: 'ALERT OFF', denied: 'ALERT 차단됨', 'ios-install': 'ALERT' };

function Header({ events, error, user, onLogout, onAddDevice, alert, onAlert }) {
  const { C, s } = useTheme();
  const list = events ?? [];
  const unreviewed = useCountUp(list.filter((e) => e.status === 'new').length);
  const total = useCountUp(list.length);
  const max = useCountUp(list.reduce((m, e) => Math.max(m, e.riskScore), 0));
  return (
    <View>
      <View style={s.top}>
        <Text style={s.brand}>SAFEWATCH</Text>
        <LiveBadge ok={!error} />
      </View>
      <View style={s.userRow}>
        <Text style={s.userName}>{user.displayName ?? user.email}</Text>
        <View style={{ flexDirection: 'row', gap: 18 }}>
          {ALERT_LABEL[alert] && (
            <Pressable onPress={onAlert} hitSlop={8}>
              <Text style={[s.logout, alert === 'on' && { color: C.green }]}>{ALERT_LABEL[alert]}</Text>
            </Pressable>
          )}
          <Pressable onPress={onAddDevice} hitSlop={8}>
            <Text style={s.logout}>DEVICES</Text>
          </Pressable>
          <Pressable onPress={onLogout} hitSlop={8}>
            <Text style={s.logout}>LOGOUT</Text>
          </Pressable>
        </View>
      </View>
      {error && <ErrorBanner message={error} />}
      <View style={s.hero}>
        <Text style={s.heroNum}>{unreviewed}</Text>
        <Text style={s.heroLabel}>미확인 위험 · UNREVIEWED</Text>
      </View>
      <View style={s.stats}>
        <Stat value={total} label="TOTAL" />
        <View style={s.statDivider} />
        <Stat value={max} label="MAX RISK" />
        <View style={s.statDivider} />
        {/* 서버가 받은 시각 최신순으로 주므로 첫 번째가 가장 최근 */}
        <Stat value={list[0] ? hhmm(list[0].detectedAt) : '--:--'} label="LAST" />
      </View>
      <Text style={s.section}>RECENT EVENTS</Text>
    </View>
  );
}

// 맨 아래 — 약관 링크와 회원 탈퇴(두 번 눌러야 실행)
function Footer({ onDeleted }) {
  const { C, s } = useTheme();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (!confirm) return setConfirm(true);
    setBusy(true);
    try {
      await disablePush().catch(() => {});
      await api('/api/auth/me', { method: 'DELETE' });
      onDeleted();
    } catch (e) {
      window.alert(e.message);
      setBusy(false);
      setConfirm(false);
    }
  };
  return (
    <View style={{ alignItems: 'center', marginTop: 40, gap: 14 }}>
      <Text style={s.logout} onPress={() => Linking.openURL(TERMS_URL)}>이용약관 · 개인정보처리방침</Text>
      {confirm && <Text style={[s.meta, { color: C.red, textAlign: 'center' }]}>계정과 내 장치의 감지 기록·영상·신고 기록이 모두 삭제되며 되돌릴 수 없습니다.</Text>}
      <Pressable onPress={remove} disabled={busy} hitSlop={8}>
        <Text style={[s.logout, { color: confirm ? C.red : C.faint }]}>{busy ? '…' : confirm ? '정말 탈퇴' : '회원 탈퇴'}</Text>
      </Pressable>
    </View>
  );
}

function Skeleton() {
  const { s } = useTheme();
  const v = useLoop(700);
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.8] });
  return [0, 1, 2].map((i) => <Animated.View key={i} style={[s.card, s.skeleton, { opacity }]} />);
}

// fresh: 화면을 연 뒤에 새로 들어온 이벤트. 맨 위로 미끄러져 들어오며 빨갛게 번쩍인다.
function EventCard({ event, index, fresh, deviceName, onPress }) {
  const { s } = useTheme();
  const enter = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(fresh ? 0.35 : 0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const level = levelOf(event);
  const color = level.color;
  const risk = riskOf(event);
  const status = statusOf(event);
  // 위험도 높은데 아직 확인 안 한 것만 숨쉬듯 빛난다
  const hot = event.riskLevel === 'high' && event.status === 'new';
  const pulse = useLoop(1000, hot);

  useEffect(() => {
    const delay = fresh ? 0 : Math.min(index, 8) * 90; // 처음 열 때 위에서부터 차례로
    const out = Easing.out(Easing.cubic);
    Animated.timing(enter, { toValue: 1, duration: 550, delay, easing: out, useNativeDriver: ND }).start();
    Animated.timing(bar, { toValue: event.riskScore, duration: 1100, delay: delay + 250, easing: out, useNativeDriver: false }).start();
    if (fresh) Animated.timing(flash, { toValue: 0, duration: 1800, useNativeDriver: ND }).start();
  }, []);

  const pressTo = (toValue) => Animated.spring(press, { toValue, speed: 40, bounciness: 6, useNativeDriver: ND }).start();
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [fresh ? -30 : 28, 0] });

  return (
    <Pressable onPress={onPress} onPressIn={() => pressTo(0.97)} onPressOut={() => pressTo(1)}>
      <Animated.View style={[s.card, { opacity: enter, transform: [{ translateY }, { scale: press }] }]}>
        <Animated.View pointerEvents="none" style={[s.flash, { opacity: flash }]} />
        <View style={s.cardRow}>
          <View style={s.scoreBox}>
            {hot && (
              <Animated.View
                style={[s.ping, {
                  borderColor: color,
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.25] }) }],
                }]}
              />
            )}
            <Text style={[s.scoreNum, { color }]}>{event.riskScore}</Text>
          </View>
          <View style={s.body}>
            <Text style={[s.tag, { color }]}>{risk.tag}</Text>
            <Text style={s.riskType}>{risk.label}</Text>
            <Text style={s.meta}>{level.label} · {formatTime(event.detectedAt)}{deviceName ? ` · ${deviceName}` : ''}</Text>
          </View>
          <View style={[s.pill, { borderColor: status.color }]}>
            <Text style={[s.pillText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>
        <View style={s.track}>
          <Animated.View
            style={[s.fill, { backgroundColor: color, width: bar.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]}
          />
        </View>
      </Animated.View>
    </Pressable>
  );
}

function Events({ user, onLogout, onDeleted }) {
  const { C, s } = useTheme();
  const [events, setEvents] = useState(null); // null = 아직 한 번도 못 받음 (로딩 중)
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [openId, setOpenId] = useState(null); // 상세 화면에 띄운 이벤트 id
  const [devices, setDevices] = useState(null); // 내 장치. 서버는 내 장치가 보낸 이벤트만 준다
  const [adding, setAdding] = useState(false); // DEVICES 로 내 장치 카드를 연 상태
  const known = useRef(null); // 지금까지 받은 이벤트 id
  const fresh = useRef(new Set()); // 첫 로딩 이후에 새로 생긴 id

  // 장치는 바뀔 일이 드물어 처음 한 번만 받는다(5초 갱신에 넣지 않음)
  useEffect(() => { api('/api/devices').then(setDevices).catch(() => {}); }, []);
  const noDevice = devices?.length === 0;
  const deviceOf = (event) => devices?.find((d) => d.id === event.deviceId); // 이벤트에 장치 이름을 붙여 보여준다

  // 푸시 알림 상태 + 알림을 눌러 들어오면 그 이벤트 상세를 연다
  const [alert, setAlert] = useState(null);
  useEffect(() => {
    pushState().then(setAlert);
    return onOpenEvent(setOpenId);
  }, []);
  const onAlert = async () => {
    if (alert === 'ios-install') {
      return window.alert('아이폰은 사파리의 공유 버튼 → "홈 화면에 추가"로 설치한 뒤, 홈 화면의 SafeWatch 에서 알림을 켜세요. (iOS 16.4 이상)');
    }
    if (alert === 'denied') return window.alert('알림이 차단되어 있습니다. 브라우저(또는 아이폰 설정 → 알림)에서 SafeWatch 알림을 허용해 주세요.');
    if (alert === 'on') {
      await disablePush();
      return setAlert('off');
    }
    try {
      await enablePush();
      setAlert('on');
    } catch (e) {
      window.alert(e.message);
      setAlert(await pushState());
    }
  };

  const load = useCallback(async () => {
    try {
      const data = await api('/api/events');
      if (known.current) data.forEach((e) => !known.current.has(e.id) && fresh.current.add(e.id));
      known.current = new Set(data.map((e) => e.id));
      setEvents(data);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
    // ponytail: 5초마다 다시 받아오는 방식. FCM 푸시가 붙으면 푸시 받을 때만 받아오도록 바꾼다.
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const opened = events?.find((e) => e.id === openId);

  return (
    <View style={s.screen}>
      <FlatList
        data={events ?? []}
        keyExtractor={(e) => e.id}
        renderItem={({ item, index }) => (
          <EventCard event={item} index={index} fresh={fresh.current.has(item.id)} deviceName={deviceOf(item)?.name}
            onPress={() => setOpenId(item.id)} />
        )}
        ListHeaderComponent={(
          <>
            <Header events={events} error={error} user={user} onLogout={onLogout} onAddDevice={() => setAdding(true)}
              alert={alert} onAlert={onAlert} />
            {(noDevice || adding) && (
              <DeviceRegister
                devices={devices}
                onCancel={noDevice ? null : () => setAdding(false)}
                onDone={(device) => {
                  // 같은 코드를 다시 등록하면(이름 변경) 기존 것을 갈아끼운다
                  setDevices((list) => [...(list ?? []).filter((x) => x.id !== device.id), device]);
                  setAdding(false);
                  load(); // 등록 전에 그 장치가 보낸 이벤트까지 바로 보인다
                }}
                onReleased={(device) => {
                  setDevices((list) => list.filter((x) => x.id !== device.id));
                  setEvents((list) => list?.filter((e) => e.deviceId !== device.id) ?? list); // 서버에서도 지워졌다
                }}
              />
            )}
          </>
        )}
        ListEmptyComponent={events === null
          ? !error && <Skeleton />
          : <Text style={s.empty}>{noDevice ? '장치를 등록하면 감지된 위험이 여기에 표시됩니다.' : '아직 감지된 위험이 없습니다.'}</Text>}
        ListFooterComponent={<Footer onDeleted={onDeleted} />}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.dim} />}
      />
      {/* 목록에서 찾아 넘기므로 5초 갱신으로 상태가 바뀌어도 상세 화면에 반영된다 */}
      {opened && (
        <EventDetail
          event={opened}
          device={deviceOf(opened)}
          onBack={() => setOpenId(null)}
          onChange={(updated) => setEvents((list) => list.map((e) => (e.id === updated.id ? updated : e)))}
        />
      )}
    </View>
  );
}

// 화면 순서: 소개 → 로그인 → 이벤트 목록
// 테마는 시각으로 정한다: 06:00~18:00 주간, 그 외 야간 (styles.js 의 useTimeMode)
export default function App() {
  const mode = useTimeMode();
  const [user, setUser] = useState(null);
  // 로그인 전: 'landing' | 'login'. 저장된 토큰이 있으면 'restoring' 으로 시작해 /me 로 로그인을 이어간다.
  const [screen, setScreen] = useState(hasToken() ? 'restoring' : 'landing');

  useEffect(() => {
    if (!hasToken()) return;
    // 만료·위조면 api 가 401 → onExpired 로 로그인 화면. 서버에 못 닿으면 소개 화면.
    api('/api/auth/me').then(setUser).catch(() => setScreen((s) => (s === 'restoring' ? 'landing' : s)));
  }, []);

  // 로그아웃 전에 이 기기의 푸시 등록부터 지운다(토큰이 있어야 서버에 지울 수 있음) — 다음 사람에게 내 알림이 가지 않게
  const logout = () => disablePush().finally(() => { setToken(null); setUser(null); setScreen('landing'); });
  const deleted = () => { setToken(null); setUser(null); setScreen('landing'); };
  // 토큰이 만료되면 소개 화면이 아니라 바로 로그인 화면으로
  setOnExpired(() => { setUser(null); setScreen('login'); });

  return (
    <ThemeContext.Provider value={THEMES[mode]}>
      {user ? <Events user={user} onLogout={logout} onDeleted={deleted} />
        : screen === 'restoring' ? null
        : screen === 'login' ? <Login onBack={() => setScreen('landing')} onLogin={setUser} />
        : <Landing onStart={() => setScreen('login')} />}
      {/* 상태바 글씨는 바탕과 반대 색 */}
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    </ThemeContext.Provider>
  );
}
