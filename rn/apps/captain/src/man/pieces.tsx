// قطعُ وضع التوصيل: خريطةُ الكابتن، والزرُّ المسحوب، وسطرُ المال الأسود، وزرُّ الاتّصال.
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { type CarKey, LineIcon, LiveMap, Press, useUi } from '@taxo/ui';

import { useDriver } from '@/lib/driver';
import { buildOpenStyle } from '@/lib/open-map-style';
import { useRide } from '@/lib/ride';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { amount, sign } from '@taxo/delivery/kit/format';
import { useLook } from '@taxo/delivery/kit/look';
import { EASE } from '@taxo/delivery/kit/motion';
import { BlackBar, Go } from '@taxo/delivery/kit/parts';
import { Icon, type IconName } from '@taxo/delivery/kit/rows';
import { Cash, N, T } from '@taxo/delivery/kit/text';

import type { OrderMoney } from './api';
import { dial } from './words';

const CARS: readonly string[] = ['economy', 'comfort', 'vip', 'hatchback', 'suv', 'family', 'van', 'city_taxi', 'women'];
/** وسطُ عمّان — حتى يصل موضعُه */
const CITY: [number, number] = [35.9106, 31.9539];

export function useMyCar(): CarKey {
  const category = useDriver().profile?.vehicles[0]?.category;
  return (category !== undefined && CARS.includes(category) ? category : 'comfort') as CarKey;
}

/** موضعُه وسيّارتُه، وإلى أين يذهب. **ولا طريقَ يُرسم**: الخادمُ لا يحسبه للطلب، وزرُّ الملاحة يفتحه */
export function ManMap({ to, full, pulse, still }: { to?: { lat: number; lng: number; label: string }; full?: boolean; pulse?: boolean; still?: boolean }) {
  const { position } = useRide();
  const car = useMyCar();
  const me = useMemo<[number, number] | null>(() => (position ? [position.lng, position.lat] : null), [position]);
  return (
    <LiveMap
      buildStyle={buildOpenStyle}
      center={to ? [to.lng, to.lat] : (me ?? CITY)}
      cars={[]}
      me={me}
      meCar={{ car, heading: null }}
      pulse={pulse}
      pin={to ? { at: [to.lng, to.lat], label: to.label } : null}
      full={full}
      still={still}
    />
  );
}

const KNOB = 48;

/** **يُسحب ولا يُلمس**: لمسةٌ عابرةٌ لا تقول إنه دفع. ومن يستعمل قارئَ الشاشة يؤكّد بضغطته المزدوجة */
export function Swipe({ label, money, onDone, testID }: { label: string; money?: { value: string; currency: OrderMoney['currency'] }; onDone: () => Promise<unknown>; testID?: string }) {
  const ui = useUi();
  const look = useLook();
  const { say } = useFeedback();
  const [track, setTrack] = useState(0);
  const [busy, setBusy] = useState(false);
  const pull = useRef(new Animated.Value(0)).current;
  const max = Math.max(1, track - KNOB - 12);
  const run = () => {
    if (latest.current.busy) return;
    latest.current.busy = true;
    setBusy(true);
    void onDone().finally(() => {
      latest.current.busy = false;
      setBusy(false);
      Animated.timing(pull, { toValue: 0, duration: 300, easing: EASE, useNativeDriver: true }).start();
    });
  };
  const latest = useRef({ max, run, busy: false, say });
  Object.assign(latest.current, { max, run, say });
  const responder = useMemo(() => {
    const along = (dx: number) => Math.min(latest.current.max, Math.max(0, -dx));
    const back = () => Animated.timing(pull, { toValue: 0, duration: 300, easing: EASE, useNativeDriver: true }).start();
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.busy,
      onPanResponderMove: (_event, gesture) => pull.setValue(along(gesture.dx)),
      onPanResponderRelease: (_event, gesture) => {
        if (along(gesture.dx) >= latest.current.max * 0.72)
          Animated.timing(pull, { toValue: latest.current.max, duration: 140, useNativeDriver: true }).start(() => latest.current.run());
        else {
          back();
          if (Math.abs(gesture.dx) < 8) latest.current.say('اسحب السهم إلى اليسار لتؤكّد');
        }
      },
      onPanResponderTerminate: back,
    });
  }, [pull]);
  return (
    <View
      testID={testID}
      onLayout={(event) => setTrack(event.nativeEvent.layout.width)}
      accessible
      accessibilityRole="button"
      accessibilityLabel={money ? `${label} ${amount(money.value)} ${sign(money.currency)}` : label}
      onAccessibilityTap={run}
      style={[styles.swipe, { backgroundColor: look.bar, borderColor: look.barLine, borderWidth: look.barLine === 'transparent' ? 0 : 1, boxShadow: look.barShadow }]}
      {...responder.panHandlers}
    >
      <View pointerEvents="none" style={styles.swipeText}>
        <T as="bar" color={look.onBar} numberOfLines={1} style={styles.grow}>
          {busy ? 'لحظة…' : label}
        </T>
        {money ? (
          <Cash value={money.value} currency={money.currency} size={16} color={look.onBar} />
        ) : null}
        <LineIcon name="chevrons" size={18} color={look.onBarSoft} />
      </View>
      <Animated.View pointerEvents="none" style={[styles.knob, { transform: [{ translateX: Animated.multiply(pull, ui.direction === 'rtl' ? -1 : 1) }] }]}>
        <Go size={KNOB} />
      </Animated.View>
    </View>
  );
}

/** **ما يخرج من جيبه وما يدخله** — يُقرآن بلمحةٍ قبل أن يقبل */
export function Swap({ money, float }: { money: OrderMoney; float?: boolean }) {
  const look = useLook();
  if (money.payment_method !== 'cash')
    return (
      <BlackBar float={float} style={styles.swap}>
        <BarIcon icon={{ line: 'wallet' }} />
        <BarText title="مدفوع من المحفظة" note="لا تدفع ولا تأخذ نقداً" />
      </BlackBar>
    );
  const side = (name: string, value: string) => (
    <View style={styles.side} accessible accessibilityLabel={`${name} ${amount(value)}`}>
      <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
        {name}
      </T>
      <N size={18} color={look.onBar}>
        {amount(value)}
      </N>
    </View>
  );
  return (
    <BlackBar float={float} style={styles.swap}>
      {side('تدفع للمتجر', money.pay_merchant)}
      <LineIcon name="arrow" size={20} color="#FF7A45" />
      {side('تأخذ من الزبون', money.collect_from_customer)}
    </BlackBar>
  );
}

export function BarIcon({ icon }: { icon: IconName }) {
  const look = useLook();
  return (
    <View style={[styles.barIcon, { backgroundColor: look.barSoft }]}>
      <Icon of={icon} size={21} color={look.onBar} />
    </View>
  );
}

export function BarText({ title, note, bad }: { title: string; note?: string; bad?: boolean }) {
  const look = useLook();
  return (
    <View style={styles.grow}>
      <T as="store" color={bad ? '#FF9A8A' : look.onBar} numberOfLines={1}>
        {title}
      </T>
      {note ? (
        <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
          {note}
        </T>
      ) : null}
    </View>
  );
}

/** لا يُرسم بلا رقم — زرٌّ لا يفعل شيئاً ليس زرّاً */
export function Call({ phone, who, ink }: { phone: string | null; who: string; ink?: boolean }) {
  const ui = useUi();
  const look = useLook();
  if (!phone) return null;
  return (
    <Press label={`اتصل ب${who}`} onPress={() => dial(phone)} style={[styles.call, { backgroundColor: ink ? look.barSoft : ui.c.sunken }]}>
      <LineIcon name="phone" size={20} color={ink ? look.onBar : ui.c.text} />
    </Press>
  );
}

/** زرٌّ صغيرٌ في رأس الصفحة: «اترك الطلب»، «تعذّر التسليم» */
export function HeadLink({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  const ui = useUi();
  return (
    <Press testID={testID} label={label} onPress={onPress} style={[styles.headLink, { backgroundColor: ui.c.headerChip }]}>
      <T as="chipOn" color={ui.c.onHeader} numberOfLines={1}>
        {label}
      </T>
    </Press>
  );
}

/** حسابُ الطلب سطراً سطراً — كما كتبه الخادم */
export function Sums({ money }: { money: OrderMoney }) {
  const ui = useUi();
  const look = useLook();
  const cash = money.payment_method === 'cash';
  const row = (name: string, value: string): ReactNode => (
    <View style={styles.sum}>
      <T as="chip" color={ui.c.muted}>
        {name}
      </T>
      <Cash value={value} currency={money.currency} size={14.5} />
    </View>
  );
  return (
    <View style={[styles.sums, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      {cash ? row('أخذت من الزبون', money.collect_from_customer) : null}
      {cash ? row('دفعت للمتجر', money.pay_merchant) : null}
      {cash ? row('حصة TAXO', money.owed_to_taxo) : null}
      <View style={[styles.sum, cash ? [styles.all, { borderTopColor: ui.c.line }] : null]}>
        <T as="sub">ربحك</T>
        <Cash value={money.earning} currency={money.currency} size={19} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  swipe: { height: 60, borderRadius: 30, justifyContent: 'center', overflow: 'hidden' },
  swipeText: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: KNOB + 20, paddingEnd: 18 },
  knob: { position: 'absolute', start: 6, top: 6 },
  swap: { height: 68, borderRadius: 34, paddingHorizontal: 14 },
  side: { flex: 1, alignItems: 'center' },
  barIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  call: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  headLink: { height: 40, borderRadius: 20, paddingHorizontal: 15, justifyContent: 'center' },
  sums: { borderRadius: 28, paddingHorizontal: 18, paddingVertical: 12 },
  sum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 },
  all: { borderTopWidth: 1, marginTop: 6, paddingTop: 10 },
});
