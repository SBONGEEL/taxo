// **رزمةُ الإعلانات** — شكلُ لوحة ج (`.deck` `.card`): ثلاثُ بطاقاتٍ متراكبة، الأماميّةُ تُقرأ والخلفيّتان حافّتان، وشرطاتٌ تقول الموضع.
//
// **المحتوى من المشرف وحدَه** (`GET /storefront`): العنوانُ والنصُّ ورقمُ «30%» وزرُّه وصورتُه كما كتبها في لوحة الإدارة —
// **لا نصَّ مؤلَّفاً في الشيفرة** (قاعدةُ `components/home/AdBoard.tsx` الحاليّ). ولا إعلاناتِ ⇒ لا يُرسم شيء.
// **الصورةُ لا تُقصّ**: صورُ الإعلانات الحيّة عريضة (2.69:1، مقيسٌ على الإنتاج في الأصل) — تُرسم كاملةً بعرض البطاقة وتحتها العنوانُ والزرّ.
// **والدورانُ كلَّ 5 ثوانٍ يقف مع «تقليل الحركة»** في الهاتف، واللمسُ يفتح رابطَ الإعلان إن كان له رابط، وإلا يقلّب إلى التالي.

import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { INK, elevation, fonts, motion, radius, space } from '@taxo/core';
import { Press, Txt, Wordmark, useUi } from '@taxo/ui';

import { api } from '@/api/client';
import type { PromoBanner } from '@/api/types';

const ROTATE_MS = 5200;
const CARD_HEIGHT = 164;
/** نسبةُ صور الإعلانات الحيّة — تُقرأ الحقيقيّةُ عند التحميل، وهذه قبلها (قيمةُ `AdBoard` الحاليّ) */
const MEDIA_RATIO = 2.69;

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
function useBannerImage(bannerId: string, enabled: boolean): string | null {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    api
      .blob(`/storefront/banners/${bannerId}/image`)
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
  }, [bannerId, enabled]);
  return uri;
}

interface FaceProps {
  banner: PromoBanner;
  tone: Tone;
  /** موضعُها في الرزمة: 0 الأماميّة */
  position: number;
  index: number;
  count: number;
  loadImage: boolean;
  onPress: () => void;
}

function DeckCard({ banner, tone, position, index, count, loadImage, onPress }: FaceProps) {
  const ui = useUi();
  const paint = usePaint(tone);
  const at = useRef(new Animated.Value(position)).current;
  const image = useBannerImage(banner.id, loadImage);
  const [ratio, setRatio] = useState(MEDIA_RATIO);

  useEffect(() => {
    Animated.timing(at, {
      toValue: position,
      duration: motion.slow,
      easing: Easing.bezier(...motion.ease),
      useNativeDriver: true,
    }).start();
  }, [at, position]);

  useEffect(() => {
    if (!image) return;
    Image.getSize(
      image,
      (width, height) => {
        if (width > 0 && height > 0) setRatio(Math.min(3.2, Math.max(1.2, width / height)));
      },
      () => undefined,
    );
  }, [image]);

  const front = position === 0;
  const opens = banner.link_kind !== 'none' && banner.link !== null;
  const gradientId = `taxo-ad-${banner.id}`;
  const dashes = (
    <View style={styles.dashes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {count > 1
        ? Array.from({ length: count }, (_unused, i) => (
            <View key={i} style={[styles.dash, { backgroundColor: paint.text, opacity: i === index ? 0.95 : 0.28, width: i === index ? 22 : 12 }]} />
          ))
        : null}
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
          zIndex: 3 - position,
          elevation: front ? elevation.raised : 1,
          transformOrigin: 'bottom',
          transform: [
            { translateY: at.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 9, 18] }) },
            { scale: at.interpolate({ inputRange: [0, 1, 2], outputRange: [1, 0.935, 0.87] }) },
          ],
        },
      ]}
    >
      <Press
        testID={front ? 'home-ad-front' : undefined}
        onPress={onPress}
        label={banner.body ? `${banner.title}، ${banner.body}` : banner.title}
        style={[styles.card, { borderColor: ui.scheme === 'dark' && tone === 'ink' ? ui.c.inkBorder : 'transparent' }]}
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
        <Animated.View style={[styles.cardBody, { opacity: at.interpolate({ inputRange: [0, 0.6, 2], outputRange: [1, 0, 0] }) }]}>
          {image ? (
            <>
              <Image source={{ uri: image }} style={[styles.media, { aspectRatio: ratio }]} resizeMode="contain" accessibilityIgnoresInvertColors />
              <View style={styles.strip}>
                {dashes}
                <Txt v="label" color={paint.text} numberOfLines={1} style={styles.stripTitle}>
                  {banner.title}
                </Txt>
                {cta}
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
                {dashes}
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

interface DeckProps {
  banners: readonly PromoBanner[];
  /** الرئيسيّةُ ظاهرة — الدورانُ يقف حين تُغطّى */
  active: boolean;
  onOpen: (banner: PromoBanner) => void;
}

export function AdDeck({ banners, active, onOpen }: DeckProps) {
  const [index, setIndex] = useState(0);
  const [calm, setCalm] = useState(false);
  const count = banners.length;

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

  // عددُ الإعلانات نقص (أطفأ المشرفُ واحداً) ⇒ الموضعُ يعود إلى ما هو موجود
  const safeIndex = count === 0 ? 0 : index % count;

  const cards = useMemo(
    () =>
      banners.map((banner, i) => {
        const position = Math.min(2, (i - safeIndex + count) % count);
        return { banner, i, position };
      }),
    [banners, count, safeIndex],
  );

  if (count === 0) return null;

  return (
    <View style={styles.deck} testID="home-ads">
      {cards.map(({ banner, i, position }) => (
        <DeckCard
          key={banner.id}
          banner={banner}
          tone={TONES[i % TONES.length]}
          position={position}
          index={safeIndex}
          count={count}
          // الأماميّةُ والتي تليها تُجلب صورتاهما، والباقي حين يقترب دورُه — راكبٌ فتح ليطلب رحلةً لا يدفع الصورَ كلَّها أوّلاً
          loadImage={position <= 1}
          onPress={() => {
            const opens = banner.link_kind !== 'none' && banner.link !== null;
            if (opens) onOpen(banner);
            else if (count > 1) setIndex((safeIndex + 1) % count);
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  deck: { height: CARD_HEIGHT + 18 },
  cardWrap: { position: 'absolute', left: 0, right: 0, top: 0, height: CARD_HEIGHT },
  card: { height: CARD_HEIGHT, borderRadius: radius.card, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  cardBody: { flex: 1 },
  media: { width: '100%', maxHeight: CARD_HEIGHT - 44, alignSelf: 'center' },
  textRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 18, paddingTop: space.lg },
  textCol: { flex: 1, minWidth: 0, gap: space.xs },
  art: { width: 104, alignItems: 'center', justifyContent: 'center' },
  headline: { fontFamily: fonts.brand, fontSize: 30, lineHeight: 40 },
  strip: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  stripTitle: { flex: 1, minWidth: 0 },
  dashes: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dash: { height: 4, borderRadius: 2 },
  cta: { height: 32, paddingHorizontal: space.xl, borderRadius: 16, alignItems: 'center', justifyContent: 'center', maxWidth: 150 },
  ctaText: { fontFamily: fonts.bold },
});
