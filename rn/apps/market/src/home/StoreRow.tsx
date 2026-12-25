import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Press, Skeleton, useUi } from '@taxo/ui';

import type { Currency, StoreCard } from '../api/types';
import { artOf } from '@taxo/delivery/kit/icons';
import { useLook } from '@taxo/delivery/kit/look';
import { Eta, Fee } from '@taxo/delivery/kit/parts';
import { N, T } from '@taxo/delivery/kit/text';
import { CardX } from '@taxo/delivery/kit/X';

/** ارتفاعُ الصفّ ثابت — فتُحسب القائمةُ بلا قياسٍ ولو كانت مئةَ متجر */
export const ROW = 138;

export const StoreRow = memo(function StoreRow({ store, currency, onOpen }: { store: StoreCard; currency: Currency; onOpen: (store: StoreCard) => void }) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={styles.row}>
      <Press
        onPress={() => onOpen(store)}
        label={store.is_open_now ? store.name : `${store.name}، مغلق الآن`}
        style={[styles.card, { backgroundColor: ui.c.surface, boxShadow: look.cardShadow }]}
      >
        <View style={styles.text}>
          <T as="store" numberOfLines={2}>
            {store.name}
          </T>
          <View style={styles.meta}>
            <Eta store={store} />
            <View style={styles.far}>
              <N size={11.5} color={ui.c.muted}>
                {Number(store.distance_km).toFixed(1)}
              </N>
              <T as="small" color={ui.c.muted}>
                كم
              </T>
            </View>
          </View>
          <Fee value={store.delivery_fee} currency={currency} />
        </View>
        <CardX uri={store.cover_url ?? store.logo_url} art={artOf(store.category)} dim={!store.is_open_now} />
      </Press>
    </View>
  );
});

export function StoreRowSkeleton() {
  const ui = useUi();
  return (
    <View style={styles.row}>
      <View style={[styles.card, { backgroundColor: ui.c.surface }]}>
        <View style={[styles.text, styles.bones]}>
          <Skeleton height={13} width="72%" round={7} />
          <Skeleton height={13} width="42%" round={7} />
        </View>
        <Skeleton height={96} width={96} round={48} style={styles.bone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: ROW, paddingTop: 16, paddingHorizontal: 14 },
  card: { height: 116, borderRadius: 30, flexDirection: 'row', alignItems: 'center', paddingStart: 18 },
  text: { flex: 1, minWidth: 0, gap: 3, paddingEnd: 140, alignItems: 'flex-start' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  far: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bones: { gap: 11 },
  bone: { position: 'absolute', end: 20 },
});
