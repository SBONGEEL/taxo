// **ما تزيده لوحةُ «إكس» المعتمدة على رموز TAXO** — `design/delivery-x-2026-12-25/src/market.css`. لا لونَ ولا قياسَ في شاشة.
import { fonts } from '@taxo/core';
import { useUi } from '@taxo/ui';

export interface Look {
  /** الشريطُ الأسود (`--wb`) وحدُّه */
  bar: string;
  barLine: string;
  /** زرٌّ أو شريحةٌ داخله */
  barSoft: string;
  onBar: string;
  onBarSoft: string;
  /** شريطا X على الرأس البرتقاليّ */
  ribInk: string;
  ribWhite: string;
  /** وعلى البطاقة */
  cardInk: string;
  cardOrange: string;
  /** وخلف الصنف */
  itemInk: string;
  itemOrange: string;
  /** امتلاءٌ لم يكتمل */
  ribEmpty: string;
  header: string;
  headerShadow: string;
  cardShadow: string;
  lowShadow: string;
  barShadow: string;
  ribShadow: string;
  plateShadow: string;
  addShadow: string;
  onLine: string;
}

const LIGHT: Look = {
  bar: '#14161A',
  barLine: 'transparent',
  barSoft: 'rgba(255,255,255,0.14)',
  onBar: '#FFFFFF',
  onBarSoft: 'rgba(255,255,255,0.72)',
  ribInk: 'linear-gradient(90deg, #2A2D34 0%, #14161A 60%, #08090B 100%)',
  ribWhite: 'linear-gradient(90deg, #FFFFFF 0%, #F1F3F7 65%, #D5DAE3 100%)',
  cardInk: 'linear-gradient(90deg, #2A2D34 0%, #14161A 100%)',
  cardOrange: 'linear-gradient(90deg, #FF7A45 0%, #F05A28 100%)',
  itemInk: '#E6E9EF',
  itemOrange: 'rgba(240,90,40,0.2)',
  ribEmpty: 'rgba(20,22,26,0.13)',
  header: 'linear-gradient(160deg, #FF9A5C 0%, #F05A28 46%, #D9440F 100%)',
  headerShadow: '0 14px 30px rgba(240,90,40,0.3)',
  cardShadow: '0 1px 2px rgba(20,22,26,0.05), 0 8px 18px rgba(20,22,26,0.07), 0 20px 36px rgba(20,22,26,0.07)',
  lowShadow: '0 1px 2px rgba(20,22,26,0.06), 0 6px 14px rgba(20,22,26,0.08)',
  barShadow: '0 14px 30px rgba(20,22,26,0.3)',
  ribShadow: '0 12px 24px rgba(90,26,4,0.36)',
  plateShadow: '0 14px 16px rgba(50,14,2,0.4)',
  addShadow: '0 6px 14px rgba(240,90,40,0.35)',
  onLine: '#1E9E63',
};

const DARK: Look = {
  ...LIGHT,
  bar: '#1D2027',
  barLine: 'rgba(255,255,255,0.09)',
  ribWhite: 'linear-gradient(90deg, #F3F4F6 0%, #D5D9E0 65%, #AEB4BF 100%)',
  cardInk: 'linear-gradient(90deg, #3A3F4A 0%, #2A2E37 100%)',
  itemInk: '#252A33',
  ribEmpty: 'rgba(255,255,255,0.09)',
  header: 'linear-gradient(160deg, #A8461A 0%, #84300F 46%, #521C07 100%)',
  headerShadow: '0 14px 30px rgba(0,0,0,0.5)',
  cardShadow: '0 0 0 1px rgba(255,255,255,0.05), 0 14px 28px rgba(0,0,0,0.5)',
  lowShadow: '0 0 0 1px rgba(255,255,255,0.05), 0 6px 16px rgba(0,0,0,0.45)',
  barShadow: '0 14px 30px rgba(0,0,0,0.4)',
  onLine: '#2BD07F',
};

export function useLook(): Look {
  return useUi().scheme === 'dark' ? DARK : LIGHT;
}

/** سلّمُ خطّ اللوحة — الاسمُ دورٌ لا قياس */
export const TYPE = {
  hero: { fontFamily: fonts.bold, fontSize: 23, lineHeight: 32 },
  heroLong: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26 },
  page: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 30 },
  state: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 33 },
  section: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26 },
  group: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 24 },
  sub: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 23 },
  bar: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 25 },
  search: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27 },
  store: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 22 },
  row: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  item: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  tab: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  tabOn: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  chip: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 20 },
  chipOn: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 20 },
  body: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 24 },
  time: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  small: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  tiny: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 17 },
  brand: { fontFamily: fonts.brand, fontSize: 16, lineHeight: 24 },
  brandSmall: { fontFamily: fonts.brand, fontSize: 9.5, lineHeight: 17 },
} as const;
export type TypeName = keyof typeof TYPE;

/** مقاساتُ رئيسيّة الراكب التي بُنيت عليها اللوحة */
export const SIZE = {
  top: 52,
  hero: 156,
  /** ما ينطويه الرأسُ مع التمرير: 156 ⇐ 40 */
  fold: 116,
  bar: 60,
  go: 48,
  page: 14,
  header: 40,
} as const;
