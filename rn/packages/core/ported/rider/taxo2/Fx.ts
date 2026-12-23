// @taxo-shim-of customer-app/src/taxo2/Fx.tsx
// **بديلٌ بالأنواع وحدَها**: الأصلُ مكوِّنُ ويب (CSS) يُعاد بناؤه للأصليّ. ما يحتاجه عقدُ الخادم منه أسماءُ المؤثّرات `FxKey` —
// وهي هنا **حرفاً كما في الأصل**، ويقيس ذلك `rn/tools/check-ported.mjs`.

export type FxKey =
  | "pulse" | "ripple" | "orbit"
  | "glow" | "halo" | "prism"
  | "trail" | "sparkle" | "comet"
  | "founder" | "crest" | "dawn"
  // المجموعةُ الثانية (أمرُ المالك ١٧/١٢ السابع)
  | "radar" | "beacon" | "brackets"
  | "aurora" | "neon" | "vortex"
  | "crown" | "meteor" | "spotlight"
  | "starburst" | "laurel" | "fireworks";
