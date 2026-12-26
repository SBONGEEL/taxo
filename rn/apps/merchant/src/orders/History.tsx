// **السجل** — اليومُ وأمس والأسبوع: كم طلباً وكم مالاً (من تقرير الخادم لا من جمعٍ هنا)، ثمّ الطلباتُ واحداً واحداً.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Skeleton, useBarClearance, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { TabBar } from '@taxo/delivery/kit/fields';
import { clock, day, ltr } from '@taxo/delivery/kit/format';
import { artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { PageHeader } from '@taxo/delivery/kit/parts';
import { Line } from '@taxo/delivery/kit/rows';
import { Cash, T } from '@taxo/delivery/kit/text';

import { report as fetchReport, orders as fetchOrders } from '../api/endpoints';
import type { SalesReport, StoreOrder } from '../api/types';
import { Sums } from '../money/Sums';
import { dayKey } from '../money/dates';
import { useNav } from '../nav';
import { useOrders } from '../state/orders';
import { useMenu, useStore } from '../state/store';
import { ended, inStore, isOver, name, number, pays } from './stage';

const SPANS = [
  { title: 'اليوم', from: 0, to: 0 },
  { title: 'أمس', from: 1, to: 1 },
  { title: 'الأسبوع', from: 6, to: 0 },
];
const PAGE = 50;

export function History({ active }: { active: boolean }) {
  const ui = useUi();
  const nav = useNav();
  const clearance = useBarClearance();
  const { store } = useStore();
  const { live } = useOrders();
  const { pictureOf } = useMenu();
  const [at, setAt] = useState(0);
  const [rows, setRows] = useState<StoreOrder[] | null>(null);
  const [more, setMore] = useState(true);
  const [sums, setSums] = useState<SalesReport | null>(null);
  const [error, setError] = useState<unknown>(null);
  const paging = useRef(false);
  const span = SPANS[at] ?? { title: '', from: 0, to: 0 };
  const first = dayKey(span.from);
  const last = dayKey(span.to);
  const load = useCallback(async () => {
    try {
      const [past, told] = await Promise.all([fetchOrders(store.id, 'past', 0, PAGE), fetchReport(store.id, first, last)]);
      setRows(past);
      setMore(past.length === PAGE);
      setSums(told);
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, [first, last, store.id]);
  useEffect(() => {
    if (active) void load();
  }, [active, load]);
  // **بيوم انتهائه كما في التقرير فوقه**: طلبٌ قبل منتصف الليل سُلّم بعده من مبيعات اليوم الجديد، في العدد وفي القائمة
  const inSpan = (order: StoreOrder) => {
    const key = dayKey(0, new Date(order.closed_at ?? order.placed_at));
    return key >= first && key <= last;
  };
  const oldest = rows?.at(-1);
  // يُجلب ما بعد المقروء ما دام اليومُ المطلوبُ لم يُستوفَ — والقائمةُ بوقت الطلب، فيُقرأ يومٌ قبله لما طُلب فيه وانتهى بعده
  const needs = more && oldest !== undefined && dayKey(0, new Date(oldest.placed_at)) >= dayKey(span.from + 1);
  const next = async () => {
    if (!needs || paging.current || rows === null) return;
    paging.current = true;
    try {
      const page = await fetchOrders(store.id, 'past', rows.length, PAGE);
      setRows((was) => [...(was ?? []), ...page.filter((row) => !was?.some((held) => held.id === row.id))]);
      setMore(page.length === PAGE);
    } catch {
      // يُعاد حين يُمرَّر ثانيةً
    }
    paging.current = false;
  };
  // ما خرج مع الكابتن ولم يصل بعد — يُقرأ هنا لا في «الطلبات»
  const out = (live ?? []).filter((order) => !inStore(order) && inSpan(order)).reverse();
  const shown = rows === null ? null : [...out, ...rows.filter(inSpan)];
  return (
    <View style={styles.grow}>
      <PageHeader title="السجل" />
      <TabBar names={SPANS.map((row) => row.title)} at={at} onPick={setAt} />
      <FlatList
        data={shown ?? []}
        keyExtractor={(order) => order.id}
        contentContainerStyle={[styles.body, { paddingBottom: clearance + 16 }]}
        showsVerticalScrollIndicator={false}
        onEndReached={() => void next()}
        onEndReachedThreshold={0.6}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} colors={[ui.c.accent]} progressBackgroundColor={ui.c.surface} />}
        ListHeaderComponent={
          sums && sums.first_day === first && sums.last_day === last ? (
            <Sums report={sums} />
          ) : error === null ? (
            <Skeleton height={86} round={28} />
          ) : undefined
        }
        ListEmptyComponent={
          error !== null ? (
            <Notice mark="wifi" cut title="تعذّر فتح السجل" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
          ) : shown === null ? (
            <Skeleton height={220} round={28} />
          ) : (
            <Notice compact art="bag" title="لا طلبات" body="ما تسلّمه أو تعتذر عنه يظهر هنا." />
          )
        }
        renderItem={({ item }) => <Row order={item} uri={pictureOf(item)} art={artOf(store.category)} week={at === 2} onPress={() => nav.open({ name: 'order', id: item.id })} />}
      />
    </View>
  );
}

function Row({ order, uri, art, week, onPress }: { order: StoreOrder; uri: string | null; art: ReturnType<typeof artOf>; week: boolean; onPress: () => void }) {
  const ui = useUi();
  const look = useLook();
  const sold = order.status === 'delivered';
  const gone = !isOver(order);
  const time = `${week ? `${day(order.placed_at)} ` : ''}${ltr(clock(order.closed_at ?? order.placed_at))}`;
  return (
    <View style={[styles.row, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <Line
        picture={{ uri, art }}
        title={number(order)}
        note={sold ? `${pays(order)}، ${time}` : gone ? (order.status === 'pending_review' ? 'يراجعه مشرف TAXO' : `مع ${name(order)}`) : `${ended(order)}، ${time}`}
        bad={!sold && !gone}
        end={sold || gone ? <Cash value={order.subtotal} currency={order.currency} size={15} /> : <T as="small" color={ui.c.muted}>—</T>}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, gap: 10 },
  row: { borderRadius: 28, paddingHorizontal: 12 },
});
