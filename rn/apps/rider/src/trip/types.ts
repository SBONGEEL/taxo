// **مسوّدةُ الرحلة** — ما اختاره الراكبُ قبل أن يطلب: من أين وإلى أين وبأيِّ فئةٍ بدأ. تعيش في الغلاف (`Shell`) حتى يُطلب أو يُرجع.

import type { Coordinates, VehicleCategory } from '@/api/types';

export interface TripDraft {
  /** نقطةُ الانطلاق — موضعُه الآن */
  pickup: Coordinates;
  dropoff: Coordinates;
  /** اسمُ الوجهة كما اختارها (مكانٌ محفوظ، نتيجةُ بحث، نقطةٌ على الخريطة) — عنوانُ شريط الوجهة ودبّوسُها */
  dropoffName: string;
  /** عنوانُها النصّيّ إن عُرف — يُرسل مع الطلب فيقرؤه الكابتن */
  dropoffAddress: string | null;
  /** الفئةُ التي كانت مختارةً في الرئيسيّة — التذكرةُ تبدأ بها */
  category: VehicleCategory;
}
