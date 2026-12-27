// **منصّةُ اللون ومربّعُه** — من لوحة «كتالوج ألوان المركبة» المعتمدة (٢٧/١٢): سيّارةُ TAXO على أرضٍ مضاءةٍ من أعلاها، ومربّعُ طلاءٍ بلمعته.

import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { fonts } from '@taxo/core';

import { Txt } from './primitives';
import type { Paint } from './paints';
import { useUi } from './theme';

const GROUND = { light: ['#FBFCFD', '#DEE2E9', '#C9CED8'], dark: ['#4A515E', '#2B303A', '#1E2229'] } as const;
const EDGE = { light: 'rgba(20,22,26,0.18)', dark: 'rgba(255,255,255,0.2)' } as const;

/** مربّعُ الطلاء — لمعةٌ من أعلى الزاوية وظلٌّ في مقابلها. والمختارُ بحلقةٍ حوله */
export function PaintChip({ hex, size = 42, selected = false }: { hex: string; size?: number; selected?: boolean }) {
  const ui = useUi();
  const round = Math.round(size / 3);
  const gap = 3;
  const line = 2.5;
  const box = size + (gap + line) * 2;
  return (
    <View
      style={{
        width: box,
        height: box,
        borderRadius: round + gap + line,
        borderWidth: line,
        borderColor: selected ? ui.c.accent : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: size, height: size, borderRadius: round, overflow: 'hidden', backgroundColor: hex }}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Defs>
            <LinearGradient id="paint-gloss" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.34" />
              <Stop offset="0.42" stopColor="#FFFFFF" stopOpacity="0" />
              <Stop offset="0.43" stopColor="#000000" stopOpacity="0" />
              <Stop offset="1" stopColor="#000000" stopOpacity="0.2" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="42" height="42" fill="url(#paint-gloss)" />
        </Svg>
        <View style={[StyleSheet.absoluteFill, { borderRadius: round, borderWidth: 1, borderColor: EDGE[ui.scheme] }]} />
      </View>
    </View>
  );
}

/** المنصّة: السيّارةُ بطلائها واسمُ اللون تحتها */
export function PaintStage({ paint, name, testID }: { paint: Paint; name: string; testID?: string }) {
  const ui = useUi();
  const [top, mid, low] = GROUND[ui.scheme];
  return (
    <View style={styles.stage} testID={testID}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="paint-ground" cx="50" cy="8" rx="120" ry="90" fx="50" fy="8" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={top} />
            <Stop offset="0.62" stopColor={mid} />
            <Stop offset="1" stopColor={low} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#paint-ground)" />
      </Svg>
      <Image source={paint.car} style={styles.car} resizeMode="contain" fadeDuration={0} accessibilityLabel={name} />
      <View style={styles.caption}>
        <PaintChip hex={paint.hex} size={20} />
        <Txt v="title" color={ui.c.text} style={styles.name} testID={testID ? `${testID}-name` : undefined} accessibilityLiveRegion="polite">
          {name}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: 212, borderRadius: 26, overflow: 'hidden' },
  car: { position: 'absolute', top: 4, start: 10, end: 10, height: 158, width: undefined },
  caption: { position: 'absolute', bottom: 10, start: 12, end: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 32 },
});
