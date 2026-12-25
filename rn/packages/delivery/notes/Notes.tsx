// **الإشعارات** — ما وصله بترتيبه، وكلٌّ يفتح طلبَه أو متجرَه. فتحُ الصفحة يعلّمها مقروءة.
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { LineIcon, Press, Skeleton, useUi } from '@taxo/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { notices as fetchNotices, readNotices } from '../api/account';
import { sayError } from '../api/client';
import type { UserNotice } from '../api/types';
import { clock, day, ltr } from '../kit/format';
import { SIZE, useLook } from '../kit/look';
import { Notice } from '../kit/Notice';
import { Middle, PageHeader } from '../kit/parts';
import { Icon, type IconName } from '../kit/rows';
import { T } from '../kit/text';
import { AskPush } from '../push/AskPush';
import { useLive } from '../state/live';

const PAGE = 30;
const iconOf = (data: UserNotice['data']): IconName => (typeof data?.order_id === 'string' ? { mark: 'bag' } : data?.type === 'delivery_store_open' ? { mark: 'shop' } : { line: 'bell' });

interface Props {
  onBack: () => void;
  onOpen: (data: UserNotice['data']) => void;
  /** ألهذا الإشعار صفحةٌ يفتحها؟ */
  opens: (data: UserNotice['data']) => boolean;
  empty: string;
  /** بطاقةُ الإذن بكلام التطبيق */
  ask?: ReactNode;
}

export function Notes({ onBack, onOpen, opens: opensTo, empty, ask = <AskPush /> }: Props) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { setUnread } = useLive();
  const [rows, setRows] = useState<UserNotice[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(true);
  const [pulling, setPulling] = useState(false);
  const paging = useRef(false);
  const load = useCallback(async () => {
    try {
      const fresh = await fetchNotices(0);
      setRows(fresh);
      setMore(fresh.length === PAGE);
      setError(null);
      const waiting = fresh.filter((row) => row.read_at === null).map((row) => row.id);
      // ما عُرض وحدَه — وما وصل في اللحظة نفسها يبقى جديداً
      if (waiting.length > 0) setUnread((await readNotices(waiting)).unread);
    } catch (failed) {
      setError(failed);
    }
  }, [setUnread]);
  useEffect(() => void load(), [load]);
  const next = async () => {
    if (!more || paging.current || rows === null) return;
    paging.current = true;
    try {
      const fresh = await fetchNotices(rows.length);
      setRows([...rows, ...fresh.filter((row) => !rows.some((held) => held.id === row.id))]);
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
      <PageHeader title="الإشعارات" onBack={onBack} />
      {rows === null && error !== null ? (
        <Middle>
          <Notice mark="wifi" cut title="تعذّر فتح الإشعارات" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
        </Middle>
      ) : (
        <FlatList
          data={rows ?? []}
          keyExtractor={(row) => row.id}
          onEndReached={next}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} colors={[ui.c.accent]} tintColor={ui.c.accent} />}
          contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom, 12) + 16 }]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={<>{ask}</>}
          ListEmptyComponent={
            rows === null ? (
              <View style={styles.bones}>
                {[0, 1, 2].map((n) => (
                  <Skeleton key={n} height={74} round={26} />
                ))}
              </View>
            ) : (
              <Notice art="bag" title="لا إشعارات بعد" body={empty} />
            )
          }
          renderItem={({ item }) => {
            const fresh = item.read_at === null;
            const opens = opensTo(item.data);
            return (
              <Press disabled={!opens} label={`${fresh ? 'جديد، ' : ''}${item.title}، ${item.body}`} onPress={() => onOpen(item.data)} style={[styles.row, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
                <View style={[styles.disc, { backgroundColor: fresh ? ui.c.accent : ui.c.sunken }]}>
                  <Icon of={iconOf(item.data)} color={fresh ? ui.c.onAccent : ui.c.text} />
                </View>
                <View style={styles.text}>
                  <T as="row">{item.title}</T>
                  <T as="small" color={ui.c.muted}>
                    {item.body}
                  </T>
                  <T as="small" color={ui.c.muted}>{`${day(item.created_at)} ${ltr(clock(item.created_at))}`}</T>
                </View>
                {opens ? <LineIcon name="forward" size={18} color={ui.c.muted} /> : null}
              </Press>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  list: { paddingHorizontal: SIZE.page, paddingTop: 16, gap: 10, flexGrow: 1 },
  bones: { gap: 10 },
  row: { minHeight: 74, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
});
