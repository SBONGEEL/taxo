// **نظامُ التصميم — الرموز** (أمرُ المالك ٢٤/١٢ البند ٤: «النسخةُ ج المعتمدة أساسُ كلِّ الشاشات، بنظامٍ واحدٍ للألوان والخطوط
// والمسافات والأيقونات والحركة، فاتحٍ وداكن»).
//
// **المصدرُ واحد**: القيمُ منقولةٌ من لوحة ج المعتمدة (`design/rn-home-direction-2026-12-23/canvas-7/project/{Rider,Captain}-V3.dc.html`)
// — أسماءُ اللوحة بين قوسَين عند كلِّ رمز. **ولا لونَ ولا قياسَ يُكتب في شاشة**: الشاشةُ تأخذ من هنا، فما يتغيّر هنا يتغيّر فيها كلِّها.
// وإصلاحاتُ ج السبعة في القيم نفسِها: برتقاليُّ الرأس ليلاً أخفتُ (`headerDark`)، والنصُّ البرتقاليُّ على الأبيض أغمق (`accentText`)،
// والنصُّ فوق البرتقاليّ داكنٌ في الوضعَين (`onAccent`).

export type Scheme = 'light' | 'dark';

export interface Colors {
  /** خلفيّةُ الصفحة (`--bg`) */
  bg: string;
  /** سطحُ البطاقة (`--sf`) */
  surface: string;
  /** سطحٌ غائر: حقول، شرائح، هياكلُ التحميل (`--sk`) */
  sunken: string;
  /** خطٌّ فاصل وحدود (`--ln`) */
  line: string;
  /** النصُّ الأساسيّ (`--tx`) */
  text: string;
  /** النصُّ الثانويّ (`--mu`) */
  muted: string;
  /** البرتقاليّ (`--ac`) — أسطحٌ وأزرار */
  accent: string;
  /** برتقاليٌّ يُقرأ نصّاً على السطح (`--act`) — روابطُ وأرقامٌ مبرَزة */
  accentText: string;
  /** النصُّ فوق البرتقاليّ — **داكنٌ في الوضعَين** */
  onAccent: string;
  /** **لونُ العلامة على الأسطح الكبيرة** — `#F05A28` في الوضعَين، **والبرقوقُ في الوضع النسائيّ** — وما يُكتب فوقه */
  brand: string;
  onBrand: string;
  /** هالةٌ خافتةٌ بلون العلامة (رادار، دائرةُ أيقونة، ظلُّ القرص) */
  brandSoft: string;
  brandGlow: string;
  /** لونُ العلامة **نصّاً على الزرّ والبطاقة الداكنين** — ظاهرٌ وخافت */
  inkAccent: string;
  inkAccentSoft: string;
  /** الزرُّ الداكن: أعلاه وأسفله وحدُّه (`--k1` `--k2` `--kb`) */
  ink: string;
  inkDeep: string;
  inkBorder: string;
  /** النصُّ فوق الزرّ الداكن */
  onInk: string;
  /** سطحٌ زجاجيٌّ فوق الخريطة (`--gl`) */
  glass: string;
  /** ستارٌ يغطّي الشاشة تحت لوحٍ منبثق (`--mve`) */
  veil: string;
  /** الرأسُ البرتقاليّ: ثلاثُ محطّات التدرّج — **أخفتُ ليلاً** */
  header: readonly [string, string, string];
  /** شريحةٌ فوق الرأس البرتقاليّ */
  headerChip: string;
  /** النصُّ فوق الرأس (`--ink`): حبرٌ على البرتقاليّ نهاراً، **وفاتحٌ على الجمر ليلاً** — الحبرُ لا يُقرأ على الجمر (قرارُ اللوحة الثامن) */
  onHeader: string;
  /** قرصُ صاحب الحساب وشارةُ الوصول فوق الرأس (`.hib.usr` `.heta`) */
  headerInk: string;
  /** «متّصل» — أخضرُ اللوحة، يُرى من نظرة */
  online: string;
  onOnline: string;
  /** نجاحٌ وخطرٌ وتنبيه: اللونُ نصّاً وخلفيّتُه الخافتة — قيمُ التطبيق الحاليّ المقيسةُ التباين (`taxo2/tokens.css`) */
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  onDanger: string;
  warning: string;
  warningSoft: string;
}

/** الداكنُ الثابت للنصّ فوق البرتقاليّ (`--ink`) */
export const INK = '#14161A';

export const colors: Record<Scheme, Colors> = {
  light: {
    bg: '#EEF0F4',
    surface: '#FFFFFF',
    sunken: '#E6E9EF',
    line: '#DDE1E8',
    text: '#14161A',
    muted: '#5B616B',
    accent: '#F05A28',
    accentText: '#B8400F',
    onAccent: INK,
    brand: '#F05A28',
    onBrand: INK,
    brandSoft: 'rgba(240,90,40,0.16)',
    brandGlow: 'rgba(240,90,40,0.5)',
    inkAccent: '#FF7A45',
    inkAccentSoft: '#FFB48F',
    ink: '#20232A',
    inkDeep: '#0C0D10',
    inkBorder: 'transparent',
    onInk: '#FFFFFF',
    glass: 'rgba(255,255,255,0.92)',
    veil: 'rgba(238,240,244,0.94)',
    header: ['#FF9A5C', '#F05A28', '#D9440F'],
    headerChip: 'rgba(20,22,26,0.14)',
    onHeader: INK,
    headerInk: INK,
    online: '#1E9E63',
    onOnline: '#FFFFFF',
    success: '#186F4A',
    successSoft: '#DCEEE4',
    danger: '#AD2C23',
    dangerSoft: '#F8E1DE',
    onDanger: '#FFFFFF',
    warning: '#8A5700',
    warningSoft: '#F4F1EA',
  },
  dark: {
    bg: '#090A0C',
    surface: '#181B21',
    sunken: '#252A33',
    line: '#2A2E37',
    text: '#F3F4F6',
    muted: '#A4ABB6',
    accent: '#FF6A33',
    accentText: '#FF8A5C',
    onAccent: INK,
    brand: '#F05A28',
    onBrand: INK,
    brandSoft: 'rgba(240,90,40,0.16)',
    brandGlow: 'rgba(240,90,40,0.5)',
    inkAccent: '#FF7A45',
    inkAccentSoft: '#FFB48F',
    ink: '#262A33',
    inkDeep: '#15171C',
    inkBorder: 'rgba(255,255,255,0.09)',
    onInk: '#FFFFFF',
    glass: 'rgba(24,27,33,0.92)',
    veil: 'rgba(13,15,19,0.92)',
    header: ['#A8461A', '#84300F', '#521C07'],
    headerChip: 'rgba(0,0,0,0.28)',
    onHeader: '#FFF3EA',
    headerInk: '#0E0F12',
    online: '#2BD07F',
    onOnline: INK,
    success: '#57D095',
    successSoft: '#1F3A2C',
    danger: '#FF7468',
    dangerSoft: '#2C1615',
    onDanger: '#0E1013',
    warning: '#EAB452',
    warningSoft: '#3A3019',
  },
};

/**
 * **الوضعُ النسائيّ** — ما يتبدّل من اللوحة وحدَه، والباقي كما هو (`html.pink` في `taxo2/tokens.css`: البرقوقُ `#9C2C6E` نهاراً و`#F08CC0`
 * ليلاً، وما فوقه أبيضُ نهاراً وإسفلتٌ ليلاً — القيمُ المعتمدةُ نفسُها). **والسطوحُ والنصُّ والنجاحُ والخطرُ لا تُصبغ**: اللونُ للعلامة والفعل.
 */
export const womenColors: Record<Scheme, Partial<Colors>> = {
  light: {
    accent: '#9C2C6E',
    accentText: '#9C2C6E',
    onAccent: '#FFFFFF',
    brand: '#9C2C6E',
    onBrand: '#FFFFFF',
    brandSoft: 'rgba(156,44,110,0.14)',
    brandGlow: 'rgba(156,44,110,0.5)',
    inkAccent: '#F08CC0',
    inkAccentSoft: '#F5B8D9',
    header: ['#B5478A', '#9C2C6E', '#741B50'],
    headerChip: 'rgba(20,22,26,0.24)',
    onHeader: '#FFFFFF',
  },
  dark: {
    accent: '#F08CC0',
    accentText: '#F08CC0',
    onAccent: '#0E1013',
    brand: '#F08CC0',
    onBrand: '#0E1013',
    brandSoft: 'rgba(240,140,192,0.16)',
    brandGlow: 'rgba(240,140,192,0.5)',
    inkAccent: '#F08CC0',
    inkAccentSoft: '#F5B8D9',
    header: ['#7D2C5C', '#5C1D43', '#360F27'],
    onHeader: '#FFECF6',
  },
};

/** المسافات — سلّمٌ واحد (اللوحة: 4 6 8 10 12 14 16) */
export const space = { xs: 4, sm: 6, md: 8, lg: 12, xl: 14, xxl: 16, page: 14, section: 24 } as const;

/** الزوايا (اللوحة: شريحة 13–18، زرّ 22، بطاقة 28، رأس 40، شريطٌ سفليّ 33) */
export const radius = { chip: 16, field: 18, button: 22, card: 28, header: 40, bar: 33, pill: 999 } as const;

/** أقلُّ ارتفاعٍ لهدف لمس — يدٌ واحدة والكابتنُ يقود */
export const touch = { min: 48, button: 56, primary: 62, bar: 66 } as const;

/** الخطّان: Readex Pro للنصّ وUnbounded للأرقام والعلامة — **الاسمُ هو اسمُ الملفّ المحمَّل**، فالوزنُ عائلةٌ لا خاصّيّة */
export const fonts = {
  regular: 'ReadexPro_400Regular',
  medium: 'ReadexPro_500Medium',
  semibold: 'ReadexPro_600SemiBold',
  bold: 'ReadexPro_700Bold',
  num: 'Unbounded_600SemiBold',
  brand: 'Unbounded_800ExtraBold',
} as const;

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'caption' | 'tab' | 'numLg' | 'num';

/** سلّمُ الخطّ (اللوحة: 27 عنوانُ الرأس · 19/18 عنوان · 16.5 عنوانُ قسم · 14.5/13 نصّ · 12.5/12 تسمية · 11 حاشية · 10.5 شريط) */
export const type: Record<TextVariant, { font: keyof typeof fonts; size: number; line: number }> = {
  display: { font: 'bold', size: 27, line: 36 },
  title: { font: 'bold', size: 19, line: 27 },
  heading: { font: 'bold', size: 16.5, line: 23 },
  body: { font: 'medium', size: 14.5, line: 22 },
  bodyStrong: { font: 'bold', size: 14.5, line: 22 },
  label: { font: 'semibold', size: 12.5, line: 18 },
  caption: { font: 'medium', size: 11.5, line: 17 },
  tab: { font: 'semibold', size: 10.5, line: 14 },
  numLg: { font: 'num', size: 25, line: 32 },
  num: { font: 'num', size: 15, line: 20 },
};

/** الحركة: مُدَدٌ قليلةٌ ومنحنىً واحد (`--ez`) — **ولا حركةَ تُبطئ هاتفاً ضعيفاً**: كلُّها شفافيّةٌ وإزاحةٌ على الخيط الأصليّ */
export const motion = {
  press: 160,
  fast: 250,
  base: 300,
  slow: 550,
  /** `cubic-bezier(.2,.8,.2,1)` */
  ease: [0.2, 0.8, 0.2, 1] as const,
  /** ما ينكمش إليه الزرُّ تحت الإصبع (`.pr:active{scale:.96}`) */
  pressScale: 0.96,
} as const;

/** الارتفاع: ظلٌّ واحدٌ للبطاقة وآخرُ للعائم — أندرويد يرسم `elevation` */
export const elevation = { card: 3, raised: 8, floating: 14 } as const;

export interface Theme {
  scheme: Scheme;
  c: Colors;
}

export function themeOf(scheme: Scheme | null | undefined): Theme {
  const s: Scheme = scheme === 'dark' ? 'dark' : 'light';
  return { scheme: s, c: colors[s] };
}
