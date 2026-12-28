// **علامةُ TAXO** كما في لوحة ج (`.logo`): الحرفان بخطّ الهويّة، و«X» التقاطع — شريطان مدوَّران متصالبان، الخلفيُّ بالحبر والأماميُّ أبيض.
// تُكتب من اليسار دائماً (اسمٌ لاتينيّ)، وتُقرأ لقارئ الشاشة «TAXO».

import { type ComponentRef, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { fonts } from '@taxo/core';

import { openingTarget } from './opening-target';
import { Txt } from './primitives';
import { useUi } from './theme';

interface WordmarkProps {
  size?: number;
  /** لونُ الحرفَين — الافتراضيُّ نصُّ الرأس البرتقاليّ */
  color?: string;
  /** شريطا «X»: الخلفيُّ والأماميّ — يُبدَّلان حيث الأرضُ ليست برتقاليّة (بطاقةٌ حبريّة أو بيضاء) */
  back?: string;
  front?: string;
}

export function Wordmark({ size = 19, color, back, front = '#FFFFFF' }: WordmarkProps) {
  const ui = useUi();
  const ink = color ?? ui.c.onHeader;
  const style = { fontFamily: fonts.brand, fontSize: size, lineHeight: size * 1.5, letterSpacing: 0.5 } as const;
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="TAXO">
      <Txt color={ink} style={style}>
        TA
      </Txt>
      <Svg viewBox="0 0 20 18" width={size * 1.1} height={size}>
        <Rect x={7.6} y={-1.5} width={4.8} height={21} rx={2.4} transform="rotate(40 10 9)" fill={back ?? ui.c.headerInk} />
        <Rect x={7.6} y={-1.5} width={4.8} height={21} rx={2.4} transform="rotate(-40 10 9)" fill={front} />
      </Svg>
      <Txt color={ink} style={style}>
        O
      </Txt>
    </View>
  );
}

/** **علامةُ رأس الرئيسيّة** — هي نفسُها، ويُقاس موضعُها لتهبط الافتتاحيّةُ عليه */
export function HomeMark() {
  const box = useRef<ComponentRef<typeof View>>(null);
  return (
    <View
      ref={box}
      collapsable={false}
      onLayout={() =>
        box.current?.measureInWindow((x, y, w, h) => {
          if (w > 0) openingTarget.mark = { x, y, w, h };
        })
      }
    >
      <Wordmark />
    </View>
  );
}

const styles = StyleSheet.create({
  // اسمٌ لاتينيّ: ترتيبُه ثابتٌ في اللغتَين
  row: { flexDirection: 'row', alignItems: 'center', gap: 1, direction: 'ltr' },
});
