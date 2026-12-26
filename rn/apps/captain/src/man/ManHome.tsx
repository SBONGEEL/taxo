// **رئيسيّةُ وضع التوصيل** — من عائلة رئيسيّة الركّاب: رأسُ «أضواء المدينة» وشريطُ البدء والمفتاحُ في مواضعها نفسِها، وما تحتها يخصّ الطلبات وحدَها.
// لوحتُها: الدفعةُ الثالثة (`design/delivery-x-2026-12-25/src/captain.js` — `wait` و`off` و`zero` و`cash`).
import { useCallback, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { elevation } from '@taxo/core';
import { CityScene, LineIcon, OfflineBanner, OrangeHeader, Press, Sheet, Skeleton, Wordmark, cityTextWidth, useBarClearance, useUi } from '@taxo/ui';

import type { Ride } from '@/api/types';
import { useAppearance } from '../appearance';
import { type HomeTarget, PowerBar } from '../home/CaptainHome';
import { useCaptainHome } from '../home/useCaptainHome';
import { useAppState } from '../state';
import { Chip, Hint } from '@taxo/delivery/kit/fields';
import { amount, isZero, sign } from '@taxo/delivery/kit/format';
import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Cta, Round } from '@taxo/delivery/kit/parts';
import { Icon, type IconName, Line, Panel } from '@taxo/delivery/kit/rows';
import { Cash, N, T } from '@taxo/delivery/kit/text';
import { XMark } from '@taxo/delivery/kit/X';

import { declareCash } from './api';
import { useMan } from './Man';
import { ModeBar } from './ModeBar';
import { ManMap, useMyCar } from './pieces';
import { number, orders, step } from './words';

const GREEN = '#2BD07F';
const CAP = 1.25;

interface Props {
  active: boolean;
  onOpen: (target: HomeTarget) => void;
  onFinished: (ride: Ride) => void;
}

export function ManHome({ active, onOpen, onFinished }: Props) {
  const ui = useUi();
  const look = useLook();
  const app = useAppState();
  const appearance = useAppearance();
  const { state, cut, refresh, open } = useMan();
  // الاتّصالُ والاشتراكُ والجرسُ كما في رئيسيّة الركّاب — مصدرٌ واحدٌ للوضعين
  const home = useCaptainHome(onFinished, active);
  const car = useMyCar();
  const clearance = useBarClearance();
  const { width, fontScale } = useWindowDimensions();
  const [asking, setAsking] = useState(false);
  const [cash, setCash] = useState(false);

  const scale = Math.min(Math.max(fontScale, 1), CAP);
  const labelHeight = Math.max(22, Math.ceil(20 * scale));
  const numHeight = Math.ceil(42 * scale);
  const { online, connecting, position } = home;
  const live = online || connecting;
  const today = state?.today ?? null;
  const blocker = state?.blocker ?? null;
  const waiting = (state?.orders ?? []).filter((order) => order.status === 'pending_review');
  const chip = ui.scheme === 'dark' ? '#0E0F12' : '#14161A';
  const stopped = blocker?.code === 'driver_subscription_required' || blocker?.code === 'delivery_debt_due';

  const begin = async () => {
    setAsking(false);
    if (!home.covered) onOpen({ kind: 'subscription' });
    else if (await home.start()) void refresh();
  };
  const reload = useCallback(async () => {
    await Promise.all([refresh(), home.reload()]);
  }, [home, refresh]);

  const line = connecting && !online ? 'جارٍ الاتصال…' : !position ? 'بانتظار إشارة الموقع…' : stopped ? 'لا تصلك طلبات الآن' : 'تستقبل طلبات التوصيل';

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="man-home">
      <OrangeHeader testID="man-header" flush art={<CityScene lit={online} moving={active && online} car={car === 'city_taxi' ? 'taxi' : 'sedan'} />}>
        <View style={styles.top}>
          <View style={styles.brand} accessible accessibilityLabel="Taxo Man">
            <Wordmark size={19} />
            <T as="brandSmall" color={ui.c.onHeader} style={styles.man}>
              MAN
            </T>
          </View>
          <View
            accessibilityRole="text"
            style={[
              styles.status,
              online ? { backgroundColor: chip, elevation: elevation.card } : { borderWidth: 1.5, borderColor: ui.c.onHeader },
            ]}
          >
            <View style={[styles.dot, online ? { backgroundColor: GREEN } : { borderWidth: 2, borderColor: ui.c.onHeader }]} />
            <T as="chipOn" color={online ? '#FFFFFF' : ui.c.onHeader} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.shrink}>
              {online ? 'متّصل' : connecting ? 'جارٍ الاتصال…' : 'غير متّصل'}
            </T>
          </View>
          <View style={styles.grow} />
          <Round icon={appearance.dark ? 'sun' : 'moon'} label={appearance.dark ? 'المظهر الفاتح' : 'المظهر الداكن'} onPress={appearance.toggle} />
          <Round icon="bell" dot={home.unread > 0} label={home.unread > 0 ? `الإشعارات، ${home.unread} غير مقروءة` : 'الإشعارات'} onPress={() => onOpen({ kind: 'notifications' })} />
          <Press label="حسابي" onPress={() => onOpen({ kind: 'account' })} style={[styles.me, { backgroundColor: chip, elevation: elevation.card }]}>
            <T as="sub" color="#FF7A45">
              {(app.user?.name ?? '').trim().charAt(0)}
            </T>
          </Press>
        </View>
        <View style={{ height: 6 + labelHeight + 2 + numHeight, paddingTop: 6, alignItems: 'flex-start' }}>
          <View style={[styles.label, { height: labelHeight }]}>
            <T as="chipOn" color={ui.c.onHeader} numberOfLines={1}>
              صافي التوصيل اليوم
            </T>
            {today ? (
              <View style={[styles.count, { backgroundColor: chip }]}>
                <T as="tiny" color="#FFFFFF" numberOfLines={1}>
                  {orders(today.orders)}
                </T>
              </View>
            ) : null}
          </View>
          <View style={[styles.net, { height: numHeight, maxWidth: cityTextWidth(width) }]} testID="man-net">
            {today && state ? (
              <>
                <N size={34} color={ui.c.onHeader} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={styles.netNum}>
                  {amount(today.earned)}
                </N>
                <T as="store" color={ui.c.onHeader}>
                  {sign(state.currency)}
                </T>
              </>
            ) : (
              <Skeleton height={34} width={130} />
            )}
          </View>
        </View>
        <View style={styles.under} />
      </OrangeHeader>

      <PowerBar
        phase={live ? 'on' : 'off'}
        asking={asking && !live}
        covered={home.covered}
        known={home.subscription !== null}
        liveLine={line}
        onAsk={() => (home.covered ? setAsking(true) : onOpen({ kind: 'subscription' }))}
        onNo={() => setAsking(false)}
        onYes={begin}
      />
      <ModeBar />

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: clearance }]} showsVerticalScrollIndicator={false}>
        {cut || home.offline ? <OfflineBanner onRetry={reload} /> : null}
        {blocker?.code === 'delivery_debt_due' ? (
          <Problem icon={{ line: 'cash' }} title="عليك مبلغ مستحق" note="سدّده لتصلك الطلبات" action="سدّد الآن" onPress={() => open({ name: 'debt' })} />
        ) : null}
        {blocker?.code === 'driver_subscription_required' ? (
          <Problem icon={{ line: 'card' }} title="اشتراكك منتهٍ" note="يشمل الرحلات والتوصيل معاً" action="جدّد الاشتراك" onPress={() => onOpen({ kind: 'subscription' })} />
        ) : null}
        {home.locationDenied ? (
          <Problem
            icon={{ line: 'locate' }}
            title="موقعك مغلق"
            note="الطلب يذهب إلى أقرب كابتن من المتجر"
            action="اسمح بالموقع"
            onPress={async () => {
              if (!(await home.start()) && home.covered) await Linking.openSettings().catch(() => undefined);
            }}
          />
        ) : null}
        {waiting.map((order) => (
          <Line key={order.id} alone icon={{ mark: 'shield' }} title={`طلب ${number(order.order_no)} عند المشرف`} note="أبقِ الطلب معك حتى يقرّر، وتابع عملك" />
        ))}

        <View style={[styles.map, { boxShadow: look.cardShadow, backgroundColor: ui.c.surface }]}>
          <ManMap still pulse={online && !stopped} />
          <View style={[styles.mapBar, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
            <XMark size={22} back={ui.c.text} front={ui.c.accent} />
            <T as="store" numberOfLines={1} style={styles.grow}>
              {live ? (stopped ? 'الطلبات متوقفة' : 'بانتظار أقرب طلب') : 'أنت متوقف'}
            </T>
            {live ? (
              <Press testID="man-stop" label="أوقف الاستقبال" onPress={home.stop} style={[styles.stop, { backgroundColor: ui.c.sunken }]}>
                <T as="chipOn">أوقف</T>
              </Press>
            ) : null}
          </View>
        </View>

        {state && isZero(state.cash_left) ? (
          <Problem icon={{ line: 'wallet' }} title="تصلك طلبات المحفظة فقط" note={isZero(state.cash_out) ? 'قلت إنه لا نقد معك' : 'نقدك كله في طلباتك الجارية'} action="غيّر" onPress={() => setCash(true)} />
        ) : null}
        <View style={styles.tiles}>
          <Tile icon={{ line: 'cash' }} name="معك للدفع" value={state ? amount(state.cash_left) : null} onPress={() => setCash(true)} testID="man-cash" />
          <Tile icon={{ line: 'history' }} name="طلبات اليوم" value={today ? String(today.orders) : null} onPress={() => open({ name: 'history' })} testID="man-history" />
        </View>
      </ScrollView>
      <CashSheet open={cash} onClose={() => setCash(false)} />
    </View>
  );
}

/** ما يمنع وصولَ الطلبات — بجملته وزرِّه الواحد */
function Problem({ icon, title, note, action, onPress }: { icon: IconName; title: string; note: string; action: string; onPress: () => void | Promise<void> }) {
  const ui = useUi();
  return (
    <Panel>
      <View style={styles.problem} accessibilityRole="alert">
        <View style={[styles.disc, { backgroundColor: ui.c.warningSoft }]}>
          <Icon of={icon} color={ui.c.warning} />
        </View>
        <View style={styles.grow}>
          <T as="store">{title}</T>
          <T as="small" color={ui.c.muted}>
            {note}
          </T>
        </View>
        <Press label={action} onPress={() => void onPress()} style={[styles.fix, { backgroundColor: ui.c.accent }]}>
          <T as="chipOn" color={ui.c.onAccent}>
            {action}
          </T>
        </Press>
      </View>
    </Panel>
  );
}

function Tile({ icon, name, value, onPress, testID }: { icon: IconName; name: string; value: string | null; onPress: () => void; testID: string }) {
  const ui = useUi();
  const look = useLook();
  return (
    <Press testID={testID} label={value ? `${name} ${value}` : name} onPress={onPress} outerStyle={styles.grow} style={[styles.tile, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
        <Icon of={icon} />
      </View>
      <View style={styles.grow}>
        <T as="small" color={ui.c.muted} numberOfLines={1}>
          {name}
        </T>
        {value === null ? <Skeleton height={20} width={48} /> : <N size={19}>{value}</N>}
      </View>
    </Press>
  );
}

// ------------------------------------------------------------------ كم معك نقداً؟

const PICKS = [0, 10, 20, 30, 50];

export function CashSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} testID="cash-sheet">
      <CashForm onClose={onClose} />
    </Sheet>
  );
}

function CashForm({ onClose }: { onClose: () => void }) {
  const ui = useUi();
  const { state, act } = useMan();
  const [value, setValue] = useState(() => state?.cash_cap ?? '0.000');
  if (state === null) return <Skeleton height={120} width="100%" />;
  const max = state.cash_max;
  const button = (label: string, by: number) => (
    <Press label={label} onPress={() => setValue((was) => step(was, by, max))} style={[styles.step, { backgroundColor: ui.c.surface }]}>
      {by < 0 ? <Mark name="minus" size={22} /> : <LineIcon name="plus" size={22} />}
    </Press>
  );
  return (
    <View style={styles.sheet}>
      <T as="section" center accessibilityRole="header">
        كم معك نقداً؟
      </T>
      <T center color={ui.c.muted}>
        لا يصلك طلب ثمنه أكبر
      </T>
      <View style={[styles.steps, { backgroundColor: ui.c.sunken }]}>
        {button('أقل', -5)}
        <Cash value={value} currency={state.currency} size={28} />
        {button('أكثر', 5)}
      </View>
      <View style={styles.picks}>
        {PICKS.filter((pick) => pick === 0 || pick <= Number(max)).map((pick) => (
          <Chip key={pick} text={pick === 0 ? 'لا نقد' : String(pick)} on={Number(value) === pick} onPress={() => setValue(pick.toFixed(3))} />
        ))}
      </View>
      <Hint icon={{ mark: 'shield' }}>{`الأعلى المسموح لك ${amount(max)} ${sign(state.currency)}`}</Hint>
      <Cta
        testID="cash-save"
        label="حفظ"
        onPress={async () => {
          if (await act(() => declareCash(value))) onClose();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  top: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  brand: { direction: 'ltr', alignItems: 'flex-start' },
  man: { fontSize: 8.5, lineHeight: 15, letterSpacing: 5.4, marginTop: -6 },
  status: { height: 34, paddingHorizontal: 10, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  me: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  count: { height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center' },
  net: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  netNum: { lineHeight: 42, flexShrink: 1 },
  under: { height: 46 },
  content: { flexGrow: 1, paddingHorizontal: SIZE.page, paddingTop: 14, gap: 12 },
  map: { flexGrow: 1, minHeight: 220, borderRadius: 30, overflow: 'hidden' },
  mapBar: { position: 'absolute', start: 10, end: 10, bottom: 10, height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 16, paddingEnd: 6 },
  stop: { height: 40, borderRadius: 20, paddingHorizontal: 18, justifyContent: 'center' },
  problem: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 6 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  fix: { height: 42, borderRadius: 21, paddingHorizontal: 15, justifyContent: 'center' },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { minHeight: 72, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13 },
  sheet: { gap: 12, paddingBottom: 6 },
  steps: { height: 76, borderRadius: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  step: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  picks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
});
