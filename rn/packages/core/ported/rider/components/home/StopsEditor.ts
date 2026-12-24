// @taxo-shim-of customer-app/src/components/home/StopsEditor.tsx
// **بديلٌ بالنوع وحدَه**: الأصلُ كتلةُ ويب في ورقة الطلب (محرّرُ المحطّات يُبنى هنا مع تذكرة الطلب)، و`useConfirmRide`
// المنقول يحتاج منه شكلَ المحطّة لا غير — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.

export interface DraftStop {
  lat: number;
  lng: number;
  address: string | null;
}
