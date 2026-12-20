/** **بصمةُ مجلّدات `public/` عند البناء** (أمرُ المالك ٢٠٢٦-١٢-٢٠ «الكاش وقاعدةُ البيانات» أ٦).
 *
 * صورُ السيّارات والأيقوناتُ والأصواتُ وخطوطُ الخريطة **أسماؤها ثابتة** (`economy-34-day-320.webp`) **وتُرسم من جديدٍ في مكانها**
 * (٢٢٥ صورةَ سيّارةٍ منذ سبتمبر) — فلا يصحّ حفظُها طويلاً باسمها وحده. **فيكتب البناءُ لكلِّ مجلّدٍ بصمةَ محتواه** (`__TAXO_PUBLIC_V__`)،
 * و`pub()` (`../public-url.ts`) يلصقها برابط الملفّ (`?v=…`) — **فأيُّ صورةٍ تتغيّر تُغيّر رابطَ مجلّدها، ومن حفظ القديمَ يطلب الجديد**.
 * والخادمُ (`landing/spa.conf`) يحفظ المبصومَ سنةً وغيرَ المبصوم ساعة.
 *
 * **بصمةٌ لكلِّ مجلّدٍ لا لكلِّ ملفّ**: ثمانيةُ أسطرٍ في الحزمة لا أربعمئة؛ وثمنُها أن تغييرَ صورةٍ يعيد تنزيلَ مجلّدها مرّةً — وهو نادر.
 * **وهذا الملفُّ نفسُه في التطبيقات الثلاثة.**
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** **المجلّداتُ المبصومة** — نفسُها في `landing/spa.conf` */
export const VERSIONED = ["cars", "home", "icons", "sounds", "welcome", "map-glyphs", "svc", "vendor"] as const;

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else out.push(path);
  }
  return out;
}

/** بصمةُ كلِّ مجلّدٍ موجود: sha256 لمساراتها ومحتواها بترتيبٍ ثابت، عشرةُ أحرف */
export function publicVersions(publicDir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const folder of VERSIONED) {
    const dir = join(publicDir, folder);
    if (!existsSync(dir)) continue;
    const hash = createHash("sha256");
    for (const file of files(dir)) {
      hash.update(relative(dir, file).split("\\").join("/"));
      hash.update("\0");
      hash.update(readFileSync(file));
      hash.update("\0");
    }
    out[folder] = hash.digest("hex").slice(0, 10);
  }
  return out;
}

export function taxoPublicVersion(publicDir = join(process.cwd(), "public")) {
  return {
    name: "taxo-public-version",
    config() {
      return { define: { __TAXO_PUBLIC_V__: JSON.stringify(publicVersions(publicDir)) } };
    },
  };
}
