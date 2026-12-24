// **رسومُ الخدمات** — المجسّمةُ التي في لوحة ج: خمسٌ من التطبيق الحاليّ (`customer-app/public/svc`)، وثلاثٌ من ورقة الأيقونات
// المجسّمة المعتمدة مع اللوحة (`design/rn-home-direction-2026-12-23/icons-3d`). محزومةٌ في التطبيق فلا تُنزَّل.

import type { ImageRequireSource } from 'react-native';

export type ServiceArt = 'airport' | 'scheduled' | 'hourly' | 'parcel' | 'fetch' | 'intercity' | 'packages' | 'gift' | 'earnings' | 'vehicle';

/* eslint-disable @typescript-eslint/no-require-imports */
export const SERVICE_ART: Readonly<Record<ServiceArt, ImageRequireSource>> = {
  airport: require('../../assets/svc/airport-192.webp'),
  scheduled: require('../../assets/svc/scheduled-192.webp'),
  hourly: require('../../assets/svc/hourly-192.webp'),
  parcel: require('../../assets/svc/parcel-192.webp'),
  fetch: require('../../assets/svc/fetch-192.webp'),
  intercity: require('../../assets/svc/intercity.webp'),
  packages: require('../../assets/svc/packages.webp'),
  gift: require('../../assets/svc/gift.webp'),
  // بلاطتا رئيسيّة الكابتن في لوحة ج (الأرباح والمركبة) — من الورقة نفسِها
  earnings: require('../../assets/svc/earnings.webp'),
  vehicle: require('../../assets/svc/vehicle.webp'),
};
/* eslint-enable @typescript-eslint/no-require-imports */
