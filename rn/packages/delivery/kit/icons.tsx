// الأيقوناتُ المجسّمة المعتمدة (الأقسامُ والسلّة)، وعلاماتٌ خطّيّةٌ تزيدها لوحةُ «إكس» على مجموعة TAXO.
import type { ImageRequireSource } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useUi } from '@taxo/ui';

/* eslint-disable @typescript-eslint/no-require-imports */
export const ART = {
  apple: require('../assets/icons/apple.webp') as ImageRequireSource,
  bag: require('../assets/icons/bag3.webp') as ImageRequireSource,
  basket: require('../assets/icons/basket.webp') as ImageRequireSource,
  burger: require('../assets/icons/burger.webp') as ImageRequireSource,
  cake: require('../assets/icons/cake.webp') as ImageRequireSource,
  cup: require('../assets/icons/cup.webp') as ImageRequireSource,
  loaf: require('../assets/icons/loaf.webp') as ImageRequireSource,
  shop: require('../assets/icons/shop.webp') as ImageRequireSource,
};
/** طبقُ شاشة الترحيب — صورةٌ واحدةٌ تأتي مع التطبيق */
export const WELCOME = require('../assets/welcome.webp') as ImageRequireSource;
/* eslint-enable @typescript-eslint/no-require-imports */
export type ArtName = keyof typeof ART;

const OF_CATEGORY: Record<string, ArtName> = {
  restaurant: 'burger',
  cafe: 'cup',
  bakery: 'loaf',
  sweets: 'cake',
  grocery: 'basket',
  produce: 'apple',
};

/** أيقونةُ متجرٍ بلا صورة — من قسمه */
export function artOf(category: string): ArtName {
  return OF_CATEGORY[category] ?? 'shop';
}

const LINES = {
  minus: 'M5 12h14',
  /** مفتاحُ المسح — يشير إلى اليمين: الرقمُ الأخيرُ يُمحى */
  erase: 'M4 6h10l6 6-6 6H4zM8 9.5l5 5M13 9.5l-5 5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  out: 'M14 4h5v16h-5M4 12h11M8 8l-4 4 4 4',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  again: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5',
  shop: 'M4 10l1.5-5h13L20 10M5 10v10h14V10M4 10h16M10 20v-5h4v5',
  bag: 'M6 8h12l1 12H5L6 8zM9 10V7a3 3 0 0 1 6 0v3',
  camera: 'M4 8h3l1.5-2.500h7L17 8h3v11H4zM12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600z',
  wifi: 'M3 9a13 13 0 0 1 18 0M6.5 12.5a8 8 0 0 1 11 0M9.7 16a3.5 3.5 0 0 1 4.6 0M12 19.2h.01',
  print: 'M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
  pause: 'M9 5v14M15 5v14',
  paper: 'M7 3h10v18l-2.5-1.8L12 21l-2.5-1.8L7 21zM10 8h4M10 12h4',
  id: 'M3 6h18v12H3zM8.5 12.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM5.7 15.5a3 3 0 0 1 5.6 0M14 10h4M14 14h3',
  pen: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 12.500h4',
  mic: 'M12 14.500a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5.500a3 3 0 0 0 3 3zM6 11.500a6 6 0 0 0 12 0M12 17.500V21',
  micOff: 'M15 11V6a3 3 0 0 0-6 0v5.500a3 3 0 0 0 3 3M6 11.500a6 6 0 0 0 9.500 4.900M18 11.500v.5M12 17.500V21M4 4l16 16',
  /** مكالمةٌ من التطبيق: فقاعةٌ فيها صوت */
  voice: 'M4 5h16v11h-8l-4 4v-4H4zM8.500 9.500v2M12 8v5M15.500 9.500v2',
  range: 'M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM5.6 5.600a9 9 0 0 0 0 12.800M18.400 5.600a9 9 0 0 1 0 12.800',
} as const;
export type MarkName = keyof typeof LINES;

export function Mark({ name, size = 22, color }: { name: MarkName; size?: number; color?: string }) {
  const ui = useUi();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={LINES[name]} fill="none" stroke={color ?? ui.c.text} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
