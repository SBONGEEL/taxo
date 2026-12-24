// **سيّاراتُ TAXO** — الصورُ نفسُها التي في التطبيق الحاليّ (`customer-app/public/cars`)، محزومةً في التطبيق فلا تُنزَّل.
// ثلاثةُ أرباعٍ لوجه الفئة، ومنظرٌ علويٌّ أبيض لعلامة الخريطة. أيُّ سيّارةٍ لأيِّ فئةٍ يحسمه المنقول (`taxo2/cars.ts` ‏`carKey`).
//
// نماذجُ أصيلةٌ بلا طرازٍ حقيقيٍّ ولا شعار (شرطُ المالك: «لا سيّاراتٍ بعلاماتٍ معروفة»).

import type { ImageRequireSource } from 'react-native';

export type CarKey = 'economy' | 'comfort' | 'vip' | 'hatchback' | 'suv' | 'family' | 'van' | 'city_taxi' | 'women';

/* eslint-disable @typescript-eslint/no-require-imports */
const THREE_QUARTER: Record<CarKey, ImageRequireSource> = {
  economy: require('../../assets/cars/economy-34-day-640.webp'),
  comfort: require('../../assets/cars/comfort-34-day-640.webp'),
  vip: require('../../assets/cars/vip-34-day-640.webp'),
  hatchback: require('../../assets/cars/hatchback-34-day-640.webp'),
  suv: require('../../assets/cars/suv-34-day-640.webp'),
  family: require('../../assets/cars/family-34-day-640.webp'),
  van: require('../../assets/cars/van-34-day-640.webp'),
  city_taxi: require('../../assets/cars/city_taxi-34-day-640.webp'),
  women: require('../../assets/cars/women-34-day-640.webp'),
};

const TOP: Record<CarKey, ImageRequireSource> = {
  economy: require('../../assets/cars/economy-top-white-96.webp'),
  comfort: require('../../assets/cars/comfort-top-white-96.webp'),
  vip: require('../../assets/cars/vip-top-white-96.webp'),
  hatchback: require('../../assets/cars/hatchback-top-white-96.webp'),
  suv: require('../../assets/cars/suv-top-white-96.webp'),
  family: require('../../assets/cars/family-top-white-96.webp'),
  van: require('../../assets/cars/van-top-white-96.webp'),
  city_taxi: require('../../assets/cars/city_taxi-top-white-96.webp'),
  women: require('../../assets/cars/women-top-white-96.webp'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** وجهُ الفئة — ثلاثةُ أرباع (نسبتُها 1.6 عرضاً إلى ارتفاع) */
export function carImage(key: CarKey): ImageRequireSource {
  return THREE_QUARTER[key];
}

/** علامةُ الخريطة — منظرٌ علويّ */
export function carTopImage(key: CarKey): ImageRequireSource {
  return TOP[key];
}

/** كلُّ المناظر العلويّة باسمها — تُسجَّل في الخريطة مرّةً فتُرسم كلُّ سيّارةٍ بفئتها */
export const CAR_TOP_IMAGES: Readonly<Record<CarKey, ImageRequireSource>> = TOP;
