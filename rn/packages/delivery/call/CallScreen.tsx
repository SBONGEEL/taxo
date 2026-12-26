// **شاشةُ المكالمة** — رأسُ «إكس» يملأ الشاشة، والطرفُ الآخر في وسط الشريطين، وتحته ما يفعله الآن. وزرُّ رجوع الهاتف ينهيها ولا يخفيها.
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { Mark, type MarkName } from '../kit/icons';
import { useLook } from '../kit/look';
import { N, T } from '../kit/text';
import { Ribbon } from '../kit/X';
import type { Current, Phase } from './Calls';

const STATE: Record<Exclude<Phase, 'on' | 'over'>, string> = {
  calling: 'نتصل الآن…',
  ringing: 'يرن عنده…',
  incoming: 'يتصل بك',
  joining: 'نصلكما ببعض…',
};
const GREEN = '#157A4C';
const RED = '#C62F2F';

function useClock(since: number | null): string {
  const [, tick] = useState(0);
  useEffect(() => {
    if (since === null) return;
    const every = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(every);
  }, [since]);
  const all = since === null ? 0 : Math.floor((Date.now() - since) / 1000);
  return `${String(Math.floor(all / 60)).padStart(2, '0')}:${String(all % 60).padStart(2, '0')}`;
}

interface Props {
  call: Current;
  onAccept: () => void;
  onHangUp: () => void;
  onMute: () => void;
}

export function CallScreen({ call, onAccept, onHangUp, onMute }: Props) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const time = useClock(call.since);
  // شاشةٌ انطفأت توقف التطبيق، وأندرويد يكتم ميكروفونَ تطبيقٍ متوقّف
  useKeepAwake();
  useEffect(() => {
    const held = BackHandler.addEventListener('hardwareBackPress', () => {
      onHangUp();
      return true;
    });
    return () => held.remove();
  }, [onHangUp]);
  const { phase } = call;
  const words = phase === 'over' ? call.words : phase === 'on' ? (call.weak ? 'الشبكة ضعيفة…' : null) : STATE[phase];
  const box = { w: 220, h: 260 };
  return (
    <View testID="call" accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.all, { backgroundImage: look.header, paddingTop: insets.top + 34, paddingBottom: Math.max(insets.bottom, 16) + 28 }]}>
      <View style={styles.head}>
        <T as="chipOn" color={ui.c.onHeader} center>
          مكالمة من داخل التطبيق
        </T>
        {call.orderNo === null ? null : <N size={13} color={ui.c.onHeader}>{`⁦#${call.orderNo}⁩`}</N>}
      </View>
      <View style={styles.middle}>
        <View style={{ width: box.w, height: box.h }} pointerEvents="none">
          <Ribbon box={box} width={44} length={290} angle={40} paint={look.ribInk} shadow={look.ribShadow} />
          <Ribbon box={box} width={44} length={290} angle={-40} paint={look.ribWhite} shadow={look.ribShadow} />
          <View style={[styles.face, { backgroundColor: ui.c.surface, boxShadow: look.plateShadow }]}>
            <T as="hero" style={styles.letter}>
              {call.name.trim().slice(0, 1)}
            </T>
          </View>
        </View>
        <T as="hero" color={ui.c.onHeader} center numberOfLines={2} accessibilityRole="header">
          {call.name}
        </T>
        <View accessibilityLiveRegion="polite" style={styles.words}>
          {words === null ? (
            <N size={20} color={ui.c.onHeader}>
              {time}
            </N>
          ) : (
            <T as="sub" color={ui.c.onHeader} center>
              {words}
            </T>
          )}
        </View>
      </View>
      <View style={styles.buttons}>
        {phase === 'incoming' ? (
          <>
            <Big label="رد" paint={GREEN} icon="phone" onPress={onAccept} />
            <Big label="رفض" paint={RED} icon="close" onPress={onHangUp} />
          </>
        ) : phase === 'over' ? (
          <Big label="إغلاق" paint={look.bar} icon="close" onPress={onHangUp} />
        ) : (
          <>
            {phase === 'on' ? <Big label={call.muted ? 'افتح صوتي' : 'اكتم صوتي'} paint={look.bar} mark={call.muted ? 'micOff' : 'mic'} on={call.muted} onPress={onMute} /> : null}
            <Big label={phase === 'on' ? 'إنهاء' : 'إلغاء'} paint={RED} icon="close" onPress={onHangUp} />
          </>
        )}
      </View>
    </View>
  );
}

function Big({ label, paint, icon, mark, on, onPress }: { label: string; paint: string; icon?: 'phone' | 'close'; mark?: MarkName; on?: boolean; onPress: () => void }) {
  const ui = useUi();
  const color = on ? '#14161A' : '#FFFFFF';
  return (
    <View style={styles.big}>
      <Press label={label} onPress={onPress} style={[styles.disc, { backgroundColor: on ? '#FFFFFF' : paint }]}>
        {mark ? <Mark name={mark} size={28} color={color} /> : icon ? <LineIcon name={icon} size={28} color={color} /> : null}
      </Press>
      <T as="chipOn" color={ui.c.onHeader} center>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, zIndex: 50, elevation: 50 },
  head: { alignItems: 'center', gap: 2 },
  middle: { alignItems: 'center', alignSelf: 'stretch' },
  face: { position: 'absolute', left: 50, top: 70, width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 44, lineHeight: 66 },
  words: { minHeight: 54, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 44 },
  big: { alignItems: 'center', gap: 8, minWidth: 92 },
  // حلقةٌ بيضاء: الأحمرُ وحدَه يذوب في رأسٍ برتقاليّ
  disc: { width: 72, height: 72, borderRadius: 36, borderWidth: 2.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
