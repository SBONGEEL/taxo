// **معالمُ الأردن بخطٍّ بسيط** — لبطاقات الأماكن (`design/rn-road-nashmi-family-2026-12-25`، الشكل ١؛ والأماكنُ الاثنا عشر معتمدةٌ
// في الأمر السادس ٢٦/١٢، قرار ١). ستّةٌ من اللوحة حرفاً (المدرّج · البترا · وادي رم · البحر الميت · العقبة · جرش)، وستّةٌ بالأسلوب
// نفسِه: خطٌّ واحدٌ بسماكة ٢٫٤ في مربّع ٦٤، بلا تعبئةٍ ولا صورة.

import Svg, { Path } from 'react-native-svg';

const LANDMARK = {
  amman_theatre: 'M12 52h40M18 52V20M30 52V20M44 52V30M14 20h20M41 30h6',
  petra: 'M12 54h40M18 54V28M26 54V28M38 54V28M46 54V28M15 28h34M20 28l12 -10 12 10M29 54v-11a3 3 0 0 1 6 0v11',
  wadi_rum: 'M6 50h52M10 50c2 -14 6 -22 12 -22s6 8 9 8 4 -16 10 -16 10 14 13 30M45 14a5 5 0 1 0 10 0a5 5 0 1 0 -10 0',
  dead_sea: 'M8 42c5 -4 9 -4 14 0s9 4 14 0 9 -4 14 0M8 52c5 -4 9 -4 14 0s9 4 14 0 9 -4 14 0M22 30a10 10 0 0 1 20 0M32 12v4M18 18l3 3M46 18l-3 3',
  aqaba: 'M30 50V26M30 26c-8 -6 -14 -4 -18 0M30 26c8 -6 14 -4 18 0M30 26c-4 -8 -10 -10 -14 -9M30 26c4 -8 10 -10 14 -9M8 56c5 -3 9 -3 14 0s9 3 14 0 9 -3 14 0',
  jerash: 'M14 54V22h36v32M24 54V38a8 8 0 0 1 16 0v16M11 22h42M17 15h30',
  // معبدُ هرقل على التلّ: عمودان وعتبٌ فوق خطّ الجبل
  citadel: 'M6 54c8 -10 16 -12 26 -12s18 2 26 12M24 42V18M40 42V18M20 18h24M23 12h18',
  // برجان بشرفاتٍ وبينهما سورٌ وباب
  ajloun: 'M10 54h44M14 54V20h4v4h4v-4h4v34M38 54V20h4v4h4v-4h4v34M26 32h12M28 54v-8a4 4 0 0 1 8 0v8',
  // بيوتُ السلط متدرّجةٌ على السفح بأقواسها
  salt: 'M8 54h48M10 54V38h16v16M26 38V24h16v30M42 34h12v20M15 54v-6a3 3 0 0 1 6 0v6M31 34v-2a3 3 0 0 1 6 0v2M46 44h4',
  // فسيفساءُ مادبا: معيّنٌ في إطارٍ مبلَّط
  madaba: 'M12 12h40v40h-40zM32 18l14 14 -14 14 -14 -14zM32 26l6 6 -6 6 -6 -6zM12 22h6M46 22h6M12 42h6M46 42h6',
  // سورُ الكرك المائلُ على الصخر
  karak: 'M6 54h52M12 54l4 -26h32l4 26M16 28v-6h6v6M29 28v-6h6v6M42 28v-6h6v6M26 40h2M36 40h2M31 54v-6',
  // أعمدةُ أم قيس وبحيرةُ طبريّا وراءها
  umm_qais: 'M8 54h30M12 54V22M22 54V22M32 54V34M9 22h16M30 34h5M42 46c3 -3 6 -3 9 0s4 2 6 0M42 54c3 -3 6 -3 9 0s4 2 6 0M42 34a7 7 0 0 1 14 0',
} as const;

export type LandmarkName = keyof typeof LANDMARK;

export const isLandmark = (key: string): key is LandmarkName => Object.prototype.hasOwnProperty.call(LANDMARK, key);

export function Landmark({ name, size, color, faded }: { name: LandmarkName; size: number; color: string; faded?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" opacity={faded ? 0.55 : 1}>
      <Path d={LANDMARK[name]} stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
