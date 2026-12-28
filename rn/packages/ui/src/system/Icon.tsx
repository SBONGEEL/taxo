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
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16zM10 20a2 2 0 0 0 4 0',
  pin: 'M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  /** تبديلُ الفئة في الرأس */
  swap: 'M7 7h11l-3-3M17 17H6l3 3',
  place: 'M5 10.5l7-6 7 6V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8.5zM10 20v-5h4v5',
  work: 'M4 8h16v11H4zM9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M4 13h16',
  plane: 'M3 13l18-7-5 14-4-6-9-1zM12 14l9-8',
  history: 'M4 12a8 8 0 1 0 2.4-5.7M4 5v4h4M12 8v4.5l3 1.8',
  map: 'M9 5l-5 2v12l5-2 6 2 5-2V5l-5 2-6-2zM9 5v12M15 7v12',
  // رسمةُ `taxo2/glyphs.ts` (`MIC`): كبسولةٌ 6×11 بزاويةٍ 3 ثمّ القوسُ والساق
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  locate: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v3M12 18v3M3 12h3M18 12h3',
  /** يشير إلى «الرجوع» في اتّجاه القراءة — يُقلب في العربيّة كأخيه */
  back: 'M15 5l-7 7 7 7',
  /** سهمٌ بذيلٍ إلى «التالي» — زرُّ «إلى أين؟» في اللوحة (يُقلب في العربيّة) */
  arrow: 'M5 12h14M13 6l6 6-6 6',
  /** تبديلُ المظهر في الرأس: الشمسُ في الداكن (إلى الفاتح) والهلالُ في الفاتح */
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  // ما يضعه المشرفُ في الشريط السفليّ من لوحة الإدارة غيرَ الخمسة الافتراضيّة (`lib/nav-bar.ts`)
  group: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01',
  card: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zM3 10h18M7 15h4',
  garage: 'M3 20V9l9-5 9 5v11M7 20v-7h10v7M7 16.5h10',
  // رئيسيّةُ الكابتن (`Captain-V3`): زرُّ الطاقة في شريط البدء والإيقاف، سهما السحب، وسهمُ «الملاحة» — مساراتُ اللوحة نفسُها
  power: 'M12 3v9M6.3 6.8a8 8 0 1 0 11.4 0',
  /** يشير إلى اتّجاه السحب — يُقلب في العربيّة */
  chevrons: 'M11 6l6 6-6 6M5 6l6 6-6 6',
  nav: 'M12 3l8 18-8-4-8 4 8-18z',
  phone: 'M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 4.5 6a2 2 0 0 1 2-2z',
  chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4.5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  /** مشاركةُ الرحلة */
  share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6',
  /** الدفعُ نقداً — ورقةٌ نقديّة */
  cash: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  /** ملاحظةٌ للكابتن */
  note: 'M5 4h14v12l-4 4H5zM15 20v-4h4M8 9h8M8 13h5',
  /** حفظُ مكان — ممتلئةٌ حين هو محفوظ */
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5z',
  // قفل — المستوى الذي لم يُبلَغ بعد (كان × فيُقرأ «خطأ» — ظهر على S21، 2102)
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3',
  // «حصّالتي» (2113) — أيقوناتُ الهدف التي يختارها الكابتن (`GOAL_ICONS` في `SavingsT2`) وما حولها، بالقواعد نفسِها
  flag: 'M6 21V4M6 5h11l-2.5 4 2.5 4H6',
  school: 'M3 9.5l9-4.5 9 4.5-9 4.5-9-4.5zM7 11.5V16c1.5 1.4 3.1 2 5 2s3.5-.6 5-2v-4.5M21 9.5V15',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4zM8 5.5H5A3 3 0 0 0 8 9.5M16 5.5h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4',
  drop: 'M12 3.5c3.6 4.2 5.8 7.3 5.8 10.2a5.8 5.8 0 0 1-11.6 0c0-2.9 2.2-6 5.8-10.2z',
  calendar: 'M5 6h14v14H5zM5 10.5h14M9 4v4M15 4v4',
  fire: 'M12 3c.6 3.2 4.5 5 4.5 9.5a4.5 4.5 0 0 1-9 0c0-1.7.8-3 1.8-4 .2 1.5.9 2.3 1.9 2.6C10.6 8.4 10.9 5.6 12 3z',
  /** درعُ الطوارئ في الرحلة */
  shield: 'M12 3l7 3v5.5c0 4.4-2.9 7.7-7 9.5-4.1-1.8-7-5.1-7-9.5V6l7-3zM12 8.5v4.5M12 16h.01',
  /** مكبّرُ الصوت في المكالمة */
  sound: 'M4 10v4h3.5L12 18V6l-4.5 4H4zM15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10',
  trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13M10 11v5.5M14 11v5.5',
  // قلمُ التعديل — زرُّ «بياناتي» في رأس «حسابي» للراكب (2132)، بالقواعد نفسِها
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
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
  const flip = (name === 'forward' || name === 'back' || name === 'arrow' || name === 'chevrons') && ui.direction === 'rtl';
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
function glyphRoles(dark: boolean, surface: string, women: boolean) {
  // الوضعُ النسائيّ: الرسمُ نفسُه بدرجات البرقوق الثلاث
  const ink = women ? (dark ? { b: '#f08cc0', k: '#7d2c5c', d: '#b5478a' } : { b: '#9c2c6e', k: '#f3c3dd', d: '#741b50' }) : { b: '#f05a28', k: dark ? '#8f2f10' : '#ffb595', d: '#b8401a' };
  return {
    b: `fill="${ink.b}"`,
    k: `fill="${ink.k}"`,
    d: `fill="${ink.d}"`,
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
    const roles = glyphRoles(ui.scheme === 'dark', ui.c.surface, ui.women);
    const painted = body.replace(/class="([bkdcg])"/g, (_all, role: keyof typeof roles) => roles[role]);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${painted}</svg>`;
  }, [name, ui.scheme, ui.c.surface, ui.women]);
  if (xml === null) return null;
  return <SvgXml xml={xml} width={size} height={size} />;
}
