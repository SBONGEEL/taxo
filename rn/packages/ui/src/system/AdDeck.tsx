// **رزمةُ الإعلانات** — شكلُ لوحة ج (`.deck` `.card`): ثلاثُ بطاقاتٍ متراكبة، الأماميّةُ تُقرأ والخلفيّتان حافّتان، وعدّادٌ يقول الموضع.
//
// **المحتوى من المشرف وحدَه** (`GET /storefront`): العنوانُ والنصُّ ورقمُ «30%» وزرُّه وصورتُه كما كتبها في لوحة الإدارة —
// **لا نصَّ مؤلَّفاً في الشيفرة** (قاعدةُ `components/home/AdBoard.tsx` الحاليّ). ولا إعلاناتِ ⇒ لا يُرسم شيء.
// **الصورةُ لا تُقصّ**: صورُ الإعلانات الحيّة عريضة (2.69:1، مقيسٌ على الإنتاج في الأصل) — وارتفاعُ الرزمة محسوبٌ من عرض الشاشة
// على هذه النسبة، **ثابتٌ لا يقفز** بين إعلانٍ بصورةٍ وإعلانٍ بلا صورة.
// **والدورانُ كلَّ 5 ثوانٍ يقف مع «تقليل الحركة»** في الهاتف، واللمسُ يفتح رابطَ الإعلان إن كان له رابط، وإلا يقلّب إلى التالي.
// **والإصبعُ يقلّبها** (الأمرُ الثاني عشر، ٢): للأمام والخلف واحدةً واحدة، ومن الأخيرة إلى الأولى. السحبُ لا يفتح إعلاناً، والعموديُّ يبقى
// لتمرير الصفحة، واللمسُ يوقف الدورانَ ثمّ يعود بعد ثوانٍ. والاتّجاهُ بلغة الواجهة: بالعربيّة التالي بالسحب إلى اليمين.
//
// **والأماميّةُ تذهب إلى خلف المجموعة** (الأمرُ الخامس عشر، ثالثاً): تتبع الإصبعَ إلى الجانب، وتميل، ثمّ تدور وتدخل خلفها والتي تليها تتقدّم؛
// والسحبُ بالعكس يعيد السابقةَ من الخلف إلى الأمام على الطريق نفسِه، والتقليبُ التلقائيُّ بالحركة نفسِها.
// **قيمةٌ واحدةٌ للرزمة كلِّها** (`pos`) لا تعود إلى الصفر أبداً: موضعُ البطاقة `j` هو `j − pos`، ومنه وحدَه مكانُها وحجمُها وظلُّها — فلا قفزةَ
// حين يتبدّل دورُها، والحركةُ على محرّك الهاتف. و«خلف المجموعة» نسخةٌ ثانيةٌ للبطاقة تحتها: تُبدَّل بها عند أقصى الجانب حيث لا تتراكبان.
//
// **ثلاثُ صورٍ جاهزةٍ تُحرَّك ولا تُرسم** (أمرُ الجودة ٢٩/١٢، مقيسٌ على هواوي 2356): كان التدرّجُ يُرسم على المعالج والظلُّ يُحسب مع كلِّ إطار،
// فتأخّرت إطاراتُ التقليب كلُّها. الآن أرضُ البطاقة بظلِّها نسيجٌ، ومحتواها نسيج، والعتمةُ فوقهما — ويتبدّل الموضعُ والشفافيّةُ وحدَهما.
//
// **المقيسُ على S21 (2064)**: سبعةَ عشرَ إعلاناً على خادم التجربة — فلا يُركَّب إلا ما حول الأماميّة، والشرطاتُ تصير رقماً («4/17») فوق خمسة.

import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, PanResponder, StyleSheet, View } from 'react-native';
import { INK, fonts, radius, space } from '@taxo/core';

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
/** بعد آخر لمسةٍ يبقى ساكناً هذا القدر ثمّ يعود الدوران */
const HOLD_MS = 7000;
/** قطعُ هذا الجزء من العرض — أو سحبةٌ سريعة — يقلّب، وما دونه يعود إلى مكانه */
const TURN_AT = 0.24;
const TURN_SPEED = 0.4;
/** أقصى ما تبلغه البطاقةُ إلى الجانب قبل أن تعود خلف المجموعة — من عرضها؛ عندها لا تتراكبان */
const REACH = 0.98;
/** زمنُ تقليبةٍ كاملة: التلقائيّةُ أهدأ، وما بقي من تقليبة الإصبع أسرع */
const FLIP_MS = 860;
const FINISH_MS = 520;
/** البطاقاتُ المركَّبة: السابقةُ (خلف المجموعة)، والأماميّة، وثلاثٌ بعدها — الأخيرةُ تنتظر مخفيّة */
const MOUNTED = [-1, 0, 1, 2, 3] as const;
/** شريطُ الزرّ والعدّاد في بطاقةٍ بلا صورة */
const STRIP = 46;
/** **حافّةٌ رفيعةٌ تحت صورة المشرف** (أمرُ المالك ٢٤/١٢ الرابع، البند ٤): الصورةُ تملأ عرضَ الإطار كاملةً بلا قصّ، وتحتها
 *  عدّادُ الرزمة وعنوانُ الإعلان بسطرٍ صغير — فارتفاعُ البطاقة ارتفاعُ بطاقة اللوحة (≈148 على عرض 332)، لا أطول.
 *  قِيس على S21 (2072): شريطُ الـ46 جعل الرزمةَ أطولَ من اللوحة بعشرين فنزلت الخدماتُ تحت الشريط السفليّ. */
const SLIM = 28;
/** ما يحتاجه ظلُّ البطاقة حولها */
const SHADE = 24;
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
  if (tone === 'ink') return { stops: [ui.c.ink, ui.c.inkDeep, ui.c.inkDeep], text: '#FFFFFF', pillBg: ui.c.brand, pillText: ui.c.onBrand };
  if (tone === 'orange' && ui.women) return { stops: ['#B5478A', '#9C2C6E', '#741B50'], text: '#FFFFFF', pillBg: INK, pillText: '#FFFFFF' };
  if (tone === 'orange') return { stops: ['#FF8A50', '#F05A28', '#D9440F'], text: INK, pillBg: INK, pillText: '#FFFFFF' };
  return { stops: ['#FFFFFF', '#FFFFFF', ui.women ? '#F7D3E6' : '#FFD3BF'], text: INK, pillBg: INK, pillText: '#FFFFFF' };
}

/** **الصورةُ تُجلب مرّةً للجلسة** — البطاقةُ تُركَّب من جديد كلّما دار دورُها، ونسختُها الخلفيّةُ تقرأ الصورةَ نفسَها */
const images = new Map<string, Promise<string | null>>();

/** **أوّلُ البطاقات على الهاتف** (أمرُ الجودة ٢٩/١٢): كانت تُرسم نصّاً ثمّ تنقلب صورةً في كلِّ فتح. تُرسم المحفوظةُ فوراً، والواصلةُ تحلّ
 *  محلَّها إن بدّلها المشرف. ثلاثٌ وحدَها — ما بعدها يصل قبل دوره */
const KEPT = 'taxo.ad-images';
const KEEP = 3;
const KEEP_MAX = 400_000;

function keptImages(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

let kept: Record<string, string> | null = null;
const keptImage = (id: string): string | null => (kept ??= keptImages())[id] ?? null;

function keepImages(ids: string[]): void {
  void Promise.all(ids.slice(0, KEEP).map(async (id) => [id, (await images.get(id)) ?? null] as const)).then((rows) => {
    const next: Record<string, string> = {};
    for (const [id, uri] of rows) {
      const value = uri ?? keptImage(id);
      if (value !== null && value.length <= KEEP_MAX) next[id] = value;
    }
    if (JSON.stringify(next) === JSON.stringify(kept ?? {})) return;
    kept = next;
    try {
      localStorage.setItem(KEPT, JSON.stringify(next));
    } catch {
      // لا مخزن — تُجلب كما كانت
    }
  });
}

function readImage(bannerId: string, loadImage: BannerImageLoader): Promise<string | null> {
  const known = images.get(bannerId);
  if (known !== undefined) return known;
  const job = loadImage(bannerId)
    .then(
      (blob) =>
        new Promise<string | null>((done) => {
          const reader = new FileReader();
          reader.onloadend = () => done(typeof reader.result === 'string' ? reader.result : null);
          reader.readAsDataURL(blob);
        }),
    )
    .catch(() => null)
    .then((uri) => {
      // لم تصل ⇐ تُطلب ثانيةً حين تعود البطاقة
      if (uri === null) images.delete(bannerId);
      return uri;
    });
  images.set(bannerId, job);
  return job;
}

/** صورةُ الإعلان من الخادم — **الفشلُ هو الحالُ العاديّة لا عطب**: أكثرُ اللافتات بلا صورة */
function useBannerImage(bannerId: string, loadImage: BannerImageLoader): string | null {
  const [uri, setUri] = useState<string | null>(() => keptImage(bannerId));
  useEffect(() => {
    let cancelled = false;
    setUri(keptImage(bannerId));
    void readImage(bannerId, loadImage).then((found) => {
      if (!cancelled && found !== null) setUri(found);
    });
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
  /** ترتيبُها المستمرُّ في الرزمة — موضعُها `place − pos` */
  place: number;
  /** الأماميّةُ الآن: وحدَها تُلمس */
  front: boolean;
  /** النسخةُ التي تدخل خلف المجموعة */
  under: boolean;
  index: number;
  count: number;
  width: number;
  height: number;
  pos: Animated.Value;
  /** الجهةُ التي تخرج إليها: 1 يميناً و-1 يساراً */
  side: Animated.Value;
  onPress: () => void;
}

/** مواضعُ البطاقة بحسب بعدها عن الأماميّة: من 3 (مخفيّةٌ في آخر المجموعة) إلى 0 (الأماميّة)، ثمّ إلى الجانب (-0.5)، ثمّ خلف المجموعة (-1) */
const STOPS = [-1, -0.86, -0.72, -0.58, -0.5, -0.42, -0.3, 0, 1, 2, 3];

function DeckCard({ banner, loadImage, tone, place, front, under, index, count, width, height, pos, side, onPress }: FaceProps) {
  const ui = useUi();
  const paint = usePaint(tone);
  const image = useBannerImage(banner.id, loadImage);
  // صورةٌ بنسبة الإطار (2.69 بفرقٍ ضئيل) تملؤه تماماً — `contain` كان يترك خطّاً رفيعاً من لون البطاقة على حافّتيها (هواوي، 2260)؛
  // وصورةٌ بنسبةٍ أخرى تبقى كاملةً بلا قصّ
  const [fits, setFits] = useState(true);

  // كلُّ ما يُرى منها دالّةٌ في موضعها وحدَه — يُبنى مرّةً لكلِّ بطاقة، ويحرّكه الهاتف
  const look = useMemo(() => {
    const at = Animated.subtract(place, pos);
    const by = (values: number[]) => at.interpolate({ inputRange: STOPS, outputRange: values, extrapolate: 'clamp' });
    const far = width * REACH;
    // أوّلُ الطريق على قدر الإصبع تماماً، وتلين عند أقصاه، ثمّ تعود خلف المجموعة
    const out = by([0, far * 0.13, far * 0.5, far * 0.9, far, far * 0.84, far * 0.6, 0, 0, 0, 0]);
    const lean = by([0, 0.12, 0.45, 0.85, 1, 0.9, 0.66, 0, 0, 0, 0]);
    return {
      opacity: at.interpolate(
        under
          ? { inputRange: [-1, -0.94, -0.5, -0.499], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }
          : { inputRange: [-0.501, -0.5, 2, 3], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' },
      ),
      dim: by([0.26, 0.24, 0.18, 0.1, 0.05, 0.03, 0, 0, 0.1, 0.2, 0.3]),
      body: at.interpolate({ inputRange: [-1, 0, 0.35, 0.9], outputRange: [1, 1, 1, 0], extrapolate: 'clamp' }),
      transform: [
        { perspective: 1100 },
        { translateX: Animated.multiply(side, out) },
        { translateY: by([18, 12, 4, -5, -8, -8, -6, 0, 9, 18, 24]) },
        { rotateZ: Animated.multiply(side, lean).interpolate({ inputRange: [-1, 1], outputRange: ['-5deg', '5deg'] }) },
        { rotateY: Animated.multiply(side, lean).interpolate({ inputRange: [-1, 1], outputRange: ['16deg', '-16deg'] }) },
        { scale: by([0.84, 0.86, 0.89, 0.93, 0.95, 0.965, 0.98, 1, 0.935, 0.87, 0.82]) },
      ],
    };
  }, [place, pos, side, under, width]);

  const opens = banner.link_kind !== 'none' && banner.link !== null;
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
      pointerEvents={front && !under ? 'auto' : 'none'}
      accessibilityElementsHidden={!front || under}
      importantForAccessibility={front && !under ? 'auto' : 'no-hide-descendants'}
      style={[styles.cardWrap, { height, opacity: look.opacity, transform: look.transform }]}
    >
      <Press
        testID={front && !under ? 'home-ad-front' : undefined}
        onPress={onPress}
        label={banner.body ? `${banner.title}، ${banner.body}` : banner.title}
        style={{ height }}
      >
        {/* الأرضُ وظلُّها — الهامشُ حولها كي لا يُقصّ الظلُّ في نسيجها */}
        <View pointerEvents="none" renderToHardwareTextureAndroid style={styles.groundRoom}>
          <View
            style={[
              styles.ground,
              {
                backgroundColor: paint.stops[1],
                experimental_backgroundImage: `linear-gradient(150deg, ${paint.stops[0]} 0%, ${paint.stops[1]} 52%, ${paint.stops[2]} 100%)`,
                borderColor: ui.scheme === 'dark' && tone === 'ink' ? ui.c.inkBorder : 'transparent',
              },
            ]}
          />
        </View>
        {/* ما خلف الأماميّة حافّةٌ لونيّةٌ فقط — نصُّها لا يُقرأ ولا يتزاحم */}
        <Animated.View renderToHardwareTextureAndroid style={[styles.cardBody, { opacity: look.body }]}>
          {image ? (
            <>
              {/* الصورةُ بنسبتها (2.69) تملأ العرضَ تماماً — `contain` يحمي صورةً بنسبةٍ أخرى من القصّ */}
              <Image
                source={{ uri: image }}
                style={styles.media}
                resizeMode={fits ? 'cover' : 'contain'}
                resizeMethod="resize"
                onLoad={(event) => {
                  // المتصفّحُ يسلّم الصورةَ نفسَها لا مقاسَها
                  const native = event.nativeEvent as { source?: { width: number; height: number }; target?: { naturalWidth?: number; naturalHeight?: number } };
                  const wide = native.source?.width ?? native.target?.naturalWidth ?? 0;
                  const tall = native.source?.height ?? native.target?.naturalHeight ?? 0;
                  if (tall > 0) setFits(Math.abs(wide / tall / MEDIA_RATIO - 1) < 0.04);
                }}
                accessibilityIgnoresInvertColors
              />
              <View style={styles.slim}>
                {where}
                {/* **بلا العنوان**: الصورةُ تقوله أصلاً فكان يُقرأ مرّتين («رأيك بهمّنا» — الأمرُ الثاني عشر، ٢). ويبقى لقارئ الشاشة في اسم البطاقة */}
                <View style={styles.slimTitle} />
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
                      back={tone === 'ink' ? ui.c.brand : INK}
                      front={tone === 'light' ? (ui.women ? '#9C2C6E' : '#F05A28') : '#FFFFFF'}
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
        {/* العمق: ما ابتعد يعتم قليلاً */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: look.dim }]} />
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
  const ui = useUi();
  /** ترتيبُ الأماميّة **بلا سقفٍ ولا رجوعٍ إلى الصفر** — والإعلانُ باقي قسمته على العدد */
  const [turn, setTurn] = useState(0);
  const [calm, setCalm] = useState(false);
  const [held, setHeld] = useState(false);
  const pos = useRef(new Animated.Value(0)).current;
  const side = useRef(new Animated.Value(1)).current;
  const count = banners.length;
  const front = banners.slice(0, KEEP).map((row) => row.id).join(' ');
  // بعد أن تُطلب صورُ الأماميّات — فالوعدُ موجودٌ حين يُقرأ
  useEffect(() => {
    if (front === '') return undefined;
    const timer = setTimeout(() => {
      const ids = front.split(' ');
      for (const id of ids) void readImage(id, loadImage);
      keepImages(ids);
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [front]);
  const height = adDeckHeight(width) - PEEK;
  const forward = ui.direction === 'rtl' ? 1 : -1;

  // ما يقرؤه الإصبعُ والمؤقّتُ لحظتَه — المستجيبُ يُبنى مرّةً واحدة
  const now = useRef({ turn, count, width, forward, calm });
  now.current = { turn, count, width, forward, calm };
  /** موضعُ الرزمة حين أمسكها الإصبع */
  const from = useRef(0);

  /** إلى ترتيبٍ: يُثبَّت الدورُ فوراً (تُركَّب من تلزم وهي مخفيّة) ثمّ تصل الحركة */
  const goTo = (target: number, duration: number) => {
    setTurn(target);
    if (now.current.calm) {
      pos.setValue(target);
      return;
    }
    Animated.timing(pos, { toValue: target, duration, easing: Easing.bezier(0.33, 0, 0.18, 1), useNativeDriver: true }).start();
  };
  const next = () => {
    side.setValue(now.current.forward);
    goTo(now.current.turn + 1, FLIP_MS);
  };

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
    if (!active || calm || held || count < 2) return undefined;
    const timer = setInterval(next, ROTATE_MS);
    return () => clearInterval(timer);
    // `next` تقرأ حالَها من `now`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, calm, count, held]);

  // ——— الإصبع: يوقف الدورانَ ما دام على الرزمة، وبعد رفعه ببضع ثوانٍ
  const release = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hold = () => {
    if (release.current !== null) clearTimeout(release.current);
    release.current = null;
    setHeld(true);
  };
  const letGo = () => {
    if (release.current !== null) clearTimeout(release.current);
    release.current = setTimeout(() => setHeld(false), HOLD_MS);
  };
  useEffect(
    () => () => {
      if (release.current !== null) clearTimeout(release.current);
    },
    [],
  );

  const pan = useRef(
    PanResponder.create({
      // **أفقيٌّ بيّن** وإلا فالحركةُ لتمرير الصفحة
      onMoveShouldSetPanResponderCapture: (_event, move) => now.current.count > 1 && Math.abs(move.dx) > 9 && Math.abs(move.dx) > Math.abs(move.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        // أُمسكت وهي تتحرّك ⇐ تُكمل من حيث هي
        from.current = now.current.turn;
        pos.stopAnimation((value) => {
          from.current = value;
        });
      },
      onPanResponderMove: (_event, move) => {
        // الخارجةُ والعائدةُ كلتاهما إلى جهة الإصبع
        if (Math.abs(from.current - Math.round(from.current)) < 0.02) side.setValue(move.dx < 0 ? -1 : 1);
        pos.setValue(from.current + along(move.dx));
      },
      onPanResponderRelease: (_event, move) => finish(move.dx, move.vx),
      onPanResponderTerminate: () => finish(0, 0),
    }),
  ).current;

  /** إزاحةُ الإصبع بلغة الرزمة: نصفُ الدور هو أقصى الجانب، فالبطاقةُ تحت الإصبع تماماً */
  function along(dx: number) {
    const { width: wide, forward: ahead } = now.current;
    return Math.max(-0.5, Math.min(0.5, (dx * ahead) / (2 * wide * REACH)));
  }

  function finish(dx: number, speed: number) {
    const { width: wide, forward: ahead } = now.current;
    const turned = Math.abs(dx) > wide * TURN_AT || (Math.abs(speed) > TURN_SPEED && Math.sign(speed) === Math.sign(dx) && Math.abs(dx) > 16);
    const home = Math.round(from.current);
    letGo();
    goTo(turned ? home + (dx * ahead > 0 ? 1 : -1) : home, turned ? FINISH_MS : 300);
  }

  if (count === 0) return null;

  const face = (place: number, under: boolean) => {
    // عددُ الإعلانات قد ينقص (أطفأ المشرفُ واحداً) ⇒ الباقي يقع دائماً على موجود
    const i = ((place % count) + count) % count;
    const banner = banners[i];
    return (
      <DeckCard
        key={`${under ? 'u' : 't'}${place}`}
        banner={banner}
        loadImage={loadImage}
        tone={TONES[i % TONES.length]}
        place={place}
        front={place === turn}
        under={under}
        index={i}
        count={count}
        width={width}
        height={height}
        pos={pos}
        side={side}
        onPress={() => {
          const opens = banner.link_kind !== 'none' && banner.link !== null;
          if (opens) onOpen(banner);
          else if (count > 1) next();
        }}
      />
    );
  };

  return (
    <View style={{ height: height + PEEK }} testID="home-ads" onTouchStart={hold} onTouchEnd={letGo} onTouchCancel={letGo} {...pan.panHandlers}>
      {/* ترتيبُ الرسم من الخلف إلى الأمام: ما يدخل خلف المجموعة، ثمّ الأبعدُ فالأقرب */}
      {count > 1 ? [face(turn - 1, true), face(turn, true)] : null}
      {count > 1 ? [...MOUNTED].reverse().map((ahead) => face(turn + ahead, false)) : face(turn, false)}
    </View>
  );
}

const styles = StyleSheet.create({
  // ظلٌّ مرسومٌ لا `elevation`: الارتفاعُ في أندرويد يغلب ترتيبَ الرسم فتطفو الخلفيّةُ فوق الأماميّة
  cardWrap: { position: 'absolute', left: 0, right: 0, top: 0, borderRadius: radius.card, transformOrigin: 'bottom' },
  dim: { backgroundColor: '#000000', borderRadius: radius.card },
  groundRoom: { position: 'absolute', left: -SHADE, right: -SHADE, top: -SHADE, bottom: -SHADE, padding: SHADE },
  ground: { flex: 1, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, boxShadow: '0px 6px 16px rgba(20, 22, 26, 0.16)' },
  cardBody: { flex: 1, borderRadius: radius.card, overflow: 'hidden' },
  media: { flex: 1, width: '100%' },
  textRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 18, paddingTop: space.lg },
  textCol: { flex: 1, minWidth: 0, gap: space.xs },
  art: { width: 104, alignItems: 'center', justifyContent: 'center' },
  headline: { fontFamily: fonts.brand, fontSize: 30, lineHeight: 40 },
  strip: { height: STRIP, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  stripTitle: { flex: 1, minWidth: 0 },
  slim: { height: SLIM, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  slimTitle: { flex: 1, minWidth: 0 },
  dashes: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dash: { height: 4, borderRadius: 2 },
  counter: { fontFamily: fonts.num, fontSize: 11, lineHeight: 16 },
  cta: { height: 32, paddingHorizontal: space.xl, borderRadius: 16, alignItems: 'center', justifyContent: 'center', maxWidth: 150 },
  ctaText: { fontFamily: fonts.bold },
});
