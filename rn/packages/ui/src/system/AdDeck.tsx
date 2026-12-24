// **رزمةُ الإعلانات** — شكلُ لوحة ج (`.deck` `.card`): ثلاثُ بطاقاتٍ متراكبة، الأماميّةُ تُقرأ والخلفيّتان حافّتان، وعدّادٌ يقول الموضع.
//
// **المحتوى من المشرف وحدَه** (`GET /storefront`): العنوانُ والنصُّ ورقمُ «30%» وزرُّه وصورتُه كما كتبها في لوحة الإدارة —
// **لا نصَّ مؤلَّفاً في الشيفرة** (قاعدةُ `components/home/AdBoard.tsx` الحاليّ). ولا إعلاناتِ ⇒ لا يُرسم شيء.
// **الصورةُ لا تُقصّ**: صورُ الإعلانات الحيّة عريضة (2.69:1، مقيسٌ على الإنتاج في الأصل) — وارتفاعُ الرزمة محسوبٌ من عرض الشاشة
// على هذه النسبة، **ثابتٌ لا يقفز** بين إعلانٍ بصورةٍ وإعلانٍ بلا صورة.
// **والدورانُ كلَّ 5 ثوانٍ يقف مع «تقليل الحركة»** في الهاتف، واللمسُ يفتح رابطَ الإعلان إن كان له رابط، وإلا يقلّب إلى التالي.
// **المقيسُ على S21 (2064)**: سبعةَ عشرَ إعلاناً على خادم التجربة — فلا تُركَّب إلا البطاقاتُ الثلاثُ القريبة والخارجة، والشرطاتُ
// تصير رقماً («4/17») فوق خمسة.

import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { INK, elevation, fonts, motion, radius, space } from '@taxo/core';

import { LineIcon } from './Icon';
import { Wordmark } from './Wordmark';
import { Press, Txt } from './primitives';
import { useUi } from './theme';

/** ما تقرؤه الرزمةُ من إعلان المشرف — حقولُ `PromoBanner` في عقد التطبيقَين (`api/types.ts`) بأسمائها */
export interface DeckBanner {
  id: string;
  title: string;
  body: string | null;
  headline: string | null;
  link_kind: string;
  link: string | null;
  cta_label?: string | null;
}

/** جالبُ صورة الإعلان — عميلُ الخادم يخصّ كلَّ تطبيق، فيمرّره التطبيق: `(id) => api.blob('/storefront/banners/{id}/image')` */
export type BannerImageLoader = (bannerId: string) => Promise<Blob>;

const ROTATE_MS = 5200;
/** شريطُ الزرّ والعدّاد في بطاقةٍ بلا صورة */
const STRIP = 46;
/** **حافّةٌ رفيعةٌ تحت صورة المشرف** (أمرُ المالك ٢٤/١٢ الرابع، البند ٤): الصورةُ تملأ عرضَ الإطار كاملةً بلا قصّ، وتحتها
 *  عدّادُ الرزمة وعنوانُ الإعلان بسطرٍ صغير — فارتفاعُ البطاقة ارتفاعُ بطاقة اللوحة (≈148 على عرض 332)، لا أطول.
 *  قِيس على S21 (2072): شريطُ الـ46 جعل الرزمةَ أطولَ من اللوحة بعشرين فنزلت الخدماتُ تحت الشريط السفليّ. */
const SLIM = 28;
/** ما يظهر من البطاقتَين الخلفيّتَين تحت الأماميّة */
const PEEK = 18;
/** نسبةُ صور الإعلانات الحيّة (قيمةُ `AdBoard` الحاليّ) — عليها يُحسب ارتفاعُ الرزمة */
const MEDIA_RATIO = 2.69;
const MAX_DASHES = 5;

/** طولُ الرزمة كلِّها على هذا العرض — للهيكل العظميّ في الرئيسيّة، فلا تقفز الشاشةُ حين تصل الإعلانات */
export function adDeckHeight(width: number): number {
  return Math.round(width / MEDIA_RATIO) + SLIM + PEEK;
}

type Tone = 'ink' | 'orange' | 'light';
const TONES: readonly Tone[] = ['ink', 'orange', 'light'];

interface Paint {
  stops: readonly [string, string, string];
  text: string;
  pillBg: string;
  pillText: string;
}

function usePaint(tone: Tone): Paint {
  const ui = useUi();
  if (tone === 'ink') return { stops: [ui.c.ink, ui.c.inkDeep, ui.c.inkDeep], text: '#FFFFFF', pillBg: '#F05A28', pillText: INK };
  if (tone === 'orange') return { stops: ['#FF8A50', '#F05A28', '#D9440F'], text: INK, pillBg: INK, pillText: '#FFFFFF' };
  return { stops: ['#FFFFFF', '#FFFFFF', '#FFD3BF'], text: INK, pillBg: INK, pillText: '#FFFFFF' };
}

/** صورةُ الإعلان من الخادم — **الفشلُ هو الحالُ العاديّة لا عطب**: أكثرُ اللافتات بلا صورة */
function useBannerImage(bannerId: string, loadImage: BannerImageLoader): string | null {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadImage(bannerId)
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (!cancelled && typeof reader.result === 'string') setUri(reader.result);
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // الجالبُ دالّةٌ يبنيها التطبيق — الحكمُ بالإعلان وحدَه، فلا تُجلب الصورةُ من جديد مع كلِّ رسم
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bannerId]);
  return uri;
}

interface FaceProps {
  banner: DeckBanner;
  loadImage: BannerImageLoader;
  tone: Tone;
  /** موضعُها في الرزمة: 0 الأماميّة، 1 و2 خلفها، و-1 التي خرجت للتوّ */
  position: number;
  index: number;
  count: number;
  height: number;
  onPress: () => void;
}

function DeckCard({ banner, loadImage, tone, position, index, count, height, onPress }: FaceProps) {
  const ui = useUi();
  const paint = usePaint(tone);
  const at = useRef(new Animated.Value(position)).current;
  const image = useBannerImage(banner.id, loadImage);

  useEffect(() => {
    Animated.timing(at, {
      toValue: position,
      duration: motion.slow,
      easing: Easing.bezier(...motion.ease),
      useNativeDriver: true,
    }).start();
  }, [at, position]);

  const front = position === 0;
  const opens = banner.link_kind !== 'none' && banner.link !== null;
  const gradientId = `taxo-ad-${banner.id}`;
  const where =
    count < 2 ? null : count > MAX_DASHES ? (
      <Txt color={paint.text} style={styles.counter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {`${index + 1}/${count}`}
      </Txt>
    ) : (
      <View style={styles.dashes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: count }, (_unused, i) => (
          <View key={i} style={[styles.dash, { backgroundColor: paint.text, opacity: i === index ? 0.95 : 0.28, width: i === index ? 22 : 12 }]} />
        ))}
      </View>
    );
  const cta =
    opens && banner.cta_label ? (
      <View style={[styles.cta, { backgroundColor: paint.pillBg }]}>
        <Txt v="label" color={paint.pillText} numberOfLines={1} style={styles.ctaText}>
          {banner.cta_label}
        </Txt>
      </View>
    ) : null;

  return (
    <Animated.View
      pointerEvents={front ? 'auto' : 'none'}
      style={[
        styles.cardWrap,
        {
          height,
          zIndex: position < 0 ? 4 : 3 - position,
          elevation: front ? elevation.raised : position < 0 ? elevation.raised + 1 : 1,
          transformOrigin: 'bottom',
          opacity: at.interpolate({ inputRange: [-1, 0, 2], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: at.interpolate({ inputRange: [-1, 0, 1, 2], outputRange: [-14, 0, 9, 18] }) },
            { scale: at.interpolate({ inputRange: [-1, 0, 1, 2], outputRange: [1, 1, 0.935, 0.87] }) },
          ],
        },
      ]}
    >
      <Press
        testID={front ? 'home-ad-front' : undefined}
        onPress={onPress}
        label={banner.body ? `${banner.title}، ${banner.body}` : banner.title}
        style={[styles.card, { height, borderColor: ui.scheme === 'dark' && tone === 'ink' ? ui.c.inkBorder : 'transparent' }]}
      >
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={gradientId} x1="0.1" y1="0" x2="0.9" y2="1">
              <Stop offset="0" stopColor={paint.stops[0]} />
              <Stop offset="0.52" stopColor={paint.stops[1]} />
              <Stop offset="1" stopColor={paint.stops[2]} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradientId})`} />
        </Svg>
        {/* ما خلف الأماميّة حافّةٌ لونيّةٌ فقط — نصُّها لا يُقرأ ولا يتزاحم */}
        <Animated.View style={[styles.cardBody, { opacity: at.interpolate({ inputRange: [-1, 0, 0.6, 2], outputRange: [1, 1, 0, 0] }) }]}>
          {image ? (
            <>
              {/* الصورةُ بنسبتها (2.69) تملأ العرضَ تماماً — `contain` يحمي صورةً بنسبةٍ أخرى من القصّ */}
              <Image source={{ uri: image }} style={styles.media} resizeMode="contain" accessibilityIgnoresInvertColors />
              <View style={styles.slim}>
                {where}
                <Txt color={paint.text} numberOfLines={1} style={styles.slimTitle}>
                  {banner.title}
                </Txt>
                {opens ? <LineIcon name="arrow" size={14} color={paint.text} /> : null}
              </View>
            </>
          ) : (
            <>
              <View style={styles.textRow}>
                <View style={styles.textCol}>
                  <Txt v="heading" color={paint.text} numberOfLines={2}>
                    {banner.title}
                  </Txt>
                  {banner.body ? (
                    <Txt v="label" color={paint.text} numberOfLines={2}>
                      {banner.body}
                    </Txt>
                  ) : null}
                </View>
                <View style={styles.art}>
                  {banner.headline ? (
                    <Txt color={paint.text} numberOfLines={1} adjustsFontSizeToFit style={styles.headline}>
                      {banner.headline}
                    </Txt>
                  ) : (
                    <Wordmark
                      size={22}
                      color={paint.text}
                      back={tone === 'ink' ? '#F05A28' : INK}
                      front={tone === 'light' ? '#F05A28' : '#FFFFFF'}
                    />
                  )}
                </View>
              </View>
              <View style={styles.strip}>
                {where}
                <View style={styles.stripTitle} />
                {cta}
              </View>
            </>
          )}
        </Animated.View>
      </Press>
    </Animated.View>
  );
}

interface DeckProps<B extends DeckBanner> {
  banners: readonly B[];
  /** عرضُ الرزمة — منه ارتفاعُها */
  width: number;
  /** الرئيسيّةُ ظاهرة — الدورانُ يقف حين تُغطّى */
  active: boolean;
  loadImage: BannerImageLoader;
  onOpen: (banner: B) => void;
}

export function AdDeck<B extends DeckBanner>({ banners, width, active, loadImage, onOpen }: DeckProps<B>) {
  const [index, setIndex] = useState(0);
  const [calm, setCalm] = useState(false);
  const count = banners.length;
  const height = adDeckHeight(width) - PEEK;

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (alive) setCalm(on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setCalm);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!active || calm || count < 2) return undefined;
    const timer = setInterval(() => setIndex((current) => (current + 1) % count), ROTATE_MS);
    return () => clearInterval(timer);
  }, [active, calm, count]);

  if (count === 0) return null;
  // عددُ الإعلانات نقص (أطفأ المشرفُ واحداً) ⇒ الموضعُ يعود إلى ما هو موجود
  const safeIndex = index % count;

  return (
    <View style={{ height: height + PEEK }} testID="home-ads">
      {banners.map((banner, i) => {
        const ahead = (i - safeIndex + count) % count;
        // الثلاثُ القريبة تُركَّب، ومعها التي خرجت للتوّ (تذوب إلى الأعلى) — والباقي لا يُحمَّل ولا يُرسم
        const position = ahead <= 2 ? ahead : ahead === count - 1 ? -1 : null;
        if (position === null) return null;
        return (
          <DeckCard
            key={banner.id}
            banner={banner}
            loadImage={loadImage}
            tone={TONES[i % TONES.length]}
            position={position}
            index={safeIndex}
            count={count}
            height={height}
            onPress={() => {
              const opens = banner.link_kind !== 'none' && banner.link !== null;
              if (opens) onOpen(banner);
              else if (count > 1) setIndex((safeIndex + 1) % count);
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cardWrap: { position: 'absolute', left: 0, right: 0, top: 0 },
  card: { borderRadius: radius.card, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  cardBody: { flex: 1 },
  media: { flex: 1, width: '100%' },
  textRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 18, paddingTop: space.lg },
  textCol: { flex: 1, minWidth: 0, gap: space.xs },
  art: { width: 104, alignItems: 'center', justifyContent: 'center' },
  headline: { fontFamily: fonts.brand, fontSize: 30, lineHeight: 40 },
  strip: { height: STRIP, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  stripTitle: { flex: 1, minWidth: 0 },
  slim: { height: SLIM, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  slimTitle: { flex: 1, minWidth: 0, fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  dashes: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dash: { height: 4, borderRadius: 2 },
  counter: { fontFamily: fonts.num, fontSize: 11, lineHeight: 16 },
  cta: { height: 32, paddingHorizontal: space.xl, borderRadius: 16, alignItems: 'center', justifyContent: 'center', maxWidth: 150 },
  ctaText: { fontFamily: fonts.bold },
});
