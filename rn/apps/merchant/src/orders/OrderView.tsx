// **الطلبُ الواحد** — صفحةٌ تتبع حالَه: أقبله أو أعتذر، أحضّره، أسلّمه للكابتن، ثمّ يصير في السجل.
import { type ReactNode, useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { LineIcon, Press, Skeleton, usePending, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { CallLines } from '@taxo/delivery/call/CallButtons';
import { useAsk } from '@taxo/delivery/kit/Ask';
import { amount, clock, day, isZero, ltr, mmss } from '@taxo/delivery/kit/format';
import { Hero } from '@taxo/delivery/kit/Hero';
import { Hint } from '@taxo/delivery/kit/fields';
import { artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Cta, CtaDock, DOCK, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { Head, Line, Panel } from '@taxo/delivery/kit/rows';
import { Cash, T } from '@taxo/delivery/kit/text';
import { useLeft } from '@taxo/delivery/state/polling';

import { accept, ready, reprint, shortPaid } from '../api/endpoints';
import type { StoreOrder } from '../api/types';
import { useNav } from '../nav';
import { useOrder, useOrders } from '../state/orders';
import { useMenu, useStore, useStores, useTry } from '../state/store';
import { DueLine, Lines, PlateTag, PrepTimes, useNow } from './pieces';
import { FILL, PREP, WAITING, dueOf, ended, minutes, name, number, readyAt, stageOf, why } from './stage';

const call = (phone: string) => void Linking.openURL(`tel:${phone}`).catch(() => undefined);

interface Props {
  order: StoreOrder;
  set: (order: StoreOrder) => void;
}

export function OrderView({ id }: { id: string }) {
  const nav = useNav();
  const { order, error, set, reload } = useOrder(id);
  const { see } = useOrders();
  useEffect(() => see(id), [id, see]);
  if (order === null)
    return (
      <View style={styles.grow}>
        <PageHeader title="الطلب" onBack={nav.back} />
        {error !== null ? (
          <Middle>
            <Notice mark="wifi" cut title="تعذّر فتح الطلب" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: reload }} />
          </Middle>
        ) : (
          <View style={styles.body}>
            <Skeleton height={120} round={28} />
            <Skeleton height={220} round={28} />
          </View>
        )}
      </View>
    );
  switch (stageOf(order)) {
    case 'new':
      return <Fresh key="new" order={order} set={set} />;
    case 'prep':
    case 'way':
      return <Preparing key="prep" order={order} set={set} />;
    case 'wait':
    case 'late':
      return <Waiting key="wait" order={order} set={set} />;
    case 'here':
      return <Handing key="here" order={order} set={set} />;
    default:
      return <Past key="old" order={order} />;
  }
}

function Top({ order, title, chip, over, sub, isNumber }: { order: StoreOrder; title: string; chip: string | null; over?: string; sub?: string; isNumber?: boolean }) {
  const nav = useNav();
  const { store } = useStore();
  const { pictureOf } = useMenu();
  const stage = stageOf(order);
  return (
    <PageHeader title={isNumber ? '' : `طلب ${number(order)}`} onBack={nav.back} tall>
      <Hero over={over} title={title} number={isNumber} chip={chip} sub={sub} store={FILL[stage][0]} captain={FILL[stage][1]} waiting={WAITING[stage]} uri={pictureOf(order)} art={artOf(store.category)} />
    </PageHeader>
  );
}

// ------------------------------------------------------------------ جديد

function Fresh({ order, set }: Props) {
  const nav = useNav();
  const { store, branch } = useStore();
  const attempt = useTry();
  const left = useLeft(order.accept_by);
  const usual = store.branches.find((row) => row.id === order.branch_id)?.prep_time_default_min ?? branch.prep_time_default_min;
  // أقربُ الأوقات الأربعة إلى عادة المتجر
  const [prep, setPrep] = useState(() => PREP.reduce((best, minutes) => (Math.abs(minutes - usual) < Math.abs(best - usual) ? minutes : best), PREP[0] ?? 15));
  const yes = async () => void (await attempt(async () => set(await accept(store.id, order.id, prep)), 'قُبل الطلب، والزبون يعرف'));
  return (
    <View style={styles.grow}>
      <Top order={order} title="طلب جديد" chip={left > 0 ? `يُلغى بعد ${ltr(mmss(left))}` : 'انتهى وقت القبول'} />
      <BlackBar style={styles.due}>
        <DueLine due={dueOf(order)} currency={order.currency} />
      </BlackBar>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Lines order={order} />
        <Head>متى يجهز؟</Head>
        <PrepTimes value={prep} onChange={setPrep} />
      </ScrollView>
      <CtaDock>
        <Two no="اعتذر" onNo={() => nav.open({ name: 'refuse', id: order.id })}>
          <Cta label="اقبل الطلب" onPress={yes} disabled={left <= 0} testID="order-accept" />
        </Two>
      </CtaDock>
    </View>
  );
}

/** زرّان: الأصغرُ يعتذر والأكبرُ يفعل */
export function Two({ no, onNo, children }: { no: string; onNo: () => void | Promise<void>; children: ReactNode }) {
  const ui = useUi();
  const look = useLook();
  const [busy, run] = usePending(onNo);
  return (
    <View style={styles.two}>
      <Press label={no} disabled={busy} onPress={run} style={[styles.no, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
        <T as="store">{no}</T>
      </Press>
      <View style={styles.grow}>{children}</View>
    </View>
  );
}

// ------------------------------------------------------------------ في المطبخ

function CaptainBar({ order }: { order: StoreOrder }) {
  const ui = useUi();
  const look = useLook();
  const captain = order.captain;
  const phone = captain?.phone;
  const title = captain ? (order.captain_arrived_at ? `${name(order)} وصل` : `${name(order)} في الطريق`) : 'نختار أقرب كابتن';
  const about = captain ? ([captain.vehicle, captain.vehicle_color].filter(Boolean).join('، ') || 'كابتن TAXO') : 'يظهر اسمه هنا حين يقبل';
  return (
    <BlackBar style={styles.captain}>
      <View style={styles.grow}>
        <T as="store" color={look.onBar} numberOfLines={1}>
          {title}
        </T>
        <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
          {about}
        </T>
      </View>
      {captain?.plate_number ? <PlateTag text={captain.plate_number} /> : null}
      {phone ? (
        <Press label={`اتصل بالكابتن ${name(order)}`} onPress={() => call(phone)} style={[styles.phone, { backgroundColor: '#F05A28' }]}>
          <LineIcon name="phone" size={20} color={ui.c.onAccent} />
        </Press>
      ) : null}
    </BlackBar>
  );
}

function More({ order, set }: Props) {
  const nav = useNav();
  const { store } = useStore();
  const { devices } = useStores();
  const attempt = useTry();
  const phone = order.customer_phone;
  const again = async () => void (await attempt(async () => set(await reprint(store.id, order.id)), 'يطبعه الجهاز الآن'));
  return (
    <Panel>
      {phone || order.calls.includes('customer') ? <CallLines orderId={order.id} to="customer" name={order.customer_name} phone={phone} calls={order.calls} /> : null}
      {devices.some((row) => row.is_paired && row.branch_id === order.branch_id) ? <Line icon={{ mark: 'print' }} title="اطبع ثانيةً" note="على جهاز الكاشير في متجرك" onPress={again} /> : null}
      <Line icon={{ line: 'close' }} title="لا أستطيع إكماله" note="نفد صنف أو سبب آخر" onPress={() => nav.open({ name: 'refuse', id: order.id })} />
    </Panel>
  );
}

function Preparing({ order, set }: Props) {
  const { store } = useStore();
  const attempt = useTry();
  const now = useNow();
  const due = order.expected_ready_at;
  const late = due !== null && new Date(due).getTime() < now;
  const done = async () => void (await attempt(async () => set(await ready(store.id, order.id))));
  return (
    <View style={styles.grow}>
      <Top order={order} title="يُجهَّز" chip={due === null ? null : late ? `كان موعده ${ltr(clock(due))}` : `قبل ${ltr(clock(due))}`} />
      <CaptainBar order={order} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Lines order={order} ticks />
        <More order={order} set={set} />
      </ScrollView>
      <CtaDock>
        <Cta label="جاهز للاستلام" onPress={done} testID="order-ready" />
      </CtaDock>
    </View>
  );
}

// ------------------------------------------------------------------ جاهز

function Waiting({ order, set }: Props) {
  const look = useLook();
  const now = useNow();
  const since = readyAt(order);
  const late = order.captain === null;
  const gone = since ? minutes(new Date(since).getTime(), now) : 0;
  return (
    <View style={styles.grow}>
      <Top order={order} title={late ? 'لا كابتن بعد' : 'الطلب جاهز'} chip={gone > 0 ? `جاهز منذ ${gone} د` : 'جاهز الآن'} />
      {late ? (
        <BlackBar style={styles.wide}>
          <View style={styles.grow}>
            <T as="store" color={look.onBar} numberOfLines={1}>
              نبحث عن كابتن
            </T>
            <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
              لا تفعل شيئاً، أبقِ الطلب ساخناً
            </T>
          </View>
        </BlackBar>
      ) : (
        <CaptainBar order={order} />
      )}
      <ScrollView contentContainerStyle={[styles.body, styles.free]} showsVerticalScrollIndicator={false}>
        <Lines order={order} />
        <More order={order} set={set} />
      </ScrollView>
    </View>
  );
}

function Handing({ order, set }: Props) {
  const ui = useUi();
  const look = useLook();
  const { store } = useStore();
  const attempt = useTry();
  const ask = useAsk();
  const due = dueOf(order);
  const who = name(order);
  const captain = order.captain;
  const phone = captain?.phone;
  const short = async () => {
    if (await ask({ title: 'المبلغ ناقص؟', body: `نخبر ${who} ومشرف TAXO، ويراجعانه معك.`, yes: 'نعم، المبلغ ناقص', no: 'لا، وصلني كاملاً' }))
      await attempt(async () => set(await shortPaid(store.id, order.id)), 'وصل البلاغ إلى المشرف');
  };
  return (
    <View style={styles.grow}>
      <Top order={order} over="سلّم الطلب" title={`#${order.order_no}`} isNumber chip={`${who} عندك الآن`} />
      <BlackBar style={styles.due}>
        <DueLine due={due} currency={order.currency} title={due.cash ? 'استلم منه نقداً' : 'لا تأخذ منه شيئاً'} note={due.cash ? 'قبل أن يأخذ الطلب' : 'مدفوع، ويصلك مع التسوية'} />
      </BlackBar>
      <ScrollView contentContainerStyle={[styles.body, styles.free]} showsVerticalScrollIndicator={false}>
        {captain ? (
          <View style={[styles.person, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
            <View style={styles.grow}>
              <T as="row" numberOfLines={1}>
                {captain.name}
              </T>
              <T as="small" color={ui.c.muted} numberOfLines={2}>
                {[captain.vehicle, captain.vehicle_color].filter(Boolean).join('، ')}
              </T>
            </View>
            {captain.plate_number ? <PlateTag text={captain.plate_number} /> : null}
            {phone ? (
              <Press label={`اتصل بالكابتن ${who}`} onPress={() => call(phone)} style={[styles.phone, { backgroundColor: ui.c.accent }]}>
                <LineIcon name="phone" size={20} color={ui.c.onAccent} />
              </Press>
            ) : null}
          </View>
        ) : null}
        <Lines order={order} ticks />
        {due.cash ? (
          order.short_paid_at ? (
            <Shortage order={order} />
          ) : (
            <Line alone icon={{ line: 'help' }} title="المبلغ ناقص؟" note="يراجعه مشرف TAXO معكما" onPress={() => void short()} />
          )
        ) : null}
        <Hint icon={{ line: 'check' }}>{due.cash ? `تُغلق وحدها حين يؤكد ${who} الدفع` : `تُغلق وحدها حين يستلم ${who} الطلب`}</Hint>
      </ScrollView>
    </View>
  );
}

// ------------------------------------------------------------------ في السجل

function Past({ order }: { order: StoreOrder }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const gone = stageOf(order) === 'gone';
  const sold = order.status === 'delivered' || gone;
  const due = dueOf(order);
  const title = gone ? (order.status === 'pending_review' ? 'يراجعه مشرف TAXO' : `استلمه ${name(order)}`) : ended(order);
  const reasoned = order.status === 'rejected' || order.cancelled_by === 'merchant';
  const note = sold ? (due.cash ? 'دفع لك الكابتن نقداً' : 'في كشف التسوية') : reasoned ? 'لم يدفع أحد شيئاً' : order.cancel_note ?? 'لم يدفع أحد شيئاً';
  const when = order.closed_at ?? order.placed_at;
  return (
    <View style={styles.grow}>
      <PageHeader title={`طلب ${number(order)}`} onBack={nav.back} />
      <BlackBar style={styles.due}>
        <View style={[styles.disc, { backgroundColor: sold ? '#F05A28' : look.barSoft }]}>
          <LineIcon name={sold ? 'check' : 'close'} size={21} color={sold ? ui.c.onAccent : look.onBar} />
        </View>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {reasoned ? 'اعتذرت عنه' : title}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {reasoned ? why(order) : note}
          </T>
        </View>
        {sold ? <Cash value={due.money} currency={order.currency} size={18} color={look.onBar} /> : null}
      </BlackBar>
      <ScrollView contentContainerStyle={[styles.body, styles.free]} showsVerticalScrollIndicator={false}>
        {order.report ? <Report order={order} report={order.report} /> : null}
        <Shortage order={order} />
        <Lines order={order} />
        <Panel>
          <Line icon={{ mark: 'clock' }} title={`${day(when)} ${ltr(clock(when))}`} note={order.customer_name} />
          {sold && !isZero(order.commission_amount) ? <Line icon={{ mark: 'doc' }} title="عمولة TAXO" end={<Cash value={order.commission_amount} currency={order.currency} size={14} />} /> : null}
        </Panel>
      </ScrollView>
    </View>
  );
}

const OWED = { waiting: 'ينتظر سداد الكابتن', paid: 'سُدّد', cancelled: 'أُلغي بعد المراجعة' };

/** «المبلغ ناقص»: يراجعه المشرف، ثمّ كم ثبت، وأوَصل أم ينتظر */
function Shortage({ order }: { order: StoreOrder }) {
  const ui = useUi();
  const look = useLook();
  const told = order.shortage;
  if (told === null)
    return order.short_paid_at ? <Line alone icon={{ mark: 'shield' }} title="المشرف يراجع المبلغ" note={`أبلغته ${ltr(clock(order.short_paid_at))}`} /> : null;
  if (told.state === null) return <Line alone icon={{ mark: 'shield' }} title="لم يثبت نقص في المبلغ" note={told.note} />;
  const part = told.state === 'waiting' && !isZero(told.paid_amount);
  return (
    <View style={[styles.report, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <T as="sub">المبلغ ناقص من الكابتن</T>
      <T color={ui.c.muted}>{told.note}</T>
      <View style={[styles.answer, { borderTopColor: ui.c.line }]}>
        <View style={styles.grow}>
          <T as="row">{OWED[told.state]}</T>
          {part ? (
            <T as="small" color={ui.c.muted}>
              {`سدّد ${ltr(amount(told.paid_amount))}، وبقي ${ltr(amount(told.left_amount))}`}
            </T>
          ) : told.state === 'waiting' ? (
            <T as="small" color={ui.c.muted}>
              يصلك حين يسدّده
            </T>
          ) : null}
        </View>
        <Cash value={told.amount} currency={order.currency} size={16} />
      </View>
    </View>
  );
}

const DECIDED = { full: 'أُعيد المبلغ للزبون', partial: 'أُعيد جزء من المبلغ للزبون', rejected: 'لم يُقبل البلاغ' };

function Report({ order, report }: { order: StoreOrder; report: NonNullable<StoreOrder['report']> }) {
  const ui = useUi();
  const look = useLook();
  const paid = !isZero(report.charged_amount);
  return (
    <View style={[styles.report, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <T as="sub">{`بلاغ الزبون: ${report.reason_text}`}</T>
      {report.note ? <T color={ui.c.muted}>{report.note}</T> : null}
      <View style={[styles.answer, { borderTopColor: ui.c.line }]}>
        <View style={styles.grow}>
          <T as="row">{report.decision ? DECIDED[report.decision] : 'يراجعه مشرف TAXO'}</T>
          <T as="small" color={ui.c.muted}>
            {report.decision === null ? 'يصلك القرار هنا' : paid ? 'من رصيدك عند TAXO' : report.decision === 'rejected' ? (report.decision_note ?? 'لا شيء عليك') : 'على حساب TAXO، لا شيء عليك'}
          </T>
          {paid && report.decision_note ? (
            <T as="small" color={ui.c.muted}>
              {report.decision_note}
            </T>
          ) : null}
        </View>
        {paid ? <Cash value={`-${report.charged_amount}`} currency={order.currency} size={16} color={ui.c.danger} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK, gap: 12 },
  free: { paddingBottom: 40 },
  due: { paddingStart: 7, paddingEnd: 22 },
  wide: { paddingHorizontal: 24 },
  captain: { paddingStart: 24, paddingEnd: 7 },
  two: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  no: { height: SIZE.bar, borderRadius: SIZE.bar / 2, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  phone: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  person: { minHeight: 72, borderRadius: 28, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 11 },
  report: { borderRadius: 28, paddingHorizontal: 18, paddingVertical: 14, gap: 4 },
  answer: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, marginTop: 8, paddingTop: 10 },
});
