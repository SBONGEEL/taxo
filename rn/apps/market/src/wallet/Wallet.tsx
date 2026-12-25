// **المحفظة** — الرصيدُ وحركاتُه من الدفتر. **وزرُّ «اشحن» لا يظهر إلا والشحنُ يعمل** — يقوله الخادم (المالك ٢٥/١٢).
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { type LineName, LineIcon, Press, Skeleton, useBarClearance, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { topupWays, walletEntries, wallet as fetchWallet } from '../api/endpoints';
import type { Wallet as Balance, WalletEntry } from '../api/types';
import { amount, clock, day, ltr, sign } from '@taxo/delivery/kit/format';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, PageHeader } from '@taxo/delivery/kit/parts';
import { Head } from '@taxo/delivery/kit/rows';
import { N, T } from '@taxo/delivery/kit/text';
import { useNav } from '../nav';

const PAGE = 30;
const KIND: Record<string, { name: string; icon: LineName }> = {
  delivery_order_payment: { name: 'طلب من متجر', icon: 'cash' },
  refund: { name: 'عاد مبلغ طلبك', icon: 'swap' },
  delivery_compensation: { name: 'تعويض من TAXO', icon: 'heart' },
  topup: { name: 'شحن', icon: 'plus' },
  adjustment: { name: 'تصحيح من الإدارة', icon: 'edit' },
};

export function Wallet({ active }: { active: boolean }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const clearance = useBarClearance();
  const [held, setHeld] = useState<Balance | null>(null);
  const [rows, setRows] = useState<WalletEntry[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [topup, setTopup] = useState(false);
  const paging = useRef(false);
  const load = useCallback(async () => {
    try {
      // معاً: رصيدٌ وحركاتٌ من لحظةٍ واحدة
      const [balance, entries] = await Promise.all([fetchWallet(), walletEntries()]);
      setHeld(balance);
      setRows(entries);
      setMore(entries.length === PAGE);
      setError(null);
    } catch (failed) {
      setError(failed);
    }
    // الزرُّ وحدَه ينتظره — والرصيدُ لا
    await topupWays().then(
      (ways) => setTopup(ways.cliq_alias !== null),
      () => undefined,
    );
  }, []);
  const front = active && nav.top === null;
  useEffect(() => {
    if (front) void load();
  }, [front, load]);
  const next = async () => {
    if (!more || paging.current || rows === null) return;
    paging.current = true;
    try {
      const fresh = await walletEntries(rows.length);
      setRows([...rows, ...fresh.filter((row) => !rows.some((known) => known.id === row.id))]);
      setMore(fresh.length === PAGE);
    } catch {
      // التمريرُ ثانيةً يعيد المحاولة
    } finally {
      paging.current = false;
    }
  };
  const refresh = async () => {
    setPulling(true);
    await load();
    setPulling(false);
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="المحفظة">
        <View style={styles.balance}>
          <T as="chip" color={ui.c.onHeader}>
            رصيدك
          </T>
          <View style={styles.money} accessible accessibilityLabel={held ? `${amount(held.balance)} ${sign(held.currency)}` : 'لحظة'}>
            <N size={44} color={ui.c.onHeader}>
              {held ? amount(held.balance) : '—'}
            </N>
            {held ? (
              <T as="bar" color={ui.c.onHeader}>
                {sign(held.currency)}
              </T>
            ) : null}
          </View>
        </View>
      </PageHeader>
      <BlackBar style={styles.bar}>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {held?.frozen ? 'محفظتك موقوفة مؤقتاً' : 'للدفع داخل TAXO Market'}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {held?.frozen ? 'رصيدك محفوظ، ولا يُدفع منه الآن' : 'وإليها يعود ما يُسترد لك'}
          </T>
        </View>
        {topup ? (
          <Press label="اشحن محفظتك" onPress={() => nav.open({ name: 'topup' })} style={[styles.topup, { backgroundColor: ui.c.accent }]}>
            <LineIcon name="plus" size={18} color={ui.c.onAccent} />
            <T as="chipOn" color={ui.c.onAccent}>
              اشحن
            </T>
          </Press>
        ) : null}
      </BlackBar>
      <FlatList
        data={rows ?? []}
        keyExtractor={(row) => row.id}
        onEndReached={next}
        onEndReachedThreshold={0.6}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} colors={[ui.c.accent]} tintColor={ui.c.accent} />}
        contentContainerStyle={[styles.list, { paddingBottom: clearance + 16 }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={rows !== null && rows.length > 0 ? <Head>آخر الحركات</Head> : undefined}
        ListEmptyComponent={
          rows !== null ? (
            <Notice art="bag" title="لا حركات بعد" body="كل مبلغ يدخل أو يخرج يظهر هنا." />
          ) : error !== null ? (
            <Notice mark="wifi" cut title="تعذّر فتح محفظتك" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
          ) : (
            <View style={styles.bones}>
              {[0, 1, 2].map((n) => (
                <Skeleton key={n} height={66} round={26} />
              ))}
            </View>
          )
        }
        renderItem={({ item }) => {
          const kind = KIND[item.type] ?? { name: 'حركة', icon: 'swap' as const };
          const into = !item.amount.startsWith('-');
          return (
            <View style={[styles.row, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
              <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
                <LineIcon name={kind.icon} size={20} color={into ? look.onLine : ui.c.text} />
              </View>
              <View style={styles.grow}>
                <T as="row" numberOfLines={1}>
                  {kind.name}
                </T>
                <T as="small" color={ui.c.muted}>
                  {`${day(item.created_at)} ${ltr(clock(item.created_at))}`}
                </T>
              </View>
              <N size={15} color={into ? look.onLine : ui.c.text}>
                {ltr(`${into ? '+' : '−'}${amount(item.amount.replace('-', ''))}`)}
              </N>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  balance: { paddingHorizontal: 24, paddingTop: 4, paddingBottom: 6, alignItems: 'flex-start' },
  money: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  bar: { paddingStart: 24, paddingEnd: 7 },
  topup: { height: 46, borderRadius: 23, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 7 },
  list: { paddingHorizontal: SIZE.page, paddingTop: 10, gap: 10, flexGrow: 1 },
  bones: { gap: 10, paddingTop: 10 },
  row: { minHeight: 66, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 9 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
