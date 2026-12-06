// 내 장치 카드 — 등록한 장치 목록(해제) + 새 장치 등록. 장치가 하나도 없으면 목록 위에 뜨고, 헤더의 DEVICES 로도 연다.
// 장치 코드 = 라즈베리파이 설정의 device_id (예: safewatch-dev-001). 서버가 모르는 코드는 등록되지 않는다(404).
// 등록하면 그 장치가 전에 보낸 이벤트까지 보이고, 해제하면 알림이 멈추고 그 장치의 기록·영상이 지워진다(다음 주인에게 안 보이게).
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api } from './api';
import { Field } from './Login';
import { useTheme } from './styles';

function DeviceRow({ device, onReleased }) {
  const { C, s } = useTheme();
  const [confirm, setConfirm] = useState(false); // 한 번 더 눌러야 해제 (실수 방지)
  const [busy, setBusy] = useState(false);
  const release = async () => {
    if (!confirm) return setConfirm(true);
    setBusy(true);
    try {
      await api(`/api/devices/${device.id}`, { method: 'DELETE' });
      onReleased(device);
    } catch {
      setBusy(false);
      setConfirm(false);
    }
  };
  return (
    <View style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
      <View style={s.cardRow}>
        <View style={s.body}>
          <Text style={[s.riskType, { fontSize: 16 }]}>{device.name}</Text>
          <Text style={[s.meta, { marginTop: 2 }]}>{device.code}</Text>
        </View>
        <Pressable onPress={release} disabled={busy} hitSlop={8}>
          <Text style={[s.logout, { color: confirm ? C.red : C.dim }]}>{busy ? '…' : confirm ? '정말 해제' : '해제'}</Text>
        </Pressable>
      </View>
      {confirm && <Text style={[s.meta, { color: C.red }]}>해제하면 이 장치의 감지 기록과 영상이 삭제됩니다.</Text>}
    </View>
  );
}

export default function DeviceRegister({ devices, onDone, onReleased, onCancel }) {
  const { C, s, l } = useTheme();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const mine = devices ?? [];

  const submit = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await api('/api/devices', { method: 'POST', body: JSON.stringify({ code: code.trim(), name: name.trim() || null }) }));
      setCode('');
      setName('');
    } catch (e) {
      setError(e.message); // 404 모르는 코드 / 409 남의 장치 — 서버 문구 그대로
    }
    setBusy(false);
  };

  return (
    <View style={s.card}>
      <Text style={[s.tag, { color: C.blue }]}>MY DEVICES</Text>
      <Text style={s.riskType}>내 장치</Text>
      {mine.length === 0 ? (
        <Text style={[s.meta, { marginBottom: 20 }]}>
          차에 단 SafeWatch 장치의 코드를 입력하세요. 등록하면 그 장치가 감지한 위험이 여기에 표시되고 알림이 옵니다.
          {'\n'}코드는 장치 설정의 device_id 입니다 (예: safewatch-dev-001).
        </Text>
      ) : (
        <View style={{ marginTop: 8, marginBottom: 20 }}>
          {mine.map((d) => <DeviceRow key={d.id} device={d} onReleased={onReleased} />)}
        </View>
      )}
      <Field label="DEVICE CODE" placeholder="safewatch-dev-001" value={code} onChangeText={setCode} />
      <Field label="NAME" placeholder="이름 (선택) — 예: 내 차" value={name} onChangeText={setName}
        onSubmitEditing={submit} returnKeyType="go" />
      {error && <Text style={l.formError}>{error}</Text>}
      <Pressable onPress={submit} disabled={busy || !code.trim()}>
        {({ pressed }) => (
          <View style={[l.submit, (pressed || busy || !code.trim()) && { opacity: 0.5 }]}>
            <Text style={l.submitText}>{busy ? '잠시만요…' : '등록하기'}</Text>
          </View>
        )}
      </Pressable>
      {onCancel && (
        <Pressable onPress={onCancel} hitSlop={8}>
          <Text style={l.switch}>닫기</Text>
        </Pressable>
      )}
    </View>
  );
}
