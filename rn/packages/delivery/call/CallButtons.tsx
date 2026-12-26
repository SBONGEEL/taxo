// **زرّا الاتصال** — من داخل التطبيق أوّلاً، والعاديُّ بجانبه (قرارُ المالك ٢٦/١٢). ولا يُرسم زرٌّ لا يعمل: الأوّلُ حيث يسمح الخادم، والثاني حيث يوجد رقم.
import { Linking, StyleSheet, View } from 'react-native';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { Mark } from '../kit/icons';
import { useLook } from '../kit/look';
import { Line } from '../kit/rows';
import { useCalls } from './Calls';
import type { Party } from './types';

const WHO: Record<Party, string> = { customer: 'الزبون', store: 'المتجر', captain: 'الكابتن' };

const dial = (phone: string) => void Linking.openURL(`tel:${phone}`).catch(() => undefined);

interface Props {
  orderId: string;
  to: Party;
  name: string;
  phone: string | null;
  /** من يسمح الخادمُ بمكالمته الآن (`calls` في الطلب) */
  calls: readonly Party[] | undefined;
}

function useInApp({ orderId, to, name, calls }: Props): (() => void) | null {
  const held = useCalls();
  return held !== null && calls?.includes(to) ? () => held.start(orderId, to, name) : null;
}

/** دائرتان. `ink`: فوق الشريط الأسود. `soft`: العاديُّ هادئٌ ولو وحدَه — في شاشاتٍ زرُّها الأوّلُ غيرُه */
export function CallButtons(props: Props & { ink?: boolean; soft?: boolean }) {
  const { to, phone, ink } = props;
  const ui = useUi();
  const look = useLook();
  const inApp = useInApp(props);
  if (inApp === null && !phone) return null;
  const quiet = { backgroundColor: ink ? look.barSoft : ui.c.sunken };
  const second = inApp !== null || props.soft;
  const lead = { backgroundColor: ink ? '#F05A28' : ui.c.accent };
  return (
    <View style={styles.two}>
      {inApp ? (
        <Press testID={`call-app-${to}`} label={`مكالمة من التطبيق مع ${WHO[to]}`} onPress={inApp} style={[styles.disc, lead]}>
          <Mark name="voice" size={22} color={ui.c.onAccent} />
        </Press>
      ) : null}
      {phone ? (
        <Press testID={`call-phone-${to}`} label={`اتصال عادي ب${WHO[to]}`} onPress={() => dial(phone)} style={[styles.disc, second ? quiet : lead]}>
          <LineIcon name="phone" size={20} color={second ? (ink ? look.onBar : ui.c.text) : ui.c.onAccent} />
        </Press>
      ) : null}
    </View>
  );
}

/** سطران في قائمة */
export function CallLines(props: Props) {
  const { to, name, phone } = props;
  const ui = useUi();
  const inApp = useInApp(props);
  return (
    <>
      {inApp ? <Line icon={{ mark: 'voice' }} title={`كلم ${WHO[to]} من التطبيق`} note={name} onPress={inApp} /> : null}
      {inApp && phone ? <View style={{ height: 1, backgroundColor: ui.c.line }} /> : null}
      {phone ? <Line icon={{ line: 'phone' }} title={inApp ? 'اتصال عادي' : `اتصل ب${WHO[to]}`} note={inApp ? 'من رقمك إلى رقمه' : name} onPress={() => dial(phone)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  two: { flexDirection: 'row', gap: 8 },
  disc: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
