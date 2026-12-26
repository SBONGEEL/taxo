// **الطلبُ الذي بيده**: إلى المتجر ⇐ يستلم ⇐ إلى الزبون ⇐ يسلّم بالرمز. الشاشةُ تتبع حالَ الخادم وخطواته، فمن أغلق التطبيقَ يعود إلى حيث كان.
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon, PageTexture, Press, useUi } from '@taxo/ui';

import type { ApiError } from '@/api/client';
import { CallButtons } from '@taxo/delivery/call/CallButtons';
import { useAsk } from '@taxo/delivery/kit/Ask';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { Chip, Tick } from '@taxo/delivery/kit/fields';
import { amount, clock, isZero, items, sign } from '@taxo/delivery/kit/format';
import { Hero } from '@taxo/delivery/kit/Hero';
import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, CtaDock, DOCK, Middle, PageHeader, Round } from '@taxo/delivery/kit/parts';
import { Icon, Panel } from '@taxo/delivery/kit/rows';
import { Cash, N, T } from '@taxo/delivery/kit/text';

import * as api from './api';
import type { CaptainOrder } from './api';
import { jobsOf, useMan } from './Man';
import { ModeBar } from './ModeBar';
import { BarIcon, BarText, HeadLink, ManMap, Swipe } from './pieces';
import { above, arrivedAt, change, navigate, number, passed, pickedUp, readyAt } from './words';

export function Job({ order }: { order: CaptainOrder }) {
  const picked = pickedUp(order);
  const here = arrivedAt(order, picked ? 'customer' : 'store');
  /** رجع من الباب إلى الخريطة وهو واصل */
  const [map, setMap] = useState(false);
  useEffect(() => setMap(false), [picked]);
  const inside = here && !map;
  useEffect(() => {
    if (!inside) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setMap(true);
      return true;
    });
    return () => back.remove();
  }, [inside]);
  if (!inside) return <Mission order={order} picked={picked} here={here} onInside={() => setMap(false)} />;
  return picked ? <Door order={order} onBack={() => setMap(true)} /> : <PickUp order={order} onBack={() => setMap(true)} />;
}

function useRelease(order: CaptainOrder) {
  const ask = useAsk();
  const { say } = useFeedback();
  const { act } = useMan();
  return async () => {
    const yes = await ask({ title: `تترك طلب ${number(order.order_no)}؟`, body: 'يذهب فوراً إلى كابتن آخر، ولا تدفع شيئاً.', yes: 'اترك الطلب', no: 'أكمل الطلب', lead: 'no' });
    if (yes && (await act(() => api.release(order.id)))) say('ذهب الطلب إلى كابتن آخر');
  };
}

// ------------------------------------------------------------------ على الطريق

function Mission({ order, picked, here, onInside }: { order: CaptainOrder; picked: boolean; here: boolean; onInside: () => void }) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { say } = useFeedback();
  const { act, open, state } = useMan();
  const release = useRelease(order);
  const { store, customer, money } = order;
  const to = picked ? customer : store;
  const name = picked ? (customer?.name ?? 'الزبون') : store.merchant_name;
  const value = picked ? money.collect_from_customer : money.pay_merchant;
  const several = jobsOf(state).length > 1;
  return (
    <View style={styles.root} testID={picked ? 'man-to-customer' : 'man-to-store'}>
      <View style={styles.grow}>{to ? <ManMap full to={{ lat: to.lat, lng: to.lng, label: name }} /> : null}</View>
      <View pointerEvents="box-none" style={[styles.over, { top: insets.top + 8 }]}>
        <ModeBar tight />
        <View style={styles.way}>
          <BlackBar float={false} style={styles.wayBar}>
            <BarIcon icon={picked ? { line: 'pin' } : { mark: 'shop' }} />
            <BarText
              title={picked ? `${Number(order.distance_km).toFixed(1)} كم` : order.expected_ready_at ? readyAt(order.expected_ready_at, order.status === 'ready') : 'إلى المتجر'}
              note={`طلب ${number(order.order_no)}`}
            />
            <Press
              testID="man-navigate"
              label="الملاحة"
              onPress={() => {
                if (to) void navigate(to, name).then((done) => (done ? undefined : say('لا يوجد تطبيق خرائط على هاتفك')));
              }}
              style={styles.nav}
            >
              <LineIcon name="nav" size={18} color="#14161A" />
              <T as="chipOn" color="#14161A">
                الملاحة
              </T>
            </Press>
          </BlackBar>
          {picked ? (
            <Round onMap icon="help" label="تعذّر التسليم" onPress={() => open({ name: 'fail' })} />
          ) : order.can_release ? (
            <Round onMap icon="close" label="اترك الطلب" onPress={() => void release()} />
          ) : null}
        </View>
      </View>
      <View style={[styles.sheet, { backgroundColor: look.bar, boxShadow: look.barShadow, paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        {several ? (
          <Press testID="man-two" label="طلباتك الجارية" onPress={() => open({ name: 'two' })} style={[styles.two, { backgroundColor: look.barSoft }]}>
            <Mark name="bag" size={17} color={look.onBar} />
            <T as="chipOn" color={look.onBar}>{`معك ${jobsOf(state).length === 2 ? 'طلبان' : `${jobsOf(state).length} طلبات`}`}</T>
            <LineIcon name="forward" size={15} color={look.onBar} />
          </Press>
        ) : null}
        <View style={styles.who}>
          <BarIcon icon={picked ? { line: 'account' } : { mark: 'shop' }} />
          <View style={styles.grow}>
            <T as="sub" color={look.onBar} numberOfLines={1}>
              {name}
            </T>
            <T as="small" color={look.onBarSoft} numberOfLines={3}>
              {to?.address_text ?? ''}
            </T>
          </View>
          <CallButtons soft ink orderId={order.id} to={picked ? 'customer' : 'store'} name={name} phone={to?.phone ?? null} calls={order.calls} />
        </View>
        <View style={[styles.money, { borderTopColor: look.barSoft }]}>
          <T as="chip" color={look.onBarSoft}>
            {isZero(value) ? (picked ? 'لا تأخذ شيئاً' : 'لا تدفع شيئاً') : picked ? 'تأخذ من الزبون' : 'تدفع للمتجر'}
          </T>
          {isZero(value) ? (
            <T as="sub" color={look.onBar}>
              مدفوع
            </T>
          ) : (
            <Cash value={value} currency={money.currency} size={24} color={look.onBar} />
          )}
        </View>
        <Arrive
          testID="man-arrived"
          label={here ? (picked ? 'سلّم الطلب' : 'استلم الطلب') : picked ? 'وصلت إلى الزبون' : 'وصلت إلى المتجر'}
          onPress={async () => {
            if (here) onInside();
            else await act(() => (picked ? api.arrivedCustomer(order.id) : api.arrivedStore(order.id)));
          }}
        />
      </View>
    </View>
  );
}

/** الزرُّ البرتقاليّ في البطاقة السوداء */
function Arrive({ label, onPress, testID }: { label: string; onPress: () => Promise<void>; testID: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Press
      testID={testID}
      label={label}
      disabled={busy}
      onPress={() => {
        setBusy(true);
        void onPress().finally(() => setBusy(false));
      }}
      style={styles.arrive}
    >
      <T as="bar" color="#14161A" numberOfLines={1} style={styles.grow}>
        {busy ? 'لحظة…' : label}
      </T>
      <View style={styles.arriveMark}>
        <LineIcon name="check" size={23} color="#FF7A45" />
      </View>
    </Press>
  );
}

// ------------------------------------------------------------------ عند المتجر

function PickUp({ order, onBack }: { order: CaptainOrder; onBack: () => void }) {
  const ui = useUi();
  const { act } = useMan();
  const release = useRelease(order);
  const { store, money } = order;
  const ready = order.status === 'ready';
  const cash = money.payment_method === 'cash';
  const [ticked, setTicked] = useState<number[]>([]);
  return (
    <View style={styles.root} testID="man-pickup">
      <PageTexture />
      <PageHeader plain tall title="" onBack={onBack} end={order.can_release ? <HeadLink testID="man-release" label="اترك الطلب" onPress={() => void release()} /> : null}>
        <Hero
          over="قل الرقم للمتجر"
          number
          title={number(order.order_no)}
          chip={ready ? 'جاهز' : order.expected_ready_at ? readyAt(order.expected_ready_at) : 'يُحضَّر الآن'}
          store={ready ? 1 : 0.72}
          captain={0}
          waiting={ready ? null : 'store'}
        />
      </PageHeader>
      <BlackBar>
        <View style={styles.pad} />
        <BarText title={store.merchant_name} note={items(order.items.reduce((sum, line) => sum + line.qty, 0))} />
        <CallButtons soft ink orderId={order.id} to="store" name={store.merchant_name} phone={store.phone} calls={order.calls} />
        <View style={styles.tail} />
      </BlackBar>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Panel>
          {order.items.map((line, i) => {
            const on = ticked.includes(i);
            return (
              <Press key={i} role="tab" selected={on} label={`${line.qty} ${line.item_name}`} onPress={() => setTicked((was) => (on ? was.filter((n) => n !== i) : [...was, i]))} style={styles.item}>
                <View style={[styles.qty, { backgroundColor: ui.c.sunken }]}>
                  <N size={16}>{line.qty}</N>
                </View>
                <View style={styles.grow}>
                  <T as="row">{line.item_name}</T>
                  {line.options.length > 0 ? (
                    <T as="small" color={ui.c.muted}>
                      {line.options.map((option) => option.option).join('، ')}
                    </T>
                  ) : null}
                </View>
                <Tick on={on} />
              </Press>
            );
          })}
        </Panel>
        {order.customer?.note ? (
          <Panel>
            <View style={styles.item}>
              <Icon of={{ mark: 'note' }} color={ui.c.accentText} />
              <T as="row" style={styles.grow}>
                {order.customer.note}
              </T>
            </View>
          </Panel>
        ) : null}
      </ScrollView>
      <CtaDock>
        {ready ? (
          <Swipe
            testID="man-picked"
            label={cash ? 'دفعت واستلمت' : 'استلمت الطلب'}
            money={cash ? { value: money.pay_merchant, currency: money.currency } : undefined}
            onDone={() => act(() => api.pickUp(order.id, cash))}
          />
        ) : (
          <View style={[styles.wait, { backgroundColor: ui.c.surface }]} accessibilityLiveRegion="polite">
            <Mark name="clock" size={20} />
            <T as="store" style={styles.grow}>
              ينتظر أن ينهيه المتجر
            </T>
            {order.expected_ready_at && !passed(order.expected_ready_at) ? <N size={15}>{clock(order.expected_ready_at)}</N> : null}
          </View>
        )}
      </CtaDock>
    </View>
  );
}

// ------------------------------------------------------------------ عند الباب

const NOTES = [10, 20, 50];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'x'];

function Door({ order, onBack }: { order: CaptainOrder; onBack: () => void }) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { act, open } = useMan();
  const { money, customer } = order;
  const cash = !isZero(money.collect_from_customer);
  const [given, setGiven] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const name = customer?.name ?? 'الزبون';
  const back = given === null ? null : change(given, money.collect_from_customer);

  const send = async (full: string) => {
    setBusy(true);
    await act(
      () => api.deliver(order.id, full),
      (error: ApiError) => {
        if (error.code !== 'delivery_code_invalid') return error.code === 'delivery_code_locked';
        const left = error.extra['attempts_left'];
        setWrong(typeof left === 'number' ? left : 1);
        return true;
      },
    );
    setCode('');
    setBusy(false);
  };
  const press = (key: string) => {
    if (busy) return;
    if (key === 'x') setCode((was) => was.slice(0, -1));
    else if (code.length < 4) {
      const next = code + key;
      setCode(next);
      setWrong(null);
      if (next.length === 4) void send(next);
    }
  };
  const fail = <HeadLink testID="man-fail" label="تعذّر التسليم" onPress={() => open({ name: 'fail' })} />;

  if (order.code_locked)
    return (
      <View style={styles.root} testID="man-locked">
        <PageTexture />
        <PageHeader plain title={name} onBack={onBack} end={fail} />
        <Middle>
          <Notice mark="shield" title={`التأكيد من هاتف ${name}`} body="ثلاث محاولات خاطئة للرمز. يفتح الزبون طلبه ويضغط «استلمت طلبي»، فيكتمل هنا وحده." />
          <View style={styles.locked}>
            <Panel>
              <View style={styles.item}>
                <T as="row" style={styles.grow}>
                  {name}
                </T>
                <CallButtons soft orderId={order.id} to="customer" name={name} phone={customer?.phone ?? null} calls={order.calls} />
              </View>
              {cash ? (
                <View style={styles.item}>
                  <T as="row" style={styles.grow}>
                    تأخذ منه
                  </T>
                  <Cash value={money.collect_from_customer} currency={money.currency} size={19} />
                </View>
              ) : null}
            </Panel>
          </View>
        </Middle>
      </View>
    );
  return (
    <View style={styles.root} testID="man-door">
      <PageTexture />
      <PageHeader plain tall title={name} onBack={onBack} end={fail}>
        <Hero
          over={cash ? 'خذ' : undefined}
          number={cash}
          title={cash ? amount(money.collect_from_customer) : 'مدفوع'}
          chip={cash ? (back ? `أعد له ${amount(back)}` : `${sign(money.currency)} نقداً`) : 'سلّم الطلب فقط'}
          store={1}
          captain={0.74}
          waiting="captain"
        />
      </PageHeader>
      <BlackBar style={styles.codeBar}>
        <BarText title={wrong === null ? 'رمز التسليم' : 'رمز خاطئ'} note={wrong === null ? `من ${name}` : wrong === 1 ? 'بقيت محاولة' : wrong === 2 ? 'بقيت محاولتان' : `بقيت ${wrong} محاولات`} bad={wrong !== null} />
        <View style={styles.code} accessible accessibilityLabel={`كُتب ${code.length} من 4`}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.digit, { backgroundColor: look.barSoft, borderColor: wrong !== null ? '#FF9A8A' : i === code.length ? '#FF7A45' : 'transparent' }]}>
              <N size={20} color={look.onBar}>
                {code[i] ?? ''}
              </N>
            </View>
          ))}
        </View>
      </BlackBar>
      <View style={[styles.keys, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        {cash ? (
          <View style={styles.given}>
            <T as="small" color={ui.c.muted}>
              كم أعطاك؟
            </T>
            <Chip text="المبلغ" on={given === null} onPress={() => setGiven(null)} />
            {NOTES.filter((note) => above(note, money.collect_from_customer)).map((note) => (
              <Chip key={note} text={String(note)} on={given === note} onPress={() => setGiven(note)} />
            ))}
          </View>
        ) : null}
        <View style={styles.pad3}>
          {KEYS.map((key, i) => (
            <View key={i} style={styles.keyCell}>
              {key === '' ? null : (
                <Press testID={`key-${key}`} disabled={busy} label={key === 'x' ? 'امسح' : key} onPress={() => press(key)} outerStyle={styles.fill} style={[styles.key, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
                  {key === 'x' ? <Mark name="erase" size={27} /> : <N size={25}>{key}</N>}
                </Press>
              )}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  fill: { flex: 1 },
  over: { position: 'absolute', start: SIZE.page, end: SIZE.page, gap: 8 },
  way: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wayBar: { flex: 1, paddingHorizontal: 7 },
  nav: { height: 46, borderRadius: 23, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#F05A28' },
  sheet: { borderTopStartRadius: 34, borderTopEndRadius: 34, marginTop: -30, paddingTop: 16, paddingHorizontal: 16, gap: 12 },
  two: { alignSelf: 'flex-start', height: 38, borderRadius: 19, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  money: { minHeight: 50, borderTopWidth: 1, paddingTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrive: { height: 62, borderRadius: 31, backgroundColor: '#F05A28', flexDirection: 'row', alignItems: 'center', paddingStart: 24, paddingEnd: 7 },
  arriveMark: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#14161A', alignItems: 'center', justifyContent: 'center' },
  pad: { width: 12 },
  tail: { width: 2 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 16, paddingBottom: DOCK, gap: 10 },
  item: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  qty: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  wait: { height: 60, borderRadius: 30, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 },
  locked: { alignSelf: 'stretch', paddingHorizontal: SIZE.page, marginTop: 14 },
  codeBar: { height: 68, borderRadius: 34, paddingStart: 22, paddingEnd: 12 },
  code: { flexDirection: 'row', direction: 'ltr', gap: 6 },
  digit: { width: 40, height: 48, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  keys: { flex: 1, paddingHorizontal: SIZE.page, paddingTop: 14, gap: 10 },
  given: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  pad3: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr' },
  keyCell: { width: '33.333%', height: '25%', padding: 4 },
  key: { flex: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
