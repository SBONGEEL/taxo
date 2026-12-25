// **نقشُ الصفحة** — أيقوناتُ TAXO الشفّافة على خلفيّة كلِّ شاشةٍ سادة (أمرُ المالك ٢٥/١٢ الرابع، البند ٤: اختار «الأوضح قليلاً»).
//
// **أين يُرسم**: على **أرض الصفحة وحدَها** — تحت كلِّ شيء. فلا يظهر فوق الخرائط (تغطّي أرضَها)، ولا داخل البطاقات والقوائم والأوراق
// (أسطحٌ مصمتة فوقه)، ولا فوق الرأس البرتقاليّ والشريط. والنصُّ المكتوبُ على الأرض مباشرةً يبقى مقروءاً: الشفافيّةُ دون عُشر.
//
// **كيف يعمل بلا مسّ كلِّ شاشة**: `ui.c.bg` (خلفيّةُ الصفحة) صار **شفّافاً** في `theme.tsx`، فجذرُ كلِّ شاشةٍ يكشف ما تحته؛ والذي تحته
// `PageGround` واحدٌ عند جذر التطبيق، وآخرُ لكلِّ شاشةٍ تُفتح فوق غيرها (طبقاتُ `Shell`). ومن أراد لونَ الأرض **مصمتاً**
// (تذييلٌ ثابت، حدٌّ بلون الخلفيّة) يأخذ `ui.c.ground`.
//
// **ولا يبطئ الهاتف**: صورةٌ واحدةٌ صغيرة (بلاطةُ 264 نقطة، ‎@1x/‎@2x/‎@3x) يكرّرها النظامُ نفسُه — لا رسمَ متّجهاتٍ ولا عناصرَ بعدد
// الأيقونات. والبلاطةُ بيضاءُ على شفّاف، فلونُها من `tintColor`: حبرٌ نهاراً وأبيضُ ليلاً.
// مصدرُها ومولِّدُها: `design/rn-header-pattern-nashmi-2026-12-25/` (`pattern-white.svg` و`tools/mktile.mjs`).

import type { ReactNode } from 'react';
import { Image, type ImageRequireSource, type StyleProp, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { useUi } from './theme';

/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const TILE: ImageRequireSource = require('../../assets/pattern/page-tile.png');

/** شفافيّةُ «الأوضح قليلاً» كما في اللوحة المعتمدة (`.p2`) */
const OPACITY = { light: 0.095, dark: 0.09 } as const;

/** طبقةُ النقش وحدَها — أوّلُ ابنٍ في حاويةٍ لها لونُ الأرض. لا تلتقط لمسةً ولا يقرؤها قارئُ الشاشة. */
export function PageTexture() {
  const ui = useUi();
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} testID="page-texture">
      <Image
        source={TILE}
        resizeMode="repeat"
        fadeDuration={0}
        accessible={false}
        style={[styles.tile, { tintColor: ui.scheme === 'dark' ? '#FFFFFF' : ui.c.text, opacity: OPACITY[ui.scheme] }]}
      />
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
  return (
    <View {...rest} style={[style, { backgroundColor: ui.c.ground }]}>
      <PageTexture />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: '100%', height: '100%' },
});
