// السلّةُ العائمة — فوق الشريط السفليّ في الرئيسيّة، وأسفلَ صفحة المتجر. **المبلغُ من الخادم** لا من جمعٍ هنا.
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press, useBarClearance, useUi } from '@taxo/ui';

import { useFeedback } from '@taxo/delivery/kit/feedback';
import { items } from '@taxo/delivery/kit/format';
import { ART } from '@taxo/delivery/kit/icons';
import { useTyping } from '@taxo/delivery/kit/KeyboardRoom';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { EASE, SPRING, useStill } from '@taxo/delivery/kit/motion';
import { Go } from '@taxo/delivery/kit/parts';
import { Cash, N, T } from '@taxo/delivery/kit/text';
import { useNav } from '../nav';
import { useCart } from '../state/cart';

export function CartBar() {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const clearance = useBarClearance();
  const still = useStill();
  const nav = useNav();
  const cart = useCart();
  const { target } = useFeedback();
  const home = nav.top === null && nav.tab === 'home';
  const typing = useTyping();
  const shown = cart.count > 0 && !typing && (home || nav.top?.name === 'store');
  const bottom = home ? clearance + 4 : Math.max(insets.bottom, 12) + 6;
  target.current = { right: SIZE.page + 30, bottom: bottom + SIZE.bar / 2 };

  const at = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(bottom)).current;
  const hit = useRef(new Animated.Value(1)).current;
  const [mounted, setMounted] = useState(shown);
  useEffect(() => {
    if (shown) setMounted(true);
    Animated.timing(at, { toValue: shown ? 1 : 0, duration: still ? 0 : shown ? 420 : 200, easing: shown ? SPRING : EASE, useNativeDriver: true }).start(({ finished }) => {
      if (finished && !shown) setMounted(false);
    });
  }, [at, shown, still]);
  useEffect(() => {
    Animated.timing(lift, { toValue: bottom, duration: still ? 0 : 380, easing: EASE, useNativeDriver: true }).start();
  }, [bottom, lift, still]);
  // نبضةٌ حين يصل الطبق
  const before = useRef(cart.count);
  useEffect(() => {
    const grew = cart.count > before.current;
    before.current = cart.count;
    if (!grew || still) return;
    Animated.sequence([
      Animated.delay(560),
      Animated.timing(hit, { toValue: 1.2, duration: 130, easing: EASE, useNativeDriver: true }),
      Animated.timing(hit, { toValue: 1, duration: 300, easing: SPRING, useNativeDriver: true }),
    ]).start();
  }, [cart.count, hit, still]);
  if (!mounted) return null;
  return (
    <Animated.View
      pointerEvents={shown ? 'box-none' : 'none'}
      style={[
        styles.place,
        { opacity: at, transform: [{ translateY: Animated.multiply(lift, -1) }, { translateY: at.interpolate({ inputRange: [0, 1], outputRange: [110, 0] }) }] },
      ]}
    >
      <Press
        label={`السلة، ${items(cart.count)}`}
        onPress={() => nav.open({ name: 'cart' })}
        style={[
          styles.bar,
          { backgroundColor: look.bar, borderColor: look.barLine, borderWidth: look.barLine === 'transparent' ? 0 : 1, boxShadow: '0 14px 30px rgba(20,22,26,0.4)' },
        ]}
      >
        <Animated.View style={[styles.bag, { transform: [{ scale: hit }] }]}>
          <Image source={ART.bag} style={styles.art} accessible={false} />
          <View style={styles.count}>
            <N size={11} color={ui.c.onAccent}>
              {cart.count}
            </N>
          </View>
        </Animated.View>
        <T as="bar" color={look.onBar} style={styles.grow}>
          السلة
        </T>
        {cart.priced ? <Cash value={cart.priced.subtotal} currency={cart.priced.currency} size={16} color={look.onBar} /> : null}
        <Go />
      </Press>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', start: SIZE.page, end: SIZE.page, bottom: 0 },
  bar: { height: SIZE.bar, borderRadius: SIZE.bar / 2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 6, paddingEnd: 6 },
  bag: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  art: { width: 42, height: 42, resizeMode: 'contain' },
  count: { position: 'absolute', top: -3, start: -3, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: '#F05A28', alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
});
