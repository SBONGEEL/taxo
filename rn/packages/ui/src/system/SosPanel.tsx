// **زرُّ الطوارئ في الرحلة الجارية** — رسمُ `components/ride/EmergencyT2.tsx` الحاليّ في التطبيقين، والنصوصُ والنداءاتُ ممّن يستعمله.
//
// **ضغطةٌ تفتح ولا تُرسل**: صفٌّ يفتح لوحةً فيها أمران — «نبّه فريق TAXO الآن» و«اتّصل بالطوارئ». فلا تنبيهَ كاذبٌ من لمسةٍ عابرة،
// ولا انتظارَ شبكةٍ قبل الاتّصال بالطوارئ.
//
// **والتنبيهُ بضغطٍ مطوّلٍ ثانيةً واحدة** (أمرُ المالك ١/١/٢٠٢٧: «امنع الضغط بالخطأ… دون تأخير من يحتاجها فعلاً») — يمتلئ الزرُّ تحت الإصبع
// ثمّ يُرسل؛ ومن رفع قبلها يُقال له كيف. والاتّصالُ بالطوارئ بلمسةٍ كما كان. **ومع قارئ الشاشة لمستُه المزدوجةُ ترسل**: لا ضغطَ مطوّلاً هناك.

import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { fonts } from '@taxo/core';

import { LineIcon } from './Icon';
import { Press, Txt } from './primitives';
import { useUi } from './theme';

interface Props {
  open: boolean;
  onToggle: () => void;
  state: 'idle' | 'sending' | 'sent';
  /** رقمُ الطوارئ في دولته من الخادم — و`null` حتى يصل: لا رقمَ يُخمَّن */
  number: string | null;
  error: string | null;
  onAlert: () => void;
  onCall: () => void;
  texts: { title: string; alert: string; sending: string; sent: string; call: string };
  /** فوق سطحٍ داكن (بطاقةُ رحلة الكابتن) */
  onInk?: boolean;
}

export function SosPanel({ open, onToggle, state, number, error, onAlert, onCall, texts, onInk = false }: Props) {
  const ui = useUi();
  const ink = onInk ? '#FFFFFF' : ui.c.text;
  const red = onInk ? '#FF8A7A' : ui.c.danger;
  return (
    <View style={styles.root} testID="trip-sos">
      <Press
        testID="trip-sos-open"
        onPress={onToggle}
        label={texts.title}
        selected={open}
        style={[styles.row, { borderColor: red, backgroundColor: onInk ? 'rgba(255,138,122,0.12)' : ui.c.dangerSoft }]}
      >
        <LineIcon name="shield" size={19} color={red} />
        <Txt color={red} style={styles.rowText}>
          {texts.title}
        </Txt>
      </Press>
      {open ? (
        <View style={styles.panel}>
          {state === 'sent' ? (
            <Txt color={ink} style={styles.line} testID="trip-sos-sent">
              {texts.sent}
            </Txt>
          ) : (
            <HoldToSend ink={ink} label={texts.alert} busy={state === 'sending'} busyLabel={texts.sending} onDone={onAlert} />
          )}
          {number ? (
            <Press testID="trip-sos-call" onPress={onCall} label={`${texts.call} ${number}`} style={[styles.action, styles.ghost, { borderColor: onInk ? 'rgba(255,255,255,0.3)' : ui.c.line }]}>
              <LineIcon name="phone" size={18} color={ink} />
              <Txt color={ink} style={styles.actionText}>
                {`${texts.call} ${number}`}
              </Txt>
            </Press>
          ) : null}
          {error ? (
            <Txt color={red} style={styles.line} testID="trip-sos-error">
              {error}
            </Txt>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** ثانيةٌ واحدة: أطولُ من لمسةٍ عابرة، وأقصرُ من أن تؤخّر محتاجاً */
const HOLD_MS = 1000;

function HoldToSend({ label, busy, busyLabel, ink, onDone }: { label: string; busy: boolean; busyLabel: string; ink: string; onDone: () => void }) {
  const ui = useUi();
  const fill = useRef(new Animated.Value(0)).current;
  const [hint, setHint] = useState(false);
  const [reader, setReader] = useState(false);
  const holding = useRef(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => alive && setReader(on)).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const start = () => {
    if (busy || reader) return;
    holding.current = true;
    setHint(false);
    Animated.timing(fill, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => {
      if (!finished || !holding.current) return;
      holding.current = false;
      fill.setValue(0);
      onDone();
    });
  };
  const stop = () => {
    if (!holding.current) return;
    holding.current = false;
    fill.stopAnimation();
    Animated.timing(fill, { toValue: 0, duration: 160, useNativeDriver: true }).start();
    setHint(true);
  };
  return (
    <View style={styles.hold}>
      <Pressable
        testID="trip-sos-alert"
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPressIn={start}
        onPressOut={stop}
        onPress={reader ? onDone : undefined}
        // الإصبعُ يرتجف: لا يُلغى بانزلاقٍ خارج الزرّ قليلاً
        pressRetentionOffset={40}
        style={[styles.action, styles.holdButton, { backgroundColor: ui.c.danger }]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.fill, { transform: [{ scaleX: fill }] }]} />
        <Txt color={ui.c.onDanger} style={styles.actionText}>
          {busy ? busyLabel : label}
        </Txt>
      </Pressable>
      {busy ? null : (
        <Txt color={ink} style={[styles.line, hint ? styles.strong : null]} testID="trip-sos-hold">
          {ui.pick('اضغط مطوّلاً ثانية واحدة حتى يُرسل', 'Maintenez appuyé une seconde pour envoyer')}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hold: { gap: 5 },
  holdButton: { overflow: 'hidden' },
  fill: { backgroundColor: 'rgba(0,0,0,0.28)' },
  strong: { fontFamily: fonts.bold },
  root: { marginTop: 10, gap: 8 },
  row: { height: 46, borderRadius: 17, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rowText: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  panel: { gap: 8 },
  action: { minHeight: 52, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  ghost: { borderWidth: 1.5 },
  actionText: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 21 },
  line: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
