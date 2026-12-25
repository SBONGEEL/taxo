// **طلباتي** — الجاري في بطاقةٍ كبيرة، والسابقُ قائمةٌ تكبر مع التمرير.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Press, Skeleton, useBarClearance, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { orders as fetchOrders } from '../api/endpoints';
import type { Order } from '../api/types';
import { clocks, day } from '@taxo/delivery/kit/format';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Go, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { Head, Line } from '@taxo/delivery/kit/rows';
import { Cash, T } from '@taxo/delivery/kit/text';
import { Plate } from '@taxo/delivery/kit/X';
import { useNav } from '../nav';
import { useOrders } from '../state/orders';

const PAGE = 20;
const KINDS = ['الكل', 'الجارية', 'السابقة'] as const;

export const STATUS: Record<Order['status'], string> = {
  placed: 'المتجر يراجعه',
  accepted: 'يُجهَّز الآن',
  preparing: 'يُجهَّز الآن',
  ready: 'جاهز، ينتظر الكابتن',
  picked_up: 'في الطريق إليك',
  pending_review: 'يراجعه المشرف',
  delivered: 'وصل',
  cancelled: 'أُلغي',
  rejected: 'اعتذر المتجر',
  expired: 'لم يردّ المتجر',
};

export function Orders({ active: shown }: { active: boolean }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const clearance = useBarClearance();
  const live = useOrders();
  const [kind, setKind] = useState(0);
  const [past, setPast] = useState<Order[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(true);
  const [pulling, setPulling] = useState(false);
  const paging = useRef(false);
  const load = useCallback(async () => {
    try {
      const rows = await fetchOrders('past');
      setPast(rows);
      setMore(rows.length === PAGE);
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, []);
  // تُقرأ حين يعود إليها — طلبٌ انتهى صار من السابقة
  const front = shown && nav.top === null;
  const running = live.active?.length ?? 0;
  useEffect(() => {
    if (front) void load();
  }, [front, load, running]);
  const next = async () => {
    if (!more || paging.current || past === null || kind === 1) return;
    paging.current = true;
    try {
      const rows = await fetchOrders('past', past.length);
      setPast([...past, ...rows.filter((row) => !past.some((held) => held.id === row.id))]);
      setMore(rows.length === PAGE);
    } catch {
      // التمريرُ ثانيةً يعيد المحاولة
    } finally {
      paging.current = false;
    }
  };
  const refresh = async () => {
    setPulling(true);
    await Promise.all([live.refresh(), load()]);
    setPulling(false);
  };
  const open = (order: Order) => nav.open({ name: 'order', id: order.id });
  const now = kind === 2 ? [] : (live.active ?? []);
  const before = kind === 1 ? [] : (past ?? []);
  const known = live.active !== null && (past !== null || kind === 1);
  const failed = !known && (error ?? live.error);
  return (
    <View style={styles.grow}>
      <PageHeader title="طلباتي" />
      <BlackBar style={styles.tabs}>
        {KINDS.map((name, i) => (
          <Press key={name} role="tab" selected={i === kind} label={name} onPress={() => setKind(i)} outerStyle={styles.grow} style={[styles.tab, i === kind ? styles.on : null]}>
            <T as={i === kind ? 'tabOn' : 'tab'} color={i === kind ? ui.c.onAccent : look.onBarSoft}>
              {name}
            </T>
          </Press>
        ))}
      </BlackBar>
      {failed ? (
        <Middle bottom={clearance + 20}>
          <Notice mark="wifi" cut title="تعذّر فتح طلباتك" body={sayError(failed)} action={{ label: 'أعد المحاولة', onPress: refresh }} />
        </Middle>
      ) : known && now.length + before.length === 0 ? (
        <Middle bottom={clearance + 20}>
          <Notice
            art="bag"
            title={kind === 1 ? 'لا طلب جارياً الآن' : 'لا طلبات بعد'}
            body={kind === 1 ? 'حين ترسل طلباً تتابعه من هنا.' : 'أول طلب لك يظهر هنا، وتعيده بضغطة.'}
            action={{ label: 'اطلب الآن', onPress: () => nav.reset('home') }}
          />
        </Middle>
      ) : (
        <FlatList
          data={before}
          keyExtractor={(row) => row.id}
          onEndReached={next}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} colors={[ui.c.accent]} tintColor={ui.c.accent} />}
          contentContainerStyle={[styles.list, { paddingBottom: clearance + 16 }]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.now}>
              {known ? null : [0, 1, 2].map((n) => <Skeleton key={n} height={86} round={28} />)}
              {now.map((order) => (
                <Press key={order.id} label={`${order.merchant_name}، ${STATUS[order.status]}`} onPress={() => open(order)} style={[styles.live, { backgroundColor: ui.c.surface, boxShadow: look.cardShadow }]}>
                  <Plate uri={null} art="bag" size={72} line={ui.c.line} />
                  <View style={styles.text}>
                    <T as="sub" numberOfLines={1}>
                      {order.merchant_name}
                    </T>
                    <T as="chip" color={ui.c.accentText}>
                      {STATUS[order.status]}
                    </T>
                    {order.eta_from && order.eta_to ? (
                      <T as="small" color={ui.c.muted}>
                        {order.is_late ? 'تأخّر قليلاً' : `يصلك ${clocks(order.eta_from, order.eta_to)}`}
                      </T>
                    ) : null}
                  </View>
                  <Go size={44} />
                </Press>
              ))}
              {before.length > 0 ? <Head>السابقة</Head> : null}
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.row, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
              <Line
                picture={{ uri: null, art: 'shop' }}
                title={item.merchant_name}
                note={`${STATUS[item.status]}، ${day(item.closed_at ?? item.placed_at)}`}
                bad={item.status !== 'delivered'}
                end={<Cash value={item.total} currency={item.currency} size={14} />}
                onPress={() => open(item)}
              />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  tabs: { paddingHorizontal: 6, gap: 2 },
  tab: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: '#F05A28' },
  list: { paddingHorizontal: SIZE.page, paddingTop: 14, gap: 10 },
  now: { gap: 12 },
  live: { minHeight: 104, borderRadius: 30, flexDirection: 'row', alignItems: 'center', gap: 13, paddingStart: 14, paddingEnd: 12, paddingVertical: 12 },
  text: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 1 },
  row: { borderRadius: 26, paddingHorizontal: 14 },
});
