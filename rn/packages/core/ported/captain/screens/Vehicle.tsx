// @taxo-shim-of driver-app/src/screens/Vehicle.tsx
// **بديلٌ بلا شاشة الويب**: الأصلُ شاشةٌ كاملة (رفعُ ملفٍّ بالمتصفّح ومنتقياتُ الصنع والطراز)، والنسخةُ الجديدة تحتاج منه **أسماءَ الوثائق
// وأسماءَ حال المراجعة** وحدَها — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.

import type { DocumentType, DriverDocuments, Vehicle } from "@/api/types";

import { tr } from "@/lib/i18n";

export const DOC_LABEL: Record<DocumentType, string> = {
  driving_license: tr("رخصة القيادة"),
  national_id: tr("الهوية الشخصية"),
  vehicle_registration: tr("رخصة المركبة"),
  vehicle_photo: tr("صورة المركبة"),
  vehicle_front: tr("المركبة من الأمام"),
  vehicle_back: tr("المركبة من الخلف"),
  vehicle_side_right: tr("الجانب الأيمن"),
  vehicle_side_left: tr("الجانب الأيسر"),
  vehicle_interior: tr("من الداخل"),
  vehicle_plate: tr("لوحة المركبة"),
  profile_photo: tr("الصورة الشخصية"),
  taxi_licence: tr("رخصة التاكسي"),
};

export const REVIEW_LABEL = {
  approved: { text: tr("مقبول"), tone: "text-ok", dot: "bg-ok" },
  pending: { text: tr("قيد المراجعة"), tone: "text-warn", dot: "bg-warn" },
  rejected: { text: tr("مرفوض"), tone: "text-danger", dot: "bg-danger" },
} as const;
