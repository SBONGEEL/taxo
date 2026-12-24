// **الأيقوناتُ — عائلتان من اللوحة المعتمدة، ولا ثالثة**:
//   · `LineIcon`: الخطّيّةُ على شبكة ٢٤ بخطٍّ ١٫٩ مستديرِ النهايات — الشريطُ السفليّ والأزرارُ والحالات (مساراتُ اللوحة ج نفسُها).
//   · `Glyph`: النمطُ C الملوَّن على شبكة ٤٨ (قرارُ المالك ١٧/١١: «معتمدة») — **منقولٌ بايتاً** من `taxo2/glyphsC.ts`، وأدوارُه
//     أصنافٌ لا ألوان (`b` البرتقاليّ · `k` الدرجةُ الثانية · `d` الداكن · `c` لونُ السطح · `g` ظلُّ الأرض) فتتبدّل في الداكن بلا نسخةٍ ثانية.

import { useMemo } from 'react';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { GLYPHS_C } from '@taxo/core';

import { useUi } from './theme';

/** مساراتُ اللوحة ج (`Rider-V3` و`Captain-V3`) بأسمائها — وما زاد عليها بالقواعد نفسِها */
const LINE = {
  rides: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V8a3 3 0 0 1 6 0v8a3 3 0 0 0 6 0V9',
  wallet: 'M4 7a2 2 0 0 1 2-2h11a1 1 0 0 1 1 1v2M4 7v10a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6a2 2 0 0 1-2-1zM16 13.5h.01',
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1v-8z',
  offers: 'M4 4h7l9 9-7 7-9-9V4zM8.5 8.5h.01',
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0',
  earnings: 'M4 19V5M4 19h16M8 16v-5M12 16V8M16 16v-3',
  level: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  /** يشير إلى «التالي» في اتّجاه القراءة — يُقلب في العربيّة */
  forward: 'M9 5l7 7-7 7',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  retry: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  offline: 'M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.2-2.6M12.8 9.1A10 10 0 0 1 19 13M12 20h.01',
  alert: 'M12 4l9 16H3L12 4zM12 10v4M12 17h.01',
  empty: 'M4 8l2-4h12l2 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8zM4 8h5a3 3 0 0 0 6 0h5',
  plus: 'M12 5v14M5 12h14',
} as const;

export type LineName = keyof typeof LINE;

interface LineProps {
  name: LineName;
  size?: number;
  color?: string;
  /** ممتلئة — زرُّ «الرئيسيّة» في الشريط */
  filled?: boolean;
}

export function LineIcon({ name, size = 22, color, filled }: LineProps) {
  const ui = useUi();
  const stroke = color ?? ui.c.text;
  const flip = name === 'forward' && ui.direction === 'rtl';
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d={LINE[name]}
        fill={filled ? stroke : 'none'}
        stroke={filled ? 'none' : stroke}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export type GlyphName = keyof typeof GLYPHS_C & string;

/** أدوارُ النمط C بقيم `taxo2/glyphs.css` (`--ixc-*`) */
function glyphRoles(dark: boolean, surface: string) {
  return {
    b: 'fill="#f05a28"',
    k: `fill="${dark ? '#8f2f10' : '#ffb595'}"`,
    d: 'fill="#b8401a"',
    c: `fill="${surface}"`,
    g: `fill="${dark ? '#000000' : '#1f2433'}" opacity="${dark ? 0.45 : 0.12}"`,
  } as const;
}

export function hasGlyph(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(GLYPHS_C, name);
}

export function Glyph({ name, size = 40 }: { name: string; size?: number }) {
  const ui = useUi();
  const xml = useMemo(() => {
    const body = GLYPHS_C[name];
    if (body === undefined) return null;
    const roles = glyphRoles(ui.scheme === 'dark', ui.c.surface);
    const painted = body.replace(/class="([bkdcg])"/g, (_all, role: keyof typeof roles) => roles[role]);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${painted}</svg>`;
  }, [name, ui.scheme, ui.c.surface]);
  if (xml === null) return null;
  return <SvgXml xml={xml} width={size} height={size} />;
}
