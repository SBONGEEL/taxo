// **ألوانُ المركبة** — كتالوجُ المالك (٢٧/١٢، `design/OWNER-2026-12-27-COLOR-CATALOG.md`): أربعةَ عشرَ طلاءً، وسيّارةُ TAXO نفسُها بكلٍّ منها.
// الصورُ مولَّدةٌ من `comfort-34-day-640.webp` بـ`design/vehicle-color-catalog-2026-12-27/paint.py` ومحزومةٌ في التطبيق فلا تُنزَّل.

import type { ImageRequireSource } from 'react-native';

export type PaintKey =
  | 'white'
  | 'silver'
  | 'gray'
  | 'black'
  | 'navy'
  | 'blue'
  | 'green'
  | 'maroon'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'gold'
  | 'beige'
  | 'brown';

export interface Paint {
  key: PaintKey;
  hex: string;
  /** سيّارةُ TAXO بهذا الطلاء — نسبتُها 640×300 */
  car: ImageRequireSource;
}

/* eslint-disable @typescript-eslint/no-require-imports */
/** بترتيب اللوحة: صفّان بسبعة */
export const PAINTS: readonly Paint[] = [
  { key: 'white', hex: '#F4F4F2', car: require('../../assets/paints/white.webp') },
  { key: 'silver', hex: '#BCC1C9', car: require('../../assets/paints/silver.webp') },
  { key: 'gray', hex: '#757B84', car: require('../../assets/paints/gray.webp') },
  { key: 'black', hex: '#1E2024', car: require('../../assets/paints/black.webp') },
  { key: 'navy', hex: '#1D3158', car: require('../../assets/paints/navy.webp') },
  { key: 'blue', hex: '#2A62BC', car: require('../../assets/paints/blue.webp') },
  { key: 'green', hex: '#256B43', car: require('../../assets/paints/green.webp') },
  { key: 'maroon', hex: '#6A1826', car: require('../../assets/paints/maroon.webp') },
  { key: 'red', hex: '#C2232A', car: require('../../assets/paints/red.webp') },
  { key: 'orange', hex: '#EA6A2A', car: require('../../assets/paints/orange.webp') },
  { key: 'yellow', hex: '#EDC22E', car: require('../../assets/paints/yellow.webp') },
  { key: 'gold', hex: '#C29C52', car: require('../../assets/paints/gold.webp') },
  { key: 'beige', hex: '#D9C8A5', car: require('../../assets/paints/beige.webp') },
  { key: 'brown', hex: '#5F3F2B', car: require('../../assets/paints/brown.webp') },
];
/* eslint-enable @typescript-eslint/no-require-imports */
