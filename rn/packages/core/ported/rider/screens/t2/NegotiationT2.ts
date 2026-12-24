// @taxo-shim-of customer-app/src/screens/t2/NegotiationT2.tsx
// **بديلٌ بالثابت وحدَه**: الأصلُ كتلةُ ويب في ورقة الطلب (تُبنى هنا مع تذكرة الطلب)، و`lib/ride` المنقول يحتاج منها
// اسمَ الحدث لا غير — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.

/** **اسمُ الحدث الذي يمرّر به مقبسُ الراكب العرضَ المقابل** (`lib/ride.tsx`) — فتُسأل الحالُ فوراً لا عند الدورة التالية */
export const FARE_COUNTER_EVENT = "taxo:fare-counter";
