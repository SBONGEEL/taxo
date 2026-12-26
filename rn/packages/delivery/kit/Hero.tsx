// رأسُ الصفحة بقصّته: عنوانٌ كبيرٌ وشارتُه، وعلامةُ X في طرفه.
import { StyleSheet, View } from 'react-native';
import { useUi } from '@taxo/ui';

import type { ArtName } from './icons';
import { N, T } from './text';
import { BigX } from './X';

interface Props {
  /** سطرٌ فوق العنوان */
  over?: string;
  title: string;
  /** العنوانُ رقمُ طلب */
  number?: boolean;
  chip?: string | null;
  sub?: string;
  store: number;
  captain: number;
  uri?: string | null;
  art?: ArtName;
  waiting?: 'store' | 'captain' | null;
}

export function Hero({ over, title, number, chip, sub, store, captain, uri = null, art = 'bag', waiting = null }: Props) {
  const ui = useUi();
  return (
    <View style={styles.hero}>
      <View style={styles.text}>
        {over ? (
          <T as="sub" color={ui.c.onHeader}>
            {over}
          </T>
        ) : null}
        {number ? (
          <N size={34} color={ui.c.onHeader} accessibilityRole="header">
            {title}
          </N>
        ) : (
          <T as={title.length > 24 ? 'heroLong' : 'hero'} color={ui.c.onHeader} accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={3}>
            {title}
          </T>
        )}
        {chip ? <HeroChip>{chip}</HeroChip> : null}
        {sub ? (
          <T as="chip" color={ui.c.onHeader}>
            {sub}
          </T>
        ) : null}
      </View>
      <BigX store={store} captain={captain} uri={uri} art={art} waiting={waiting} />
    </View>
  );
}

/** «يُلغى بعد 1:18» — شارةٌ داكنةٌ بنقطتها على الرأس */
export function HeroChip({ children, big }: { children: string; big?: boolean }) {
  const ui = useUi();
  return (
    <View style={[styles.chip, big ? styles.big : null, { backgroundColor: ui.c.headerInk }]}>
      <View style={styles.spot} />
      <T as={big ? 'store' : 'time'} color="#FFFFFF" numberOfLines={1}>
        {children}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 168, marginHorizontal: 16 },
  text: { position: 'absolute', start: 0, top: 6, width: '56%', alignItems: 'flex-start', gap: 7, zIndex: 3 },
  chip: { minHeight: 27, borderRadius: 14, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  big: { minHeight: 36, borderRadius: 18, paddingHorizontal: 15 },
  spot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#FF7A45' },
});
