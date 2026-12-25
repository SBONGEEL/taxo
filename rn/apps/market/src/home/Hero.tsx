// **رأسُ الرئيسيّة**: طبقٌ يُطلب بلمسةٍ واحدة، يتبدّل كلَّ سبع ثوان.
//
// **قاعدةُ المالك (٢٥/١٢)**: لا يتبدّل والإصبعُ على الشاشة ولا بعده بعشر ثوان، ويُضاف دائماً الطبقُ الذي رآه وضغطه.
import { type RefObject, memo, useEffect, useRef, useState } from 'react';
import { Animated, AppState, StyleSheet, View, type ViewInstance } from 'react-native';
import { Press, useUi } from '@taxo/ui';

import type { Currency, Dish } from '../api/types';
import { artOf } from '@taxo/delivery/kit/icons';
import { range } from '@taxo/delivery/kit/format';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { EASE, useStill } from '@taxo/delivery/kit/motion';
import { Cash, N, T } from '@taxo/delivery/kit/text';
import { HeroX, XMark } from '@taxo/delivery/kit/X';
import { needsChoice } from '../state/cart';

const EVERY = 7000;
const QUIET = 10_000;
const LEAVE = 260;
/** أطولُ منه لا يسعه سطرٌ ولو صغُر، فسطران — **والارتفاعُ في الحالين واحد**، وإلا نزل الزرُّ تحت شريط البحث */
const ONE_LINE = 20;
/** الزرُّ لا يُضغط وهو يتبدّل */
const HOLD = 900;

interface Props {
  dishes: Dish[];
  currency: Currency;
  /** حين لا طبقَ مصوَّراً بعد: إلى أين يُوصَل */
  placeLabel: string;
  placeText: string;
  /** الرئيسيّةُ هي ما يُرى الآن ولم تُمرَّر */
  live: RefObject<boolean>;
  touch: RefObject<{ down: boolean; at: number }>;
  onPick: (dish: Dish, from: RefObject<ViewInstance | null>) => void;
}

export const Hero = memo(function Hero({ dishes, currency, placeLabel, placeText, live, touch, onPick }: Props) {
  const ui = useUi();
  const look = useLook();
  const still = useStill();
  const [at, setAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false);
  const words = useRef(new Animated.Value(1)).current;
  const button = useRef<ViewInstance>(null);
  const many = dishes.length;

  useEffect(() => {
    if (many < 2) return;
    const waits: ReturnType<typeof setTimeout>[] = [];
    const every = setInterval(() => {
      if (!live.current || touch.current.down || Date.now() - touch.current.at < QUIET || AppState.currentState !== 'active') return;
      setHeld(true);
      setLeaving(true);
      waits.push(
        setTimeout(() => {
          setAt((n) => (n + 1) % many);
          setLeaving(false);
        }, LEAVE),
        setTimeout(() => setHeld(false), HOLD),
      );
    }, EVERY);
    return () => {
      clearInterval(every);
      for (const wait of waits) clearTimeout(wait);
      setLeaving(false);
      setHeld(false);
    };
  }, [live, many, touch]);
  useEffect(() => {
    Animated.timing(words, { toValue: leaving ? 0 : 1, duration: still ? 0 : 220, easing: EASE, useNativeDriver: true }).start();
  }, [leaving, still, words]);

  const dish = dishes[at % Math.max(1, many)] ?? null;
  const chip = { backgroundColor: ui.c.headerChip };
  const shift = { opacity: words, transform: [{ translateX: words.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] };
  if (dish === null)
    return (
      <View pointerEvents="box-none" style={styles.hero}>
        <View style={styles.text}>
          <T as="hero" color={ui.c.onHeader} numberOfLines={1}>
            {placeLabel}
          </T>
          <View style={[styles.chip, chip]}>
            <T as="small" color={ui.c.onHeader} numberOfLines={1} style={styles.shrink}>
              {placeText}
            </T>
          </View>
        </View>
        <HeroX uri={null} art="bag" />
      </View>
    );
  const { store, item } = dish;
  const choose = needsChoice(item);
  const long = item.name.length > ONE_LINE;
  return (
    <View pointerEvents="box-none" style={styles.hero}>
      <Animated.View pointerEvents="box-none" style={[styles.text, shift]}>
        <T as="hero" color={ui.c.onHeader} maxFontSizeMultiplier={1.05} numberOfLines={long ? 2 : 1} adjustsFontSizeToFit={!long} minimumFontScale={0.66} style={long ? styles.long : null}>
          {item.name}
        </T>
        <View style={[styles.chip, chip]}>
          <View style={[styles.spot, { backgroundColor: ui.c.onHeader }]} />
          <T as="small" color={ui.c.onHeader} numberOfLines={1} style={styles.shrink}>
            {store.name}
          </T>
          {store.eta_min !== null && store.eta_max !== null ? (
            <View style={styles.eta}>
              <N size={11.5} color={ui.c.onHeader}>
                {range(store.eta_min, store.eta_max)}
              </N>
              <T as="small" color={ui.c.onHeader}>
                د
              </T>
            </View>
          ) : null}
        </View>
        <View ref={button} collapsable={false}>
          <Press
            onPress={held ? undefined : () => onPick(dish, button)}
            label={`${choose ? 'اختر' : 'أضف'} ${item.name} من ${store.name}`}
            style={[styles.pick, { backgroundColor: ui.scheme === 'dark' ? ui.c.headerInk : look.bar }]}
          >
            <XMark size={17} plus back="#F05A28" />
            <T as="chipOn" color={look.onBar}>
              {choose ? 'اختر' : 'أضف'}
            </T>
            <Cash value={item.base_price} currency={currency} size={13} color={look.onBar} />
          </Press>
        </View>
      </Animated.View>
      <HeroX key={`${dish.item.id}-${at}`} uri={item.image_url} art={artOf(store.category)} leaving={leaving} />
    </View>
  );
});

const styles = StyleSheet.create({
  hero: { height: SIZE.hero, marginHorizontal: 16 },
  text: { position: 'absolute', start: 0, top: 6, width: '53%', alignItems: 'flex-start', gap: 6, zIndex: 3 },
  long: { fontSize: 15.5, lineHeight: 21 },
  chip: { maxWidth: '100%', height: 27, borderRadius: 14, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 6 },
  spot: { width: 7, height: 7, borderRadius: 4 },
  shrink: { flexShrink: 1 },
  eta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pick: { height: 38, borderRadius: 19, paddingStart: 13, paddingEnd: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
});
