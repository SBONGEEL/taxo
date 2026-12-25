// **الطلبُ من الإرسال إلى الباب** — شاشةٌ واحدةٌ تتبع حالَه عند الخادم: ينتظر المتجر، يُجهَّز، في الطريق، وصل، أو لم يتمّ.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon, LiveMap, Press, Skeleton, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { cancelOrder, confirmDelivery, rate, track as fetchTrack } from '../api/endpoints';
import type { Order, Track } from '../api/types';
import { useAsk } from '@taxo/delivery/kit/Ask';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { clock, clocks, day, items, ltr, mmss } from '@taxo/delivery/kit/format';
import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { mapStyle } from '@taxo/delivery/kit/map';
import { EASE, useStill } from '@taxo/delivery/kit/motion';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Cta, CtaDock, DOCK, Middle, PageHeader, Round } from '@taxo/delivery/kit/parts';
import { Head, Line, Panel, Totals } from '@taxo/delivery/kit/rows';
import { Cash, N, T } from '@taxo/delivery/kit/text';
import { BigX, Plate } from '@taxo/delivery/kit/X';
import { useNav } from '../nav';
import { AskPush } from '@taxo/delivery/push/AskPush';
import { useLeft, useOrder, usePolling } from '../state/orders';
import { STATUS } from './Orders';
import { ReportCard } from './Report';
import { useReorder } from './reorder';

const number = (order: Order) => `طلب ${ltr(`#${order.order_no}`)}`;
const window = (order: Order) => (order.eta_from && order.eta_to ? clocks(order.eta_from, order.eta_to) : null);
const at = (order: Order, ...statuses: string[]) => order.timeline.find((row) => statuses.includes(row.status))?.at ?? null;
const call = (phone: string) => void Linking.openURL(`tel:${phone}`).catch(() => undefined);

export function OrderView({ id }: { id: string }) {
  const nav = useNav();
  const { order, error, set, reload } = useOrder(id);
  if (order === null)
    return (
      <View style={styles.grow}>
        <PageHeader title="طلبك" onBack={nav.back} />
        {error !== null ? (
          <Middle>
            <Notice mark="wifi" cut title="تعذّر فتح الطلب" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: reload }} />
          </Middle>
        ) : (
          <View style={styles.body}>
            <Skeleton height={220} round={28} />
            <Skeleton height={90} round={28} />
          </View>
        )}
      </View>
    );
  switch (order.status) {
    case 'placed':
      return <Waiting order={order} set={set} />;
    case 'accepted':
    case 'preparing':
    case 'ready':
      return <Preparing order={order} />;
    case 'picked_up':
      return <OnWay order={order} set={set} />;
    case 'pending_review':
      return <Review order={order} />;
    case 'delivered':
      return order.store_stars === null || (order.captain_stars === null && order.delivered_by !== null) ? <Done order={order} set={set} /> : <Past order={order} />;
    default:
      return <Failed order={order} />;
  }
}

// ------------------------------------------------------------------ ما قبل الطريق

function Top({ order, title, chip, store, captain, waiting, sub }: { order: Order; title: string; chip: string | null; store: number; captain: number; waiting?: 'store' | 'captain' | null; sub?: string }) {
  const ui = useUi();
  const nav = useNav();
  return (
    <PageHeader title={number(order)} onBack={nav.back} tall>
      <View style={styles.hero}>
        <View style={styles.text}>
          <T as="hero" color={ui.c.onHeader} accessibilityRole="header" accessibilityLiveRegion="polite">
            {title}
          </T>
          {chip ? (
            <View style={[styles.chip, { backgroundColor: ui.c.headerInk }]}>
              <View style={styles.spot} />
              <T as="time" color="#FFFFFF">
                {chip}
              </T>
            </View>
          ) : null}
          {sub ? (
            <T as="chip" color={ui.c.onHeader}>
              {sub}
            </T>
          ) : null}
        </View>
        <BigX store={store} captain={captain} art="bag" waiting={waiting ?? null} />
      </View>
    </PageHeader>
  );
}

function Waiting({ order, set }: { order: Order; set: (order: Order) => void }) {
  const look = useLook();
  const { say } = useFeedback();
  const left = useLeft(order.accept_by);
  const eta = window(order);
  const ask = useAsk();
  const cancel = async () => {
    const yes = await ask({ title: 'إلغاء الطلب؟', body: 'الإلغاء مجاني الآن.', yes: 'ألغِ الطلب', no: 'أبقِ الطلب' });
    if (yes) await cancelOrder(order.id).then(set, (error: unknown) => say(sayError(error)));
  };
  return (
    <View style={styles.grow}>
      <Top order={order} title="المتجر يراجع طلبك" chip={left > 0 ? `يردّ خلال ${ltr(mmss(left))}` : 'نتحقق من ردّه'} store={0.34} captain={0} waiting="store" />
      <BlackBar style={styles.wide}>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {eta ? `يصلك ${eta}` : order.merchant_name}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {order.payment_method === 'wallet' ? 'وإن لم يردّ المتجر، يعود المبلغ إلى محفظتك' : 'وإن لم يردّ المتجر، يُلغى وحده بلا خصم'}
          </T>
        </View>
      </BlackBar>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Steps order={order} now={1} />
        <AskPush />
        <Brief order={order} />
      </ScrollView>
      {order.can_cancel ? (
        <CtaDock>
          <Cta label="إلغاء الطلب" quiet onPress={cancel} testID="order-cancel" />
        </CtaDock>
      ) : null}
    </View>
  );
}

function Preparing({ order }: { order: Order }) {
  const look = useLook();
  const eta = window(order);
  const ready = order.status === 'ready';
  return (
    <View style={styles.grow}>
      <Top
        order={order}
        title={ready ? 'طلبك جاهز' : 'طلبك يُجهَّز'}
        chip={eta ? (order.is_late ? 'تأخّر قليلاً' : `يصلك ${eta}`) : null}
        store={ready ? 1 : 0.72}
        captain={order.captain ? 0.3 : 0}
        waiting={ready ? 'captain' : 'store'}
      />
      <BlackBar style={styles.wide}>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {order.captain ? order.captain.name : 'نختار أقرب كابتن'}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {order.captain ? 'يستلم طلبك من المتجر' : 'يظهر اسمه هنا حين يقبل'}
          </T>
        </View>
      </BlackBar>
      <ScrollView contentContainerStyle={[styles.body, styles.free]} showsVerticalScrollIndicator={false}>
        <Steps order={order} now={2} />
        <AskPush />
        {order.captain ? <Captain order={order} /> : null}
        <Brief order={order} />
        <CallStore order={order} />
      </ScrollView>
    </View>
  );
}

const STEPS = ['أُرسل الطلب', 'المتجر قبله', 'يُجهَّز', 'مع الكابتن', 'وصل إليك'];
const NOW = ['', 'المتجر يراجعه الآن', 'يُجهَّز الآن', 'في الطريق إليك', ''];

function Steps({ order, now }: { order: Order; now: number }) {
  const ui = useUi();
  const look = useLook();
  const times = [at(order, 'placed') ?? order.placed_at, at(order, 'accepted'), at(order, 'ready'), at(order, 'picked_up'), at(order, 'delivered')];
  const here = order.status === 'ready' ? STATUS.ready : (NOW[now] ?? '');
  return (
    <View style={[styles.steps, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      {STEPS.map((name, i) => {
        const done = i < now;
        const on = i === now;
        const time = done ? times[i] : null;
        return (
          <View key={name} style={styles.step} accessible accessibilityLabel={`${on ? here : name}${done ? '، تمّ' : ''}`}>
            {i < STEPS.length - 1 ? <View style={[styles.rail, { backgroundColor: done ? ui.c.text : ui.c.sunken }]} /> : null}
            {on ? <Beat /> : null}
            <View style={[styles.mark, { backgroundColor: done ? ui.c.text : on ? ui.c.accent : ui.c.sunken }]}>{done ? <LineIcon name="check" size={13} color={ui.c.ground} /> : null}</View>
            <T as={on ? 'chipOn' : 'chip'} color={done || on ? ui.c.text : ui.c.muted} style={styles.grow}>
              {on ? here : name}
            </T>
            {time ? <N size={11.5}>{clock(time)}</N> : null}
          </View>
        );
      })}
    </View>
  );
}

function Beat() {
  const still = useStill();
  const beat = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, { toValue: 1, duration: 1200, easing: EASE, useNativeDriver: true }),
        Animated.timing(beat, { toValue: 0, duration: 1200, easing: EASE, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [beat, still]);
  return <Animated.View style={[styles.beat, { opacity: beat.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.08] }), transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.24] }) }] }]} />;
}

/** «3 أصناف · المتجر» — ويفتح ما فيه */
function Brief({ order }: { order: Order }) {
  const ui = useUi();
  const look = useLook();
  const [open, setOpen] = useState(false);
  const count = order.items.reduce((sum, line) => sum + line.qty, 0);
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <Press label={`${items(count)} من ${order.merchant_name}`} onPress={() => setOpen(!open)} style={styles.brief}>
        <Plate uri={null} art="bag" size={46} line={ui.c.line} />
        <View style={styles.grow}>
          <T as="row">{items(count)}</T>
          <T as="small" color={ui.c.muted} numberOfLines={1}>
            {order.merchant_name}
          </T>
        </View>
        <Cash value={order.total} currency={order.currency} size={15} />
        <View style={{ transform: [{ rotate: open ? '90deg' : '-90deg' }] }}>
          <LineIcon name="forward" size={18} color={ui.c.muted} />
        </View>
      </Press>
      {open ? (
        <View style={[styles.lines, { borderTopColor: ui.c.line }]}>
          <Lines order={order} />
          {order.customer_note ? (
            <T as="small" color={ui.c.muted}>
              {`ملاحظتك: ${order.customer_note}`}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Lines({ order }: { order: Order }) {
  const ui = useUi();
  return (
    <>
      {order.items.map((line, i) => (
        <View key={i} style={styles.item}>
          <N size={13} color={ui.c.accentText}>{`${line.qty}×`}</N>
          <View style={styles.grow}>
            <T as="item">{line.item_name}</T>
            {line.options.length > 0 ? (
              <T as="small" color={ui.c.muted}>
                {line.options.map((option) => option.option).join('، ')}
              </T>
            ) : null}
          </View>
          <Cash value={line.line_total} currency={order.currency} size={13.5} />
        </View>
      ))}
    </>
  );
}

function CallStore({ order }: { order: Order }) {
  const phone = order.merchant_phone;
  return phone ? <Line alone icon={{ line: 'phone' }} title="اتصل بالمتجر" note={order.merchant_name} onPress={() => call(phone)} /> : null;
}

function Captain({ order }: { order: Order }) {
  const ui = useUi();
  const look = useLook();
  const captain = order.captain;
  if (captain === null) return null;
  const phone = captain.phone;
  return (
    <View style={[styles.captain, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <View style={[styles.face, { backgroundColor: ui.c.sunken }]}>
        <T as="group">{captain.name.trim().slice(0, 1)}</T>
      </View>
      <View style={styles.grow}>
        <T as="row" numberOfLines={1}>
          {captain.name}
        </T>
        {/* الاسمُ لاتينيٌّ واللونُ عربيّ: في سطرٍ واحدٍ يختلطان ويُقصّ اللون */}
        {[captain.vehicle, captain.vehicle_color].map((line, i) =>
          line ? (
            <T key={i} as="small" color={ui.c.muted} numberOfLines={1}>
              {line}
            </T>
          ) : null,
        )}
      </View>
      {captain.plate_number ? (
        <View style={[styles.plate, { borderColor: ui.c.line }]}>
          <N size={12}>{captain.plate_number}</N>
        </View>
      ) : null}
      {phone ? (
        <Press label={`اتصل بالكابتن ${captain.name}`} onPress={() => call(phone)} style={[styles.phone, { backgroundColor: ui.c.accent }]}>
          <LineIcon name="phone" size={20} color={ui.c.onAccent} />
        </Press>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ في الطريق

function OnWay({ order, set }: { order: Order; set: (order: Order) => void }) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const { say } = useFeedback();
  const [way, setWay] = useState<Track | null>(null);
  const look2 = useCallback(async () => setWay(await fetchTrack(order.id)), [order.id]);
  usePolling(look2, 6_000);
  const eta = window(order);
  const ask = useAsk();
  const confirm = async () => {
    const yes = await ask({ title: 'استلمت طلبك؟', body: 'أكّد فقط بعد أن يصبح الطلب في يدك.', yes: 'نعم، استلمته', no: 'ليس بعد', lead: 'yes' });
    if (yes) await confirmDelivery(order.id).then(set, (error: unknown) => say(sayError(error)));
  };
  const from = way?.captain ?? way?.store ?? null;
  return (
    <View style={styles.grow}>
      <View style={styles.grow}>
        {way && from ? (
          <LiveMap
            buildStyle={mapStyle}
            center={[(from.lng + way.customer.lng) / 2, (from.lat + way.customer.lat) / 2]}
            zoom={13.6}
            cars={way.captain ? [{ id: 'captain', lat: way.captain.lat, lng: way.captain.lng, heading: null, car: 'economy' }] : []}
            me={[way.customer.lng, way.customer.lat]}
            full
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: ui.c.sunken }]} />
        )}
        <View style={[styles.float, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Round icon="back" label="رجوع" onMap onPress={nav.back} />
        </View>
      </View>
      <View style={[styles.sheet, { backgroundColor: ui.c.ground }]}>
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: Math.max(insets.bottom, 12) + 8 }} showsVerticalScrollIndicator={false}>
          <View style={styles.way}>
            <View style={styles.grow}>
              <T as="page" accessibilityRole="header">
                {order.at_door ? 'الكابتن عند بابك' : 'في الطريق إليك'}
              </T>
              <T as="small" color={ui.c.muted} numberOfLines={1}>
                {`من ${order.merchant_name}`}
              </T>
            </View>
            {eta && !order.at_door ? (
              <View style={styles.eta}>
                <N size={20}>{eta}</N>
                <T as="small" color={ui.c.muted}>
                  {order.is_late ? 'تأخّر قليلاً' : 'يصلك بين'}
                </T>
              </View>
            ) : null}
          </View>
          {order.delivery_code ? (
            <BlackBar float={false} style={styles.code}>
              <View style={styles.grow}>
                <T as="store" color={look.onBar}>
                  رمز التسليم
                </T>
                <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
                  قله بعد أن تستلم
                </T>
              </View>
              <View style={styles.digits} accessible accessibilityLabel={`الرمز ${order.delivery_code.split('').join(' ')}`}>
                {order.delivery_code.split('').map((digit, i) => (
                  <View key={i} style={styles.digit}>
                    <N size={19} color="#14161A">
                      {digit}
                    </N>
                  </View>
                ))}
              </View>
            </BlackBar>
          ) : null}
          <Captain order={order} />
          <View style={styles.pay}>
            <LineIcon name={order.payment_method} size={19} color={ui.c.muted} />
            {order.payment_method === 'wallet' ? (
              <T as="chip">مدفوع من المحفظة</T>
            ) : (
              <>
                <T as="chip">جهّز</T>
                <Cash value={order.total} currency={order.currency} size={15} color={ui.c.accentText} />
                <T as="chip">نقداً</T>
              </>
            )}
            <View style={styles.grow} />
            {order.can_confirm ? (
              <Press label="استلمت طلبي" onPress={confirm} style={[styles.small, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
                <T as="chipOn">استلمت طلبي</T>
              </Press>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function Review({ order }: { order: Order }) {
  return (
    <View style={styles.grow}>
      <Top order={order} title="يراجعه مشرف TAXO" chip={null} store={1} captain={0.84} waiting="captain" sub="قال الكابتن إنه لم يستطع تسليم طلبك" />
      <ScrollView contentContainerStyle={[styles.body, styles.first, styles.free]} showsVerticalScrollIndicator={false}>
        <Line alone icon={{ mark: 'shield' }} title="المشرف يسمع من الطرفين" note="ويصلك قراره هنا، وإن استحقّ لك مبلغ يعود إلى محفظتك" />
        <Captain order={order} />
        <Brief order={order} />
        <CallStore order={order} />
      </ScrollView>
    </View>
  );
}

// ------------------------------------------------------------------ وصل

const TAGS = {
  store: [
    ['hot', 'ساخن'],
    ['as_ordered', 'كما طلبته'],
    ['well_packed', 'مغلّف جيداً'],
  ],
  captain: [
    ['fast', 'سريع'],
    ['polite', 'مهذّب'],
    ['careful', 'حافظ على الطلب'],
  ],
} as const;

interface Opinion {
  stars: number;
  tags: string[];
}

function Done({ order, set }: { order: Order; set: (order: Order) => void }) {
  const nav = useNav();
  const { say } = useFeedback();
  const [store, setStore] = useState<Opinion>({ stars: 0, tags: [] });
  const [captain, setCaptain] = useState<Opinion>({ stars: 0, tags: [] });
  const time = at(order, 'delivered');
  const both = store.stars > 0 && captain.stars > 0;
  const submit = async () => {
    try {
      let fresh = order;
      if (order.store_stars === null && store.stars > 0) fresh = await rate(order.id, 'store', store.stars, store.tags);
      if (order.captain_stars === null && captain.stars > 0) fresh = await rate(order.id, 'captain', captain.stars, captain.tags);
      set(fresh);
      say('شكراً، وصل تقييمك');
      nav.back();
    } catch (error) {
      say(sayError(error));
    }
  };
  return (
    <View style={styles.grow}>
      <Top order={order} title="وصل طلبك" chip={time ? `سُلّم ${ltr(clock(time))}` : null} store={1} captain={1} sub="صحتين وعافية" />
      <ScrollView contentContainerStyle={[styles.body, styles.first]} showsVerticalScrollIndicator={false}>
        {order.store_stars === null ? <Rate title={order.merchant_name} note="الطعام والتغليف" tags={TAGS.store} value={store} onChange={setStore} /> : null}
        {order.captain_stars === null && order.delivered_by ? <Rate title={order.delivered_by} note="التوصيل" tags={TAGS.captain} value={captain} onChange={setCaptain} /> : null}
        <ReportCard order={order} />
        <Brief order={order} />
      </ScrollView>
      <CtaDock>
        <Cta label={both ? 'أرسل التقييمين' : 'أرسل التقييم'} disabled={store.stars === 0 && captain.stars === 0} onPress={submit} testID="order-rate" />
      </CtaDock>
    </View>
  );
}

function Rate({ title, note, tags, value, onChange }: { title: string; note: string; tags: readonly (readonly [string, string])[]; value: Opinion; onChange: (value: Opinion) => void }) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={[styles.rate, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <T as="sub" numberOfLines={1}>
        {title}
      </T>
      <T as="small" color={ui.c.muted}>
        {note}
      </T>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Press key={n} label={`${title}، ${n} من 5`} selected={value.stars === n} onPress={() => onChange({ ...value, stars: n })} style={styles.star}>
            <LineIcon name="star" size={32} filled color={n <= value.stars ? ui.c.accent : ui.c.sunken} />
          </Press>
        ))}
      </View>
      {value.stars > 0 ? (
        <View style={styles.tags}>
          {tags.map(([key, name]) => {
            const on = value.tags.includes(key);
            return (
              <Press
                key={key}
                label={name}
                selected={on}
                onPress={() => onChange({ ...value, tags: on ? value.tags.filter((tag) => tag !== key) : [...value.tags, key] })}
                style={[styles.tag, { backgroundColor: on ? ui.c.surface : ui.c.sunken, boxShadow: on ? `0 0 0 2.5px ${ui.c.accent}` : 'none' }]}
              >
                <T as={on ? 'chipOn' : 'chip'}>{name}</T>
              </Press>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function Past({ order }: { order: Order }) {
  const nav = useNav();
  const again = useReorder();
  const time = at(order, 'delivered') ?? order.closed_at;
  return (
    <View style={styles.grow}>
      <PageHeader title={number(order)} onBack={nav.back} />
      <Shop order={order} note={time ? `وصل ${day(time)} ${ltr(clock(time))}` : 'وصل'} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <ReportCard order={order} />
        <Panel>
          <View style={styles.pad}>
            <Lines order={order} />
          </View>
        </Panel>
        <Totals
          subtotal={order.subtotal}
          delivery={order.delivery_fee}
          service={order.service_fee}
          total={order.total}
          currency={order.currency}
          label={order.payment_method === 'wallet' ? 'دُفع من المحفظة' : 'دُفع نقداً'}
        />
        <Line alone icon={{ line: 'place' }} title="وُصّل إلى" note={order.address_text} />
      </ScrollView>
      <CtaDock>
        <Cta label="اطلبه ثانيةً" onPress={() => again(order)} testID="order-again" />
      </CtaDock>
    </View>
  );
}

function Shop({ order, note }: { order: Order; note: string }) {
  const look = useLook();
  return (
    <BlackBar style={styles.shop}>
      <Plate uri={null} art="shop" size={46} />
      <View style={styles.grow}>
        <T as="store" color={look.onBar} numberOfLines={1}>
          {order.merchant_name}
        </T>
        <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
          {note}
        </T>
      </View>
    </BlackBar>
  );
}

// ------------------------------------------------------------------ لم يتمّ

/** ما حدث بكلمته — والسببُ الذي كتبه المتجرُ يُعرض كما كتبه */
function why(order: Order): { title: string; body: string } {
  if (order.status === 'expired') return { title: 'لم يردّ المتجر', body: 'أُلغي الطلب وحده، ولم يُخصم منك شيء.' };
  if (order.cancelled_by === 'customer') return { title: 'ألغيت الطلب', body: 'لم يُخصم منك شيء.' };
  if (order.cancel_reason === 'undeliverable') return { title: 'لم يُسلَّم الطلب', body: 'راجعه مشرف TAXO وأغلقه.' };
  if (order.cancelled_by === 'merchant') {
    const said: Record<string, string> = {
      out_of_stock: 'نفد صنف من طلبك، فأُلغي ولم يُخصم منك شيء.',
      too_busy: 'المطبخ مزدحم الآن ولا يستقبل طلباً جديداً.',
      closing: 'المتجر يغلق الآن.',
      cannot_deliver_note: 'لا يستطيع المتجر تنفيذ ملاحظتك.',
    };
    return { title: 'اعتذر المتجر', body: order.cancel_note ?? said[order.cancel_reason ?? ''] ?? 'لم يستطع المتجر إكمال طلبك.' };
  }
  return { title: 'أُلغي الطلب', body: order.cancel_note ?? 'أغلقته الإدارة.' };
}

function Failed({ order }: { order: Order }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const again = useReorder();
  const { title, body } = why(order);
  // المبلغُ عاد كاملاً — إلا ما قرّره مشرفٌ في طلبٍ لم يُسلَّم، فالمحفظةُ هي التي تقول
  const back = order.payment_method === 'wallet' && order.cancel_reason !== 'undeliverable';
  return (
    <View style={styles.grow}>
      <PageHeader title={number(order)} onBack={nav.back} />
      <ScrollView contentContainerStyle={[styles.body, styles.first]} showsVerticalScrollIndicator={false}>
        <Notice compact mark="shop" cut title={title} body={body} />
        {back ? (
          <Press label="افتح المحفظة" onPress={() => nav.reset('wallet')} style={[styles.refund, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
            <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
              <LineIcon name="wallet" size={21} color={look.onLine} />
            </View>
            <T as="row" style={styles.grow}>
              عاد المبلغ إلى محفظتك
            </T>
            <Cash value={order.total} currency={order.currency} size={16} plus color={look.onLine} />
          </Press>
        ) : null}
        <Head>ما كان في الطلب</Head>
        <Panel>
          <View style={styles.pad}>
            <Lines order={order} />
          </View>
        </Panel>
        <Press label="ضع الأصناف في سلتي" onPress={() => again(order)} outerStyle={styles.center} style={styles.link}>
          <Mark name="again" size={18} color={ui.c.accentText} />
          <T as="chipOn" color={ui.c.accentText}>
            ضعها في سلتي ثانيةً
          </T>
        </Press>
      </ScrollView>
      <CtaDock>
        <Cta label="متاجر مفتوحة قربك" onPress={() => nav.reset('home')} />
      </CtaDock>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  hero: { height: 168, marginHorizontal: 16 },
  text: { position: 'absolute', start: 0, top: 6, width: '56%', alignItems: 'flex-start', gap: 7, zIndex: 3 },
  chip: { height: 27, borderRadius: 14, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  spot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#FF7A45' },
  wide: { paddingHorizontal: 24 },
  shop: { paddingStart: 7, paddingEnd: 22 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK, gap: 12 },
  free: { paddingBottom: 40 },
  first: { paddingTop: 20 },
  steps: { borderRadius: 28, paddingHorizontal: 18, paddingVertical: 12 },
  step: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 13 },
  mark: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rail: { position: 'absolute', start: 10.5, top: 30, width: 3, height: 24, borderRadius: 2 },
  beat: { position: 'absolute', start: -5, top: 4, width: 34, height: 34, borderRadius: 17, backgroundColor: '#F05A28' },
  card: { borderRadius: 28, overflow: 'hidden' },
  brief: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingVertical: 10 },
  lines: { borderTopWidth: 1, marginHorizontal: 16, paddingVertical: 10, gap: 8 },
  pad: { paddingVertical: 8, gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 34 },
  captain: { minHeight: 68, borderRadius: 28, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 11 },
  face: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  plate: { height: 32, borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 10, justifyContent: 'center', direction: 'ltr' },
  phone: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  float: { position: 'absolute', start: SIZE.page, end: SIZE.page, flexDirection: 'row' },
  sheet: { maxHeight: '62%', marginTop: -34, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingHorizontal: 14, paddingTop: 18 },
  way: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6 },
  eta: { alignItems: 'flex-end' },
  code: { paddingStart: 20, paddingEnd: 8 },
  digits: { flexDirection: 'row', gap: 5, direction: 'ltr' },
  digit: { width: 38, height: 44, borderRadius: 15, backgroundColor: '#F05A28', alignItems: 'center', justifyContent: 'center' },
  pay: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 6 },
  small: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  rate: { borderRadius: 28, paddingHorizontal: 16, paddingVertical: 14, alignItems: 'flex-start' },
  stars: { alignSelf: 'center', flexDirection: 'row', gap: 6, marginTop: 6, direction: 'ltr' },
  star: { width: 46, height: 48, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  tag: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  refund: { minHeight: 70, borderRadius: 28, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 15 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  center: { alignSelf: 'center' },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 },
});
