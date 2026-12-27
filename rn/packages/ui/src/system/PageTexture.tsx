// **نقشُ الصفحة** — أيقوناتُ TAXO الشفّافة على خلفيّة كلِّ شاشةٍ سادة (أمرُ المالك ٢٥/١٢ الرابع، البند ٤: اختار «الأوضح قليلاً»).
//
// **أين يُرسم**: على **أرض الصفحة وحدَها** — تحت كلِّ شيء. فلا يظهر فوق الخرائط (تغطّي أرضَها)، ولا داخل البطاقات والقوائم والأوراق
// (أسطحٌ مصمتة فوقه)، ولا فوق الرأس البرتقاليّ والشريط. والنصُّ المكتوبُ على الأرض مباشرةً يبقى مقروءاً: الشفافيّةُ دون عُشر.
//
// **كيف يعمل بلا مسّ كلِّ شاشة**: `ui.c.bg` (خلفيّةُ الصفحة) صار **شفّافاً** في `theme.tsx`، فجذرُ كلِّ شاشةٍ يكشف ما تحته؛ والذي تحته
// `PageGround` واحدٌ عند جذر التطبيق، وآخرُ لكلِّ شاشةٍ تُفتح فوق غيرها (طبقاتُ `Shell`). ومن أراد لونَ الأرض **مصمتاً**
// (تذييلٌ ثابت، حدٌّ بلون الخلفيّة) يأخذ `ui.c.ground`.
//
// **ولا يبطئ الهاتف ولا يأكل ذاكرتَه**: بلاطةٌ واحدةٌ صغيرة (264 نقطة، ‎@1x/‎@2x/‎@3x) تُفكّ **مرّةً** وتُعرض في بضع خاناتٍ متجاورة تملأ
// الشاشة — لا رسمَ متّجهاتٍ ولا عنصرَ لكلِّ أيقونة. **ولا `resizeMode="repeat"`**: على أندرويد يصنع صورةً بحجم الشاشة كلِّها في الذاكرة
// (نحو ١٠ ميغابايت على S21) بدل بلاطةٍ واحدة. والشفافيّةُ على كلِّ خانةٍ لا على الحاوية — شفافيّةُ الحاوية ترسم الشاشةَ مرّتين.
// والبلاطةُ بيضاءُ على شفّاف، فلونُها من `tintColor`: حبرٌ نهاراً وأبيضُ ليلاً.
// مصدرُها ومولِّدُها: `design/rn-header-pattern-nashmi-2026-12-25/` (`pattern-white.svg` و`tools/mktile.mjs`).

import { type ReactNode, useMemo } from 'react';
import { Image, type ImageRequireSource, type StyleProp, StyleSheet, View, type ViewProps, type ViewStyle, useWindowDimensions } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePageKeyboard } from './keyboard';
import { useUi } from './theme';

/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const TILE: ImageRequireSource = require('../../assets/pattern/page-tile.png');

/** ضلعُ البلاطة بالنقاط — كما في اللوحة */
const TILE_SIZE = 264;

/** شفافيّةُ «الأوضح قليلاً» كما في اللوحة المعتمدة (`.p2`) */
const OPACITY = { light: 0.095, dark: 0.09 } as const;

/** طبقةُ النقش وحدَها — أوّلُ ابنٍ في حاويةٍ لها لونُ الأرض. لا تلتقط لمسةً ولا يقرؤها قارئُ الشاشة. */
export function PageTexture() {
  const ui = useUi();
  const window = useWindowDimensions();
  // خانةٌ زائدةٌ في كلِّ اتّجاه: الحاويةُ قد تمتدّ تحت شريطَي النظام فتزيد على قياس النافذة
  const columns = Math.ceil(window.width / TILE_SIZE) + 1;
  const rows = Math.ceil(window.height / TILE_SIZE) + 1;
  const cells = useMemo(
    () => Array.from({ length: columns * rows }, (_, index) => ({ left: (index % columns) * TILE_SIZE, top: Math.floor(index / columns) * TILE_SIZE })),
    [columns, rows],
  );
  const paint = { tintColor: ui.scheme === 'dark' ? '#FFFFFF' : ui.c.text, opacity: OPACITY[ui.scheme] };
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.clip]} testID="page-texture">
      {cells.map((cell) => (
        <Image key={`${cell.left}:${cell.top}`} source={TILE} fadeDuration={0} accessible={false} style={[styles.tile, cell, paint]} />
      ))}
    </View>
  );
}

interface GroundProps extends Omit<ViewProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** أرضُ الصفحة: لونُها المصمتُ والنقشُ فوقه، وما بداخلها فوقهما. */
export function PageGround({ style, children, ...rest }: GroundProps) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const keyboard = usePageKeyboard();
  return (
    <View {...rest} style={[style, { backgroundColor: ui.c.ground }]}>
      <PageTexture />
      {/* مكانُ لوحة المفاتيح يُترك هنا مرّةً للشاشات كلِّها (`keyboard.ts`) */}
      <View style={[styles.room, keyboard > 0 ? { marginBottom: keyboard + insets.bottom } : null]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  room: { flex: 1 },
  tile: { position: 'absolute', width: TILE_SIZE, height: TILE_SIZE },
});
