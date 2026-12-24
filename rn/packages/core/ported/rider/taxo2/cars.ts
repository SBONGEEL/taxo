// @taxo-shim-of customer-app/src/taxo2/cars.ts
// **بديلٌ بلا عناوين الويب**: الأصلُ يبني روابطَ الصور من مجلّد الموقع (`pub`)، والأصليُّ يحزم الصورَ نفسَها (`@taxo/ui` ‏`cars.ts`).
// ما بقي هنا **أيُّ سيّارةٍ لأيِّ فئة** — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.

export const CAR_KEYS = ["economy", "comfort", "vip", "hatchback", "suv", "family", "van", "city_taxi", "women"] as const;
export type CarKey = (typeof CAR_KEYS)[number];

/** **الفئةُ بمفتاحها أوّلاً** (`vip` و`city_taxi` و`family` لها سيّاراتها)، **ثمّ بأيقونتها** — فئةٌ جديدةٌ يضيفها المشرفُ تأخذ سيّارةَ أيقونتها. */
const CAR_FOR_GLYPH: Readonly<Record<string, CarKey>> = {
  local_taxi: "economy",
  directions_car: "comfort",
  electric_car: "comfort",
  airport_shuttle: "van",
  directions_bus: "van",
  local_shipping: "van",
  accessible: "family",
  woman: "women",
};

export function carKey(icon: string, category?: string | null): CarKey {
  if (category && (CAR_KEYS as readonly string[]).includes(category)) return category as CarKey;
  if (category && category.includes("women")) return "women";
  return CAR_FOR_GLYPH[icon] ?? "economy";
}
