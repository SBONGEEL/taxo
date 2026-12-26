// **المال** — ما للمتجر عند TAXO، وما بيع اليوم، وما صُرف له. **كلُّ رقمٍ من الخادم**: لا جمعَ ولا طرحَ هنا.
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LineIcon, Press, Skeleton, useBarClearance, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { amount, isZero, ltr, sign } from '@taxo/delivery/kit/format';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, PageHeader } from '@taxo/delivery/kit/parts';
import { Head, Line, Panel } from '@taxo/delivery/kit/rows';
import { Cash, N, T } from '@taxo/delivery/kit/text';

import { dues as fetchDues, report as fetchReport } from '../api/endpoints';
import type { Currency, Cycle, Dues, SalesReport, Settlement } from '../api/types';
import { useNav } from '../nav';
import { useStore } from '../state/store';
import { dayKey, lastDay, named, short } from './dates';
import { Three, orderWord } from './Sums';

const CYCLE: Record<Cycle, string> = { daily: 'يُصرف لك كل يوم', weekly: 'يُصرف لك كل أسبوع', biweekly: 'يُصرف لك كل أسبوعين', monthly: 'يُصرف لك كل شهر' };

/** رقمٌ كبيرٌ في الرأس */
export function Balance({ title, value, currency }: { title: string; value: string | null; currency: Currency }) {
  const ui = useUi();
  return (
    <View style={styles.balance} accessible accessibilityLabel={value === null ? title : `${title}، ${amount(value)} ${sign(currency)}`}>
      <T as="chip" color={ui.c.onHeader}>
        {title}
      </T>
      <View style={styles.big}>
        <N size={38} color={ui.c.onHeader}>
          {value === null ? '…' : amount(value)}
        </N>
        <T as="sub" color={ui.c.onHeader}>
          {sign(currency)}
        </T>
      </View>
    </View>
  );
}

export const SETTLED: Record<Settlement['status'], string> = { pending: 'بانتظار الصرف', paid: 'صُرف، أكّد وصوله', settled: 'وصلك', disputed: 'يراجعه مشرف TAXO' };

export function Money({ active }: { active: boolean }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const clearance = useBarClearance();
  const { store } = useStore();
  const [dues, setDues] = useState<Dues | null>(null);
  const [today, setToday] = useState<SalesReport | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    try {
      const day = dayKey(0);
      const [mine, sold] = await Promise.all([fetchDues(store.id), fetchReport(store.id, day, day)]);
      setDues(mine);
      setToday(sold);
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, [store.id]);
  // تُقرأ كلَّ مرّةٍ يُفتح فيها التبويب، وبعد إغلاق كشفٍ أُكّد
  const shown = active && nav.top === null;
  useEffect(() => {
    if (shown) void load();
  }, [load, shown]);
  const currency = dues?.currency ?? 'JOD';
  return (
    <View style={styles.grow}>
      <PageHeader title="المال">
        <Balance title="لك عند TAXO" value={dues?.balance ?? null} currency={currency} />
      </PageHeader>
      <BlackBar style={styles.bar}>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {dues?.settlement_cycle ? CYCLE[dues.settlement_cycle] : 'موعد الصرف يحدده فريق TAXO'}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {dues && !isZero(dues.issued_amount) ? `منها ${ltr(amount(dues.issued_amount))} ${sign(currency)} بانتظار الصرف` : 'من طلبات المحفظة، بعد التسليم'}
          </T>
        </View>
      </BlackBar>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: clearance + 16 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} colors={[ui.c.accent]} progressBackgroundColor={ui.c.surface} />}
      >
        {dues === null || today === null ? (
          error !== null ? (
            <Notice mark="wifi" cut title="تعذّر فتح المال" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
          ) : (
            <>
              <Skeleton height={150} round={28} />
              <Skeleton height={180} round={28} />
            </>
          )
        ) : (
          <>
            <Head>اليوم</Head>
            <Card>
              <Row name="نقداً من الكباتن" value={today.totals.received_cash} currency={currency} />
              <Row name="طلبات المحفظة" value={today.totals.to_settlements} currency={currency} />
              {isZero(today.totals.commission_amount) ? null : <Row name="عمولة TAXO" value={today.totals.commission_amount} currency={currency} />}
              <Row name="مبيعات اليوم" value={today.totals.subtotal} currency={currency} all />
              {isZero(today.totals.refunds_charged) ? null : <Row name="أُعيد لزبون من رصيدك" value={`-${today.totals.refunds_charged}`} currency={currency} />}
            </Card>
            {isZero(dues.captains_owe_amount) ? null : (
              <Line
                alone
                icon={{ line: 'cash' }}
                title="ينتظر سداد الكباتن"
                note="نقص قرّره المشرف، يصلك حين يسدّدونه"
                end={<Cash value={dues.captains_owe_amount} currency={currency} size={15} />}
              />
            )}
            <Line alone icon={{ mark: 'paper' }} title="تقرير اليوم" note={`${today.totals.orders} ${orderWord(today.totals.orders)}، و${today.not_delivered} لم يكتمل`} onPress={() => nav.open({ name: 'report' })} />
            <Head>كشوف التسوية</Head>
            {dues.settlements.length === 0 ? (
              <T color={ui.c.muted} style={styles.none}>
                أول كشف يظهر هنا في موعد الصرف.
              </T>
            ) : (
              <Panel>
                {dues.settlements.map((row) => (
                  <Line
                    key={row.id}
                    icon={{ line: row.status === 'settled' ? 'check' : row.status === 'disputed' ? 'help' : 'wallet' }}
                    title={SETTLED[row.status]}
                    note={row.paid_at ? named(row.paid_at) : `حتى ${short(lastDay(row.period_to))}`}
                    bad={row.status === 'disputed'}
                    end={<Cash value={row.amount} currency={row.currency} size={15} />}
                    onPress={() => nav.open({ name: 'statement', id: row.id })}
                  />
                ))}
              </Panel>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const ui = useUi();
  const look = useLook();
  return <View style={[styles.card, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>{children}</View>;
}

export function Row({ name, value, currency, all }: { name: string; value: string; currency: Currency; all?: boolean }) {
  const ui = useUi();
  return (
    <View style={[styles.row, all ? [styles.all, { borderTopColor: ui.c.line }] : null]}>
      <T as={all ? 'sub' : 'chip'} color={all ? ui.c.text : ui.c.muted}>
        {name}
      </T>
      <Cash value={value} currency={currency} size={all ? 19 : 14} />
    </View>
  );
}

/** مبيعاتُ اليوم وأكثرُ ما طُلب */
export function DayReport() {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const { store } = useStore();
  const [ago, setAgo] = useState(0);
  const [held, setHeld] = useState<SalesReport | null>(null);
  const [error, setError] = useState<unknown>(null);
  const key = dayKey(ago);
  const load = useCallback(async () => {
    try {
      setHeld(await fetchReport(store.id, key, key));
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, [key, store.id]);
  useEffect(() => void load(), [load]);
  const report = held?.first_day === key ? held : null;
  const top = report?.top_items ?? [];
  const most = top[0]?.qty ?? 1;
  return (
    <View style={styles.grow}>
      <PageHeader title={ago === 0 ? 'تقرير اليوم' : `تقرير ${named(key)}`} onBack={nav.back}>
        <Balance title="المبيعات" value={report?.totals.subtotal ?? null} currency={report?.currency ?? 'JOD'} />
      </PageHeader>
      <BlackBar style={styles.three}>
        <Three value={report ? String(report.totals.orders) : '…'} word={orderWord(report?.totals.orders ?? 0)} color={look.onBar} soft={look.onBarSoft} size={17} />
        <Three value={report ? (report.average_order === null ? '—' : amount(report.average_order)) : '…'} word="متوسط الطلب" color={look.onBar} soft={look.onBarSoft} size={17} />
        <Three value={report ? String(report.not_delivered) : '…'} word="لم يكتمل" color={look.onBar} soft={look.onBarSoft} size={17} />
      </BlackBar>
      <ScrollView contentContainerStyle={[styles.body, styles.free]} showsVerticalScrollIndicator={false}>
        <View style={styles.days}>
          <Day label="اليوم السابق" onPress={() => setAgo(ago + 1)} back />
          <T as="chipOn">{named(key)}</T>
          <Day label="اليوم التالي" onPress={() => setAgo(ago - 1)} disabled={ago === 0} />
        </View>
        {error !== null && report === null ? (
          <Notice compact mark="wifi" cut title="تعذّر فتح التقرير" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
        ) : report === null ? (
          <Skeleton height={220} round={28} />
        ) : top.length === 0 ? (
          <Notice compact art="bag" title="لا مبيعات في هذا اليوم" />
        ) : (
          <>
            <Head>الأكثر طلباً</Head>
            <Card>
              {top.map((row) => (
                <View key={row.name} style={styles.item} accessible accessibilityLabel={`${row.name}، ${row.qty}`}>
                  <View style={styles.name}>
                    <T as="item" numberOfLines={1} style={styles.grow}>
                      {row.name}
                    </T>
                    <N size={15}>{row.qty}</N>
                  </View>
                  <View style={[styles.track, { backgroundColor: ui.c.sunken }]}>
                    <View style={[styles.fill, { width: `${Math.max(6, (row.qty / most) * 100)}%` }]} />
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Day({ label, onPress, disabled, back }: { label: string; onPress: () => void; disabled?: boolean; back?: boolean }) {
  const ui = useUi();
  const look = useLook();
  return (
    <Press label={label} disabled={disabled} onPress={onPress} style={[styles.day, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <LineIcon name={back ? 'back' : 'forward'} size={20} />
    </Press>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  balance: { alignItems: 'center', paddingTop: 4, paddingBottom: 8 },
  big: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  bar: { paddingHorizontal: 24 },
  three: { paddingHorizontal: 8 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 8, gap: 10 },
  free: { paddingTop: 14, paddingBottom: 40 },
  card: { borderRadius: 28, paddingHorizontal: 18, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 },
  all: { borderTopWidth: 1, marginTop: 7, paddingTop: 10 },
  none: { paddingHorizontal: 6 },
  days: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  day: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  item: { paddingVertical: 7, gap: 7 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: '#F05A28' },
});
