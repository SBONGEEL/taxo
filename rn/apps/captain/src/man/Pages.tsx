// **ما يعلو الشريطَ السفليّ في وضع التوصيل** — العرضُ أوّلاً، ثمّ نهايةُ طلب، ثمّ صفحةٌ فتحها، ثمّ الطلبُ الذي بيده.
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { PageTexture, Skeleton, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getDebtState, getDriverWallet } from '@/api/endpoints';
import type { DriverDebtState } from '@/api/types';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { Chip, Field, Hint } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { amount, clock, day, freshKey, isZero, items, ltr, sign } from '@taxo/delivery/kit/format';
import { Hero } from '@taxo/delivery/kit/Hero';
import { SIZE } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Cta, CtaDock, DOCK, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { type Photo, pickPhoto } from '@taxo/delivery/kit/photo';
import { Head, Line, Panel } from '@taxo/delivery/kit/rows';
import { Cash, T } from '@taxo/delivery/kit/text';

import * as api from './api';
import type { CaptainOrder } from './api';
import { Job } from './Job';
import { jobsOf, useMan } from './Man';
import { CashSheet } from './ManHome';
import { Offer } from './Offer';
import { BarIcon, BarText, Sums } from './pieces';
import { REASONS, SOURCES, arrivedAt, number, orders, pickedUp, rest } from './words';

const CUT = 'الإنترنت لا يصل. تحقّق منه وأعد المحاولة.';
const said = (error: unknown) => (error instanceof ApiError ? error.message : CUT);

/** `onPayDebt`: صفحةُ «المستحقّات» القائمة — كليك والحوالة وما فيها. */
export function ManPages({ onPayDebt }: { onPayDebt: () => void }) {
  const ui = useUi();
  const { state, mode, ended, page, open } = useMan();
  const [chosen, setChosen] = useState<string | null>(null);
  const [cash, setCash] = useState(false);
  const jobs = jobsOf(state);
  // من لم يُستلم بعدُ أوّلاً: المتجرُ واحدٌ غالباً، ثمّ الطريقُ إلى الزبائن
  const job = jobs.find((row) => row.id === chosen) ?? jobs.find((row) => !pickedUp(row)) ?? jobs[0] ?? null;

  useEffect(() => {
    if (page === null) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      open(page.name === 'old' ? { name: 'history' } : null);
      return true;
    });
    return () => back.remove();
  }, [open, page]);
  // صفحةٌ فُتحت من طلبٍ انتهى لا تبقى فوق غيره
  const orphan = page !== null && ((page.name === 'fail' && job === null) || (page.name === 'two' && jobs.length < 2));
  useEffect(() => {
    if (orphan) open(null);
  }, [open, orphan]);

  if (mode !== 'delivery') return null;
  const offer = state?.offer ?? null;
  let body: ReactNode = null;
  if (offer) body = <Offer key={offer.order_id} offer={offer} onNoCash={() => setCash(true)} />;
  else if (ended) body = <Ended key={ended.order.id} order={ended.order} before={ended.before} next={jobs.length > 0} />;
  else if (page?.name === 'debt') body = <Debt onBack={() => open(null)} onOther={onPayDebt} />;
  else if (page?.name === 'history') body = <History onBack={() => open(null)} />;
  else if (page?.name === 'old') body = <Old order={page.order} onBack={() => open({ name: 'history' })} />;
  else if (page?.name === 'fail' && job) body = <Fail key={job.id} order={job} onBack={() => open(null)} />;
  else if (page?.name === 'two')
    body = (
      <Two
        jobs={jobs}
        onBack={() => open(null)}
        onPick={(id) => {
          setChosen(id);
          open(null);
        }}
      />
    );
  else if (job) body = <Job key={job.id} order={job} />;
  return (
    <>
      {body ? <View style={[styles.over, { backgroundColor: ui.c.ground, direction: ui.direction }]}>{body}</View> : null}
      <CashSheet open={cash} onClose={() => setCash(false)} />
    </>
  );
}

function Screen({ testID, children }: { testID: string; children: ReactNode }) {
  return (
    <View style={styles.root} testID={testID}>
      <PageTexture />
      {children}
    </View>
  );
}

// ------------------------------------------------------------------ نهايةُ الطلب

function Ended({ order, before, next }: { order: CaptainOrder; before: CaptainOrder; next: boolean }) {
  const { state, dismissEnded } = useMan();
  const cta = (
    <CtaDock>
      <Cta testID="man-next" label={next ? 'إلى الطلب الثاني' : 'الطلب التالي'} onPress={dismissEnded} />
    </CtaDock>
  );
  if (order.status !== 'delivered')
    return (
      <Screen testID="man-cancelled">
        <PageHeader plain title={`طلب ${number(order.order_no)}`} />
        <Middle bottom={DOCK}>
          <Notice
            art="bag"
            cut
            title={before.status === 'pending_review' ? 'قرّر المشرف' : 'أُلغي الطلب'}
            body={before.status === 'pending_review' ? 'أُغلق البلاغ. ما لك وما عليك يظهر في محفظتك ومستحقاتك.' : 'أُلغي قبل أن تستلمه، فلا تدفع للمتجر شيئاً.'}
          />
        </Middle>
        {cta}
      </Screen>
    );
  const { money } = order;
  return (
    <Screen testID="man-done">
      <PageHeader plain tall title={`طلب ${number(order.order_no)}`}>
        <Hero over="سُلّم، وربحك" number title={amount(money.earning)} chip={`${sign(money.currency)} من هذا الطلب`} store={1} captain={1} />
      </PageHeader>
      <BlackBar style={styles.bar}>
        <BarIcon icon={{ line: 'earnings' }} />
        <BarText title="صافي اليوم" note={state ? orders(state.today.orders) : ''} />
        {state ? <Cash value={state.today.earned} currency={state.currency} size={18} color="#FFFFFF" /> : null}
      </BlackBar>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Sums money={money} />
        {money.payment_method === 'wallet' ? (
          <Hint icon={{ line: 'wallet' }}>وصل ربحك إلى محفظتك</Hint>
        ) : isZero(money.owed_to_taxo) ? null : (
          <Hint icon={{ line: 'cash' }}>حصة TAXO معك نقداً، وتُسدَّد من محفظتك أو بحوالة</Hint>
        )}
      </ScrollView>
      {cta}
    </Screen>
  );
}

// ------------------------------------------------------------------ طلبان

function Two({ jobs, onBack, onPick }: { jobs: CaptainOrder[]; onBack: () => void; onPick: (id: string) => void }) {
  return (
    <Screen testID="man-orders">
      <PageHeader plain title={jobs.length === 2 ? 'معك طلبان' : 'طلباتك الجارية'} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {jobs.map((order) => {
          const picked = pickedUp(order);
          const { money } = order;
          return (
            <Line
              key={order.id}
              alone
              icon={picked ? { line: 'pin' } : { mark: 'shop' }}
              title={picked ? (order.customer?.name ?? 'الزبون') : order.store.merchant_name}
              note={`${number(order.order_no)}، ${picked ? (isZero(money.collect_from_customer) ? 'مدفوع' : `تأخذ ${ltr(amount(money.collect_from_customer))}`) : isZero(money.pay_merchant) ? 'لم تستلمه، مدفوع' : `لم تستلمه، تدفع ${ltr(amount(money.pay_merchant))}`}`}
              onPress={() => onPick(order.id)}
            />
          );
        })}
      </ScrollView>
    </Screen>
  );
}

// ------------------------------------------------------------------ تعذّر التسليم

function Fail({ order, onBack }: { order: CaptainOrder; onBack: () => void }) {
  const ui = useUi();
  const { say } = useFeedback();
  const { act, open } = useMan();
  const there = arrivedAt(order, 'customer');
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const shoot = async () => {
    try {
      const next = await pickPhoto();
      if (next) setPhoto(next);
    } catch {
      say('لم تُفتح الصورة، جرّب غيرها');
    }
  };
  const send = async () => {
    if (reason === null) return say('اختر السبب أولاً');
    if (reason === 'other' && !note.trim()) return say('اكتب ما حدث ليفهم المشرف');
    if (photo === null) return say('أضف صورة المكان أولاً، فهي تحميك');
    if (await act(() => api.undeliverable(order.id, reason, note.trim(), photo))) {
      open(null);
      say('وصل البلاغ إلى المشرف. أبقِ الطلب معك');
    }
    return undefined;
  };
  return (
    <Screen testID="man-undeliverable">
      <PageHeader plain title="تعذّر التسليم" onBack={onBack} />
      <FormScroll contentContainerStyle={styles.body}>
        <Head>ما السبب؟</Head>
        <View style={styles.reasons}>
          {REASONS.filter((row) => there || row.early).map((row) => (
            <View key={row.key} style={styles.reason}>
              <Chip big wide text={row.text} on={reason === row.key} onPress={() => setReason(row.key)} />
            </View>
          ))}
        </View>
        {there ? null : <Hint icon={{ line: 'pin' }}>بقية الأسباب تظهر بعد أن تضغط «وصلت إلى الزبون»</Hint>}
        {reason === 'other' ? <Field label="ما الذي حدث؟" value={note} onChange={setNote} max={300} lines /> : null}
        <Head>صورة المكان</Head>
        <Line alone icon={photo ? { line: 'check' } : { mark: 'camera' }} title={photo ? 'الصورة جاهزة' : 'أضف صورة'} note={photo ? 'اضغط لتغيّرها' : 'تحميك عند المراجعة'} onPress={() => void shoot()} />
        <T as="small" color={ui.c.muted} style={styles.foot}>
          يقرّر المشرف ما يحدث للطلب ولأجرك. أبقِ الطلب معك حتى يردّ.
        </T>
      </FormScroll>
      <CtaDock>
        <Cta testID="man-report" label="أرسل البلاغ" onPress={send} />
      </CtaDock>
    </Screen>
  );
}

// ------------------------------------------------------------------ السجلّ

function History({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { state, open } = useMan();
  const [rows, setRows] = useState<CaptainOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setRows(await api.getPast());
      setError(null);
    } catch (caught) {
      setError(said(caught));
    }
  }, []);
  useEffect(() => void load(), [load]);
  const today = state?.today;
  return (
    <Screen testID="man-past">
      <PageHeader plain title="طلبات التوصيل" onBack={onBack} />
      {today && state ? (
        <BlackBar style={styles.bar}>
          <BarIcon icon={{ line: 'earnings' }} />
          <BarText title="صافي اليوم" note={orders(today.orders)} />
          <Cash value={today.earned} currency={state.currency} size={18} color="#FFFFFF" />
        </BlackBar>
      ) : null}
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {today && state ? (
          <Panel>
            <Line icon={{ line: 'cash' }} title="ربح اليوم نقداً معك" end={<Cash value={today.in_cash} currency={state.currency} />} />
            <Line icon={{ line: 'wallet' }} title="ربح اليوم في محفظتك" end={<Cash value={today.in_wallet} currency={state.currency} />} />
          </Panel>
        ) : null}
        <Line alone icon={{ line: 'card' }} title="مستحقات التوصيل" note="حصة TAXO من الطلبات النقدية" onPress={() => open({ name: 'debt' })} />
        {error !== null ? (
          <Notice compact mark="wifi" cut title="لم نقرأ طلباتك" body={error} action={{ label: 'أعد المحاولة', onPress: load }} />
        ) : rows === null ? (
          <Skeleton height={180} width="100%" />
        ) : rows.length === 0 ? (
          <Notice compact art="bag" title="لا طلبات بعد" body="كل طلب تسلّمه يظهر هنا مع ربحك منه." />
        ) : (
          <Panel>
            {rows.map((order) => (
              <Line
                key={order.id}
                icon={{ line: order.money.payment_method === 'cash' ? 'cash' : 'wallet' }}
                title={order.store.merchant_name}
                note={`${number(order.order_no)}${order.closed_at ? `، ${day(order.closed_at)} ${clock(order.closed_at)}` : ''}`}
                end={
                  order.status === 'delivered' ? (
                    <Cash plus value={order.money.earning} currency={order.money.currency} color={ui.c.success} />
                  ) : (
                    <T as="small" color={ui.c.muted}>
                      أُلغي
                    </T>
                  )
                }
                onPress={() => open({ name: 'old', order })}
              />
            ))}
          </Panel>
        )}
      </ScrollView>
    </Screen>
  );
}

function Old({ order, onBack }: { order: CaptainOrder; onBack: () => void }) {
  const done = order.status === 'delivered';
  return (
    <Screen testID="man-old">
      <PageHeader plain tall title={`طلب ${number(order.order_no)}`} onBack={onBack}>
        <Hero title={done ? 'سُلّم' : 'أُلغي'} chip={order.closed_at ? `${day(order.closed_at)} ${clock(order.closed_at)}` : null} store={done ? 1 : 0.4} captain={done ? 1 : 0.2} />
      </PageHeader>
      <BlackBar style={styles.bar}>
        <BarIcon icon={{ mark: 'shop' }} />
        <BarText title={order.store.merchant_name} note={`${items(order.items.reduce((sum, line) => sum + line.qty, 0))}، ${order.money.payment_method === 'cash' ? 'نقداً' : 'محفظة'}`} />
      </BlackBar>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {done ? <Sums money={order.money} /> : <Hint icon={{ mark: 'shield' }}>لم يُسلَّم هذا الطلب. إن كان لك أو عليك شيء منه فتجده في محفظتك ومستحقاتك.</Hint>}
      </ScrollView>
    </Screen>
  );
}

// ------------------------------------------------------------------ المستحقّات

/** سطرُ المستحقّ، ومعه لنقص المتجر: أيُّ طلبٍ وأيُّ متجرٍ ولماذا (`store_shortage`) */
type DebtRow = DriverDebtState['rows'][number] & { order_no?: number | null; store_name?: string | null; reason?: string | null };

function Debt({ onBack, onOther }: { onBack: () => void; onOther: () => void }) {
  const ui = useUi();
  const { say } = useFeedback();
  const { refresh } = useMan();
  const [debt, setDebt] = useState<DriverDebtState | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // **مفتاحٌ واحدٌ حتى يُجاب**: ضغطتان، أو إعادةٌ بعد انقطاع، سدادٌ واحد
  const key = useRef(freshKey());
  const load = useCallback(async () => {
    try {
      const [next, mine] = await Promise.all([getDebtState(), getDriverWallet()]);
      setDebt(next);
      setWallet(mine.balance);
      setError(null);
    } catch (caught) {
      setError(said(caught));
    }
  }, []);
  useEffect(() => void load(), [load]);
  const pay = async () => {
    try {
      const paid = await api.payFromWallet(key.current);
      key.current = freshKey();
      say(isZero(paid.left_amount) ? 'سُدّد كل ما عليك' : `سُدّد ${amount(paid.paid_amount)}، وبقي ${amount(paid.left_amount)}`);
    } catch (caught) {
      // أجاب الخادمُ بالرفض: المحاولةُ التالية جديدة. وانقطع: المفتاحُ نفسُه
      if (caught instanceof ApiError) key.current = freshKey();
      say(said(caught));
    }
    await Promise.all([load(), refresh()]);
  };
  const currency = debt?.currency ?? 'JOD';
  const none = debt !== null && isZero(debt.total);
  const rows: DebtRow[] = (debt?.rows ?? []).filter((row) => row.status === 'outstanding');
  return (
    <Screen testID="man-debt">
      <PageHeader plain tall={debt !== null && !none} title="مستحقات التوصيل" onBack={onBack}>
        {debt !== null && !none ? <Hero over="عليك" number title={amount(debt.total)} chip={sign(currency)} store={1} captain={0.4} /> : null}
      </PageHeader>
      {debt !== null && !none && wallet !== null ? (
        <BlackBar style={styles.bar}>
          <BarIcon icon={{ line: 'wallet' }} />
          <BarText title="محفظتك" note={Number(wallet) >= Number(debt.total) ? 'تكفي للسداد كله' : Number(wallet) > 0 ? 'تسدّد جزءاً منه' : 'لا رصيد فيها الآن'} />
          <Cash value={wallet} currency={currency} size={18} color="#FFFFFF" />
        </BlackBar>
      ) : null}
      {error !== null ? (
        <Middle>
          <Notice mark="wifi" cut title="لم نقرأ مستحقاتك" body={error} action={{ label: 'أعد المحاولة', onPress: load }} />
        </Middle>
      ) : debt === null ? (
        <View style={styles.body}>
          <Skeleton height={160} width="100%" />
        </View>
      ) : none ? (
        <Middle>
          <Notice art="bag" title="لا شيء عليك" body="حصة TAXO من كل طلب نقدي تظهر هنا بعد تسليمه." />
        </Middle>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <Panel>
              {rows.map((row) => (
                <View key={row.id}>
                  <Line
                    icon={row.store_name ? { mark: 'shop' } : { line: 'cash' }}
                    title={row.store_name ? `نقص للمتجر ${row.store_name}` : (SOURCES[row.source] ?? 'مستحق لـTAXO')}
                    note={row.store_name ? `طلب ${ltr(`#${row.order_no}`)}، ${day(row.created_at)}` : day(row.created_at)}
                    end={<Cash value={rest(row.amount, row.collected)} currency={currency} />}
                  />
                  {row.reason ? (
                    <T as="small" color={ui.c.muted} style={styles.why}>
                      {`كتب المشرف: ${row.reason}`}
                    </T>
                  ) : null}
                </View>
              ))}
            </Panel>
            <Line alone icon={{ line: 'share' }} title="سدّد بطريقة أخرى" note="من صفحة المستحقات" onPress={onOther} />
          </ScrollView>
          {wallet !== null && Number(wallet) > 0 ? (
            <CtaDock>
              <Cta testID="man-pay" label="سدّد من محفظتي" value={Number(wallet) >= Number(debt.total) ? { money: debt.total, currency } : null} onPress={pay} />
            </CtaDock>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, zIndex: 40, elevation: 40 },
  root: { flex: 1 },
  bar: { paddingHorizontal: 7, paddingEnd: 20 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 16, paddingBottom: DOCK, gap: 10 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  /** اثنان في السطر، متساويان */
  reason: { width: '48.7%' },
  foot: { marginHorizontal: 6 },
  why: { marginStart: 58, paddingBottom: 10 },
});
