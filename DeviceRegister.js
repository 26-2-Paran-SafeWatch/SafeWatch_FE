// 장치 등록 카드. 장치가 하나도 없으면 목록 위에 뜨고, 헤더의 + DEVICE 로도 연다.
// 장치 코드는 라즈베리파이 설정의 device_id (예: safewatch-dev-001). 등록하면 그 장치가 전에 보낸 이벤트까지 보인다.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api } from './api';
import { Field } from './Login';
import { useTheme } from './styles';

export default function DeviceRegister({ onDone, onCancel }) {
  const { C, s, l } = useTheme();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await api('/api/devices', { method: 'POST', body: JSON.stringify({ code: code.trim(), name: name.trim() || null }) }));
    } catch (e) {
      setError(e.message); // 409 "이미 다른 사용자가 등록한 장치입니다" 등 서버 문구 그대로
      setBusy(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={[s.tag, { color: C.blue }]}>REGISTER DEVICE</Text>
      <Text style={s.riskType}>장치 등록</Text>
      <Text style={[s.meta, { marginBottom: 20 }]}>
        차에 단 SafeWatch 장치의 코드를 입력하세요. 등록하면 그 장치가 감지한 위험이 여기에 표시됩니다.
      </Text>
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
          <Text style={l.switch}>취소</Text>
        </Pressable>
      )}
    </View>
  );
}
