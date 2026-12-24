// @taxo-shim-of driver-app/src/lib/legal.ts
// **بديلٌ بلا `@capacitor/app-launcher`**: الأصلُ يفتح الرابطَ بمُشغِّل Capacitor، والنسخةُ الجديدة تفتحه بـ`Linking` من الشاشة نفسِها.
// وجدولُ الدول ودالّةُ الروابط حرفاً كما في الأصل.

const SITE = "https://taxo.tajora.ly";

export type LegalKey = "privacy" | "terms";

/** **الدولُ التي لها صفحاتُها على الموقع** — خبرٌ عن ملفّات `site/` لا قائمةُ أسواق. */
const COUNTRY_PAGES: Partial<Record<string, { prefix: string; french: boolean }>> = {
  DZ: { prefix: "dz-", french: true },
  LY: { prefix: "ly-", french: false },
};

export function legalPages(country: string | undefined, language: string): { key: LegalKey; url: string }[] {
  const own = country ? COUNTRY_PAGES[country] : undefined;
  const prefix = own?.prefix ?? "";
  const suffix = own?.french && language === "fr" ? "-fr" : "";
  return (["privacy", "terms"] as const).map((key) => ({ key, url: `${SITE}/${prefix}driver-${key}${suffix}` }));
}
