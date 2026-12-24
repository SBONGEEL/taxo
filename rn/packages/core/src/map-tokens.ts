// **ألوانُ الخريطة** — رموزُ `--t2-map-*` من `taxo2/tokens.css` في التطبيق الحاليّ، نهاراً وليلاً.
//
// في الويب يقرؤها `openMapColors` من الصفحة؛ هنا لا صفحة، فتُكتب قيمُها — **ويحرسها `rn/tools/check-map-tokens.mjs`**:
// قيمةٌ تغيّرت في `tokens.css` ولم تتغيّر هنا تُسقط البناءَ باسمها. **ولا لونَ يُخترع هنا.**

import type { Scheme } from './brand';

/** شكلُ `OpenMapColors` في `lib/open-map-style.ts` المنقول — يُمرَّر إلى `buildOpenStyle` كما هو. */
export interface MapColors {
  land: string;
  park: string;
  water: string;
  building: string;
  road: string;
  roadMinor: string;
  label: string;
  labelMinor: string;
  halo: string;
  /** خطُّ المسار */
  route: string;
}

export const MAP_COLORS: Record<Scheme, MapColors> = {
  light: {
    land: '#e8e3d8',
    park: '#cbd8bb',
    water: '#c9d5d6',
    building: '#ddd6c9',
    road: '#ffffff',
    roadMinor: '#fbf9f4',
    label: '#4a4741',
    labelMinor: '#7b776f',
    halo: '#f4f1ea',
    route: '#d4460f',
  },
  dark: {
    land: '#13161b',
    park: '#17291f',
    water: '#143149',
    building: '#1a1e25',
    road: '#252a32',
    roadMinor: '#1e2229',
    label: '#c9c4ba',
    labelMinor: '#8d8a83',
    halo: '#13161b',
    route: '#ff6a33',
  },
};

export function mapColors(scheme: Scheme | null | undefined): MapColors {
  return MAP_COLORS[scheme === 'dark' ? 'dark' : 'light'];
}

/** **نهارُ خريطة النسخة ج** — أرضٌ رماديّةٌ باردة كما في اللوحة المعتمدة، لا الأرضُ الدافئة في التطبيق الحاليّ
 *  (أمرُ المالك: «لا بيج ولا بني»؛ قِيس على S21 بجانب اللوحة ٢٤/١٢: الأرضُ هناك ‎#e8e3d8‎ وفي اللوحة ‎≈#e7eaef‎).
 *  **أربعةُ ألوانٍ وحدَها تتبدّل، ومقيسةٌ من صورة اللوحة** — والماءُ والحدائقُ والطرقُ والكتابةُ والمسارُ من رموز التطبيق الحاليّ
 *  كما هي، والليلُ كلُّه منها (يطابق اللوحةَ أصلاً). الحارسُ (`check-map-tokens`) يقيس `MAP_COLORS` فوق، لا هذه. */
const CANVAS_DAY: Pick<MapColors, 'land' | 'building' | 'roadMinor' | 'halo'> = {
  land: '#e7eaef',
  building: '#dde1e8',
  roadMinor: '#f5f6f8',
  halo: '#eff1f4',
};

// كائنٌ واحدٌ ثابت: الخريطةُ تبني نمطَها حين يتبدّل كائنُ الألوان، فلا يُصنع واحدٌ مع كلِّ رسم
const CANVAS_COLORS: Record<Scheme, MapColors> = { light: { ...MAP_COLORS.light, ...CANVAS_DAY }, dark: MAP_COLORS.dark };

export function canvasMapColors(scheme: Scheme | null | undefined): MapColors {
  return CANVAS_COLORS[scheme === 'dark' ? 'dark' : 'light'];
}
