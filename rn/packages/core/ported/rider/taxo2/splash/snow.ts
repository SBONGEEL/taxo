// @taxo-shim-of customer-app/src/taxo2/splash/snow.ts
// **بديلٌ بالأنواع وحدَها**: الأصلُ يحفظ وضعَ الثلج في تخزين المتصفّح، فلا يُنقل كما هو. ما يحتاجه عقدُ الخادم منه شكلُ `SnowState` —
// وهو هنا **حرفاً كما في الأصل**، ويقيس ذلك `rn/tools/check-ported.mjs`. الحفظُ نفسُه يُعاد بناؤه للأصليّ في خطوته.

export interface SnowState {
  enabled: boolean;
  starts_on?: string | null;
  ends_on?: string | null;
}
