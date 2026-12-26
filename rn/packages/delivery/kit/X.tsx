// **«إكس»** — شريطا علامة TAXO: الأسودُ هو المتجر، والأبيضُ هو الكابتن. يلتقيان تحت الطبق، ويمتلئان مع الطلب، ويفترقان حين ينقطع شيء.
import { useEffect, useRef, useState } from 'react';
import { Animated, type ColorValue, Image, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { useUi } from '@taxo/ui';

import { media } from '../api/client';
import { ART, type ArtName } from './icons';
import { useLook } from './look';
import { EASE, SPRING, useStill } from './motion';

const paintOf = (paint: string): ViewStyle => (paint.startsWith('linear') ? { backgroundImage: paint } : { backgroundColor: paint });

interface RibbonProps {
  /** مربّعُ الرسم الذي يدور الشريطُ حول وسطه */
  box: { w: number; h: number };
  width: number;
  length: number;
  /** ما يعلو الوسطَ منه — والافتراضيُّ نصفُه */
  above?: number;
  angle: 40 | -40;
  paint: string;
  shadow?: string;
  /** إزاحةٌ على طوله — دخولٌ أو خروج */
  slide?: Animated.Value | Animated.AnimatedInterpolation<number>;
  /** امتلاءٌ من أعلاه (0..1) فوق لونٍ خافت */
  fill?: { at: Animated.Value | number; paint: string };
}

export function Ribbon({ box, width, length, above = length / 2, angle, paint, shadow, slide, fill }: RibbonProps) {
  return (
    <Animated.View
      style={[
        styles.ribbon,
        paintOf(paint),
        shadow ? { boxShadow: shadow } : null,
        {
          width,
          height: length,
          borderRadius: width / 2,
          left: (box.w - width) / 2,
          top: box.h / 2 - above,
          transformOrigin: [width / 2, above, 0],
          transform: [{ rotate: `${angle}deg` }, { translateY: slide ?? 0 }],
        },
      ]}
    >
      {fill ? (
        <Animated.View
          style={[
            styles.fill,
            paintOf(fill.paint),
            {
              height: length,
              borderRadius: width / 2,
              transform: [
                {
                  translateY:
                    typeof fill.at === 'number'
                      ? -length * (1 - fill.at)
                      : fill.at.interpolate({ inputRange: [0, 1], outputRange: [-length, 0] }),
                },
              ],
            },
          ]}
        />
      ) : null}
    </Animated.View>
  );
}

interface PlateProps {
  uri: string | null;
  /** ما يُرسم بلا صورة، أو حين تسقط */
  art: ArtName;
  size: number;
  shadow?: string;
  line?: ColorValue;
  dim?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** الطبق — صورةُ المتجر في قرصٍ، وبلا صورةٍ أيقونةُ قسمه */
export function Plate({ uri, art, size, shadow, line, dim, style }: PlateProps) {
  const ui = useUi();
  const [failed, setFailed] = useState<string | null>(null);
  const from = media(uri);
  const picture = from !== null && failed !== from;
  return (
    <View
      style={[
        styles.plate,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: ui.c.surface },
        shadow ? { boxShadow: shadow } : null,
        line && !picture ? { borderWidth: 1, borderColor: line } : null,
        dim ? styles.dim : null,
        style,
      ]}
    >
      {picture ? (
        <Image
          source={{ uri: from }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          resizeMode="cover"
          onError={() => setFailed(from)}
          accessible={false}
        />
      ) : (
        <Image source={ART[art]} style={{ width: size * 0.76, height: size * 0.76 }} resizeMode="contain" accessible={false} />
      )}
    </View>
  );
}

interface HeroXProps {
  uri: string | null;
  art: ArtName;
  /** يخرج: الشريطان ينزلان والطبقُ يصغر */
  leaving?: boolean;
  gray?: boolean;
}

const HERO = 164;

/** علامةُ الرأس بحركتها: الشريطان ينزلان من الأعلى ثمّ يدور الطبقُ إلى مكانه */
export function HeroX({ uri, art, leaving = false, gray = false }: HeroXProps) {
  const look = useLook();
  const still = useStill();
  const ink = useRef(new Animated.Value(0)).current;
  const white = useRef(new Animated.Value(0)).current;
  const dish = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) {
      for (const value of [ink, white, dish]) value.setValue(leaving ? 2 : 1);
      return;
    }
    const run = (value: Animated.Value, duration: number, delay: number, easing = EASE) =>
      Animated.timing(value, { toValue: leaving ? 2 : 1, duration: leaving ? 260 : duration, delay: leaving ? 0 : delay, easing, useNativeDriver: true });
    const all = Animated.parallel([run(ink, 900, 0), run(white, 900, 80), run(dish, 800, 200, leaving ? EASE : SPRING)]);
    all.start();
    return () => all.stop();
  }, [dish, ink, leaving, still, white]);
  const slide = (value: Animated.Value) => value.interpolate({ inputRange: [0, 1, 2], outputRange: [-360, 0, 380] });
  const box = { w: HERO, h: HERO };
  return (
    <View pointerEvents="none" style={styles.hero}>
      <Ribbon box={box} width={46} length={300} above={103} angle={40} paint={gray ? look.ribEmpty : look.ribInk} shadow={look.ribShadow} slide={slide(ink)} />
      <Ribbon box={box} width={46} length={300} above={103} angle={-40} paint={look.ribWhite} shadow={look.ribShadow} slide={slide(white)} />
      <Animated.View
        style={[
          styles.heroPlate,
          {
            opacity: dish.interpolate({ inputRange: [0, 0.4, 1, 2], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
            transform: [
              { scale: dish.interpolate({ inputRange: [0, 1, 2], outputRange: [0.4, 1, 0.3] }) },
              { rotate: dish.interpolate({ inputRange: [0, 1, 2], outputRange: ['-150deg', '0deg', '140deg'] }) },
            ],
          },
        ]}
      >
        <Plate uri={uri} art={art} size={138} shadow={look.plateShadow} dim={gray} />
      </Animated.View>
    </View>
  );
}

/** علامةُ البطاقة — ثابتةٌ خفيفة، فالقائمةُ قد تطول */
export function CardX({ uri, art, dim }: { uri: string | null; art: ArtName; dim?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const box = { w: 136, h: 148 };
  return (
    <View pointerEvents="none" style={styles.card}>
      <Ribbon box={box} width={26} length={150} angle={40} paint={look.cardInk} />
      <Ribbon box={box} width={26} length={150} angle={-40} paint={dim ? look.itemInk : look.cardOrange} />
      <Plate uri={uri} art={art} size={104} shadow="0 8px 12px rgba(20,22,26,0.28)" line={ui.c.line} dim={dim} style={styles.cardPlate} />
    </View>
  );
}

/** خلف الصنف في صفحة المتجر */
export function ItemX({ uri, art, dim }: { uri: string | null; art: ArtName; dim?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const box = { w: 150, h: 118 };
  return (
    <View pointerEvents="none" style={styles.item}>
      <View style={styles.itemBox}>
        <Ribbon box={box} width={24} length={176} angle={40} paint={look.itemInk} />
        <Ribbon box={box} width={24} length={176} angle={-40} paint={look.itemOrange} />
        <Plate uri={uri} art={art} size={108} shadow="0 8px 10px rgba(20,22,26,0.22)" line={ui.c.line} dim={dim} style={styles.itemPlate} />
      </View>
    </View>
  );
}

/**
 * علامةُ X الصغيرة. **`plus`: هي نفسُها مدارةً فتصير زائداً** — زرُّ الإضافة. و`turn` يزيد مع كلِّ إضافةٍ فتدور مرّة.
 */
export function XMark({ size = 20, back = '#14161A', front = '#FFFFFF', plus = false, turn = 0 }: { size?: number; back?: string; front?: string; plus?: boolean; turn?: number }) {
  const still = useStill();
  const at = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (still) return;
    at.setValue(0);
    Animated.timing(at, { toValue: 1, duration: 750, easing: EASE, useNativeDriver: true }).start();
  }, [at, still, turn]);
  const thick = size * 0.22;
  const bar = (color: string, from: number, mid: number, to: number) => (
    <Animated.View
      style={[
        styles.mark,
        {
          width: thick,
          height: size * 1.03,
          borderRadius: thick / 2,
          left: (size - thick) / 2,
          top: -size * 0.015,
          backgroundColor: color,
          transform: [{ rotate: at.interpolate({ inputRange: [0, 0.4, 0.62, 1], outputRange: [`${from}deg`, `${mid}deg`, `${mid}deg`, `${to}deg`] }) }],
        },
      ]}
    />
  );
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {plus ? bar(back, 90, 220, 270) : bar(back, 40, 220, 220)}
      {plus ? bar(front, 0, 140, 180) : bar(front, -40, 140, 140)}
    </View>
  );
}

interface BigXProps {
  /** كم امتلأ شريطُ المتجر (الأسود) وشريطُ الكابتن (الأبيض): 0..1 */
  store: number;
  captain: number;
  uri?: string | null;
  art: ArtName;
  /** الشريطُ الذي يُنتظر الآن ينبض طرفُه */
  waiting?: 'store' | 'captain' | null;
  /** قياسٌ غيرُ قياس الرأس — فتقف حيث توضع لا في طرف الرأس */
  size?: number;
}

const BIG = 176;

/** **قصّةُ الطلب في علامة**: الأسودُ يمتلئ والمتجرُ يعمل، والأبيضُ يمتلئ والكابتنُ يقترب، ويلتقيان عند الباب */
export function BigX({ store, captain, uri = null, art, waiting = null, size }: BigXProps) {
  const look = useLook();
  const still = useStill();
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  const dish = useRef(new Animated.Value(0)).current;
  const beat = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const fill = (value: Animated.Value, to: number, delay: number) => Animated.timing(value, { toValue: to, duration: still ? 0 : 1100, delay: still ? 0 : delay, easing: EASE, useNativeDriver: true });
    const all = Animated.parallel([fill(a, store, 0), fill(b, captain, 90)]);
    all.start();
    return () => all.stop();
  }, [a, b, captain, still, store]);
  useEffect(() => {
    Animated.timing(dish, { toValue: 1, duration: still ? 0 : 800, delay: still ? 0 : 160, easing: SPRING, useNativeDriver: true }).start();
  }, [dish, still]);
  useEffect(() => {
    if (waiting === null || still) {
      beat.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, { toValue: 0.55, duration: 900, easing: EASE, useNativeDriver: true }),
        Animated.timing(beat, { toValue: 1, duration: 900, easing: EASE, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [beat, still, waiting]);
  const box = { w: BIG, h: BIG };
  return (
    <View pointerEvents="none" style={size === undefined ? styles.big : { width: size, height: size, direction: 'ltr' }}>
      <View style={size === undefined ? styles.whole : [styles.whole, { transformOrigin: [0, 0, 0], transform: [{ scale: size / BIG }] }]}>
      <Animated.View style={[styles.layer, { opacity: waiting === 'store' ? beat : 1 }]}>
        <Ribbon box={box} width={46} length={310} above={105} angle={40} paint={look.ribEmpty} fill={{ at: a, paint: look.ribInk }} />
      </Animated.View>
      <Animated.View style={[styles.layer, { opacity: waiting === 'captain' ? beat : 1 }]}>
        <Ribbon box={box} width={46} length={310} above={105} angle={-40} paint={look.ribEmpty} fill={{ at: b, paint: look.ribWhite }} />
      </Animated.View>
      <Animated.View
        style={[
          styles.bigPlate,
          {
            opacity: dish.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
            transform: [
              { scale: dish.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
              { rotate: dish.interpolate({ inputRange: [0, 1], outputRange: ['-150deg', '0deg'] }) },
            ],
          },
        ]}
      >
        {uri === null && art === 'bag' ? <Image source={ART.bag} style={styles.bag} resizeMode="contain" accessible={false} /> : <Plate uri={uri} art={art} size={140} shadow={look.plateShadow} />}
      </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  big: { position: 'absolute', end: -12, top: -2, width: BIG, height: BIG, direction: 'ltr' },
  whole: { width: BIG, height: BIG },
  layer: { position: 'absolute', left: 0, top: 0, width: BIG, height: BIG },
  bigPlate: { position: 'absolute', left: 18, top: 18 },
  // الكيسُ يقف على الشريطين بلا قرص، كما في اللوحة
  bag: { width: 128, height: 128, margin: 6 },
  ribbon: { position: 'absolute', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, right: 0, top: 0 },
  plate: { alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.5 },
  hero: { position: 'absolute', end: -10, top: 2, width: HERO, height: HERO, direction: 'ltr' },
  heroPlate: { position: 'absolute', left: 13, top: 13 },
  // يعلو الشريطان حافّةَ البطاقة 16 نقطة ويُقصّان عند أسفلها
  card: { position: 'absolute', end: 0, top: -16, bottom: 0, width: 136, overflow: 'hidden', borderBottomEndRadius: 30 },
  cardPlate: { position: 'absolute', left: 16, top: 22 },
  item: { height: 118, alignItems: 'center' },
  itemBox: { width: 150, height: 118 },
  itemPlate: { position: 'absolute', left: 21, top: 5 },
  mark: { position: 'absolute' },
});
