// **زرُّ الطوارئ في الرحلة الجارية** — رسمُ `components/ride/EmergencyT2.tsx` الحاليّ في التطبيقين، والنصوصُ والنداءاتُ ممّن يستعمله.
//
// **ضغطةٌ تفتح ولا تُرسل**: صفٌّ يفتح لوحةً فيها أمران — «نبّه فريق TAXO الآن» و«اتّصل بالطوارئ». فلا تنبيهَ كاذبٌ من لمسةٍ عابرة،
// ولا انتظارَ شبكةٍ قبل الاتّصال بالطوارئ.

import { StyleSheet, View } from 'react-native';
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
            <Press testID="trip-sos-alert" disabled={state === 'sending'} onPress={onAlert} label={texts.alert} style={[styles.action, { backgroundColor: ui.c.danger }]}>
              <Txt color={ui.c.onDanger} style={styles.actionText}>
                {state === 'sending' ? texts.sending : texts.alert}
              </Txt>
            </Press>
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

const styles = StyleSheet.create({
  root: { marginTop: 10, gap: 8 },
  row: { height: 46, borderRadius: 17, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rowText: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  panel: { gap: 8 },
  action: { minHeight: 52, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  ghost: { borderWidth: 1.5 },
  actionText: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 21 },
  line: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
