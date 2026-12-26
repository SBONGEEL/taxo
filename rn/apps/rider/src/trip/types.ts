// **مسوّدةُ الرحلة** — ما اختاره الراكبُ قبل أن يطلب: من أين وإلى أين وبأيِّ فئةٍ بدأ. تعيش في الغلاف (`Shell`) حتى يُطلب أو يُرجع.

import type { Coordinates, RideHourly, RideParcel, VehicleCategory } from '@/api/types';
import type { DraftStop } from '@/components/home/StopsEditor';

/** ما يبدأ من بلاطته في الرئيسيّة: الطرد · «أحضر غرضي» · بالساعة (`Home.tsx` الحاليّة: `parcelMode` · `parcelFetch` · `hourlyMode`) */
export type OrderService = 'parcel' | 'fetch' | 'hourly';

export interface TripDraft {
  /** نقطةُ الانطلاق — موضعُه الآن، أو ما اختاره */
  pickup: Coordinates;
  /** اسمُ الانطلاق حين اختاره هو — وغيابُه «من موقعك» ويُسأل عنوانُها */
  pickupName?: string | null;
  dropoff: Coordinates;
  /** اسمُ الوجهة كما اختارها (مكانٌ محفوظ، نتيجةُ بحث، نقطةٌ على الخريطة) — عنوانُ شريط الوجهة ودبّوسُها */
  dropoffName: string;
  /** عنوانُها النصّيّ إن عُرف — يُرسل مع الطلب فيقرؤه الكابتن */
  dropoffAddress: string | null;
  /** الفئةُ التي كانت مختارةً في الرئيسيّة — التذكرةُ تبدأ بها */
  category: VehicleCategory;
  /** محطّاتٌ في الطريق بترتيبها */
  stops?: DraftStop[];
  service?: OrderService;
  /** بياناتُ الطرد أو الغرض — تبقى إن عُدّلت الوجهة */
  parcel?: RideParcel | null;
  hourly?: RideHourly;
  /** **ساعاتٌ بلا وجهة**: تُرسل نقطةُ الانطلاق مكانَها (عقدُ `HourlyIn`) ولا يُرسم دبّوس */
  noDestination?: boolean;
}

export const HOURLY_START: RideHourly = { hours: 1, prepay: 'wallet' };
export const NO_STOPS: DraftStop[] = [];
