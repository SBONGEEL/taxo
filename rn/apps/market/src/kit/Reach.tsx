// **شريطُ الانقطاع** — يُرى حين لا يصل نداءٌ وحدَه، ويختفي حين يصل. وكان مكوّنُ المشترك يُرسم بلا شرطٍ فظهر والإنترنتُ يعمل (S21، 2073).
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isReached, onReach, probe } from '../api/client';
import { Mark } from './icons';
import { T } from './text';

export const useReached = () => useSyncExternalStore(onReach, isReached);

const BAND = 24;

/** الشاشاتُ كلُّها تنزل بقدر الشريط — وكان يغطّي العنوانَ وزرَّ الرجوع (S21، 2075) */
export function ReachRoom({ children }: { children: ReactNode }) {
  const reached = useReached();
  return (
    <View style={styles.fill}>
      <View style={[styles.fill, { marginTop: reached ? 0 : BAND }]}>{children}</View>
      <ReachBand />
    </View>
  );
}

function ReachBand() {
  const insets = useSafeAreaInsets();
  const reached = useReached();
  useEffect(() => {
    if (reached) return;
    const every = setInterval(() => void probe(), 4000);
    return () => clearInterval(every);
  }, [reached]);
  if (reached) return null;
  return (
    <View accessibilityRole="alert" pointerEvents="none" style={[styles.band, { height: insets.top + BAND }]}>
      <StatusBar style="light" />
      <Mark name="wifi" size={14} color="#FF8A5C" />
      <T as="tiny" color="#FFFFFF">
        لا إنترنت، وما تراه آخر ما وصل
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  band: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    paddingBottom: 3,
    backgroundColor: '#14161A',
    borderBottomStartRadius: 16,
    borderBottomEndRadius: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
  },
});
