/** **كلُّ طبقةٍ تُغلق بالرجوع** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/د) — مسحٌ لشجرة `src` لا قائمةٌ بيد.
 *
 * **ما يُعدّ طبقة**: ملفٌّ يرسم `createPortal(` أو `fixed inset-0` أو `vaul` أو `role="dialog"`. **ويمرّ** إن نادى `useBackLayer`، أو بنى
 * على لبنةٍ مسجَّلة (`<Modal>` · `<Sheet>` · `<Drawer>` · `<MediaViewer>` · `<SheetModalT2>`) — **واللبناتُ نفسُها تُقاس
 * أنها تسجّل**، فشاشةٌ جديدةٌ تبني عليها تأخذ الرجوعَ بلا سطر. **وما لا يُغلق بالرجوع بقصدٍ** مستثنى بعلّته هنا لا بصمت.
 *
 * **و ليست طبقة**: ورقةُ الخريطة الدائمة بلا مُغلِق — تبقى ما بقيت الشاشة.
 *
 * **ولا يقيس** أن المُغلِقَ الممرَّرَ صحيح — ذاك يقيسه `back-layers.test.ts` على السلوك.
 */
import { strict as assert } from "node:assert";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const app = basename(join(here, ".."));
const src = join(here, "../src");

// **والظلُّ المرسومُ بصنفٍ طبقةٌ أيضاً** (`ad-scrim` · `pp-scrim` · `t2-country-scrim`…): درجُ قائمة المشرف رُسم بصنف CSS فلم
// يطابق شيئاً ممّا فوقه، **فلم يُسجَّل وفاته المسح** — والرجوعُ يرجع في التاريخ والدرجُ مفتوح (قِيس على S21 ٠٩/١٢)
const OVERLAY = /createPortal\(|fixed inset-0|from "vaul"|role="dialog"|role="alertdialog"|className="[^"]*-scrim[\s"]/;
const USES = /use(?:BackLayer|Overlay)\(|<(Modal|Sheet|Drawer|MediaViewer|SheetModalT2)[\s>]/;

/** **اللبنات** — كلٌّ منها يسجّل طبقتَه بنفسه. */
const PRIMITIVES: Record<string, string[]> = {
  "admin-panel": ["components/ui/Modal.tsx", "components/ui/Sheet.tsx", "components/ui/Drawer.tsx", "components/ui/MediaViewer.tsx", "components/ui/Picker.tsx"],
  "driver-app": [],
  "customer-app": ["components/ui/Sheet.tsx", "screens/t2/MoneyT2.tsx"],
};

/** **ما لا يُغلق بالرجوع بقصد** — فعلٌ يُقصد أو بوّابةٌ لا تُتخطّى. */
const GATES = "بوّابةٌ لا تُتخطّى بالرجوع (§٩٣-ب): التحديثُ الإلزاميّ · كلمةُ المرور · إعادةُ الموافقة · المدينة";
const EXEMPT: Record<string, Record<string, string>> = {
  "admin-panel": { "lib/update-gate.tsx": GATES },
  "driver-app": {
    "lib/update-gate.tsx": GATES,
    "lib/password-gate.tsx": GATES,
    "lib/reconsent-gate.tsx": GATES,
    "screens/CityAsk.tsx": GATES,
    "screens/t2/OfferT2.tsx": "عرضُ الطلب على الكابتن: رفضُه فعلٌ يُقصد لا رجوعٌ يقع",
  },
  "customer-app": {
    "lib/update-gate.tsx": GATES,
    "lib/password-gate.tsx": GATES,
    "lib/reconsent-gate.tsx": GATES,
    "lib/city-gate.tsx": GATES,
    "components/ride/DestinationChangeT2.tsx": "وجهةٌ جديدةٌ يقترحها الكابتن: قبولُها أو رفضُها فعلٌ يُقصد",
    "components/IphoneGuide.tsx": "على الآيفون وحدَه — لا زرَّ رجوعٍ هناك، ولا يُرسم على أندرويد أصلاً (`lib/iphone.ts`)",
  },
};

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

test("اللبناتُ تسجّل طبقتَها بنفسها", () => {
  for (const file of PRIMITIVES[app] ?? []) {
    assert.match(readFileSync(join(src, file), "utf8"), /use(?:BackLayer|Overlay)\(/, `${app}/${file} لا يسجّل طبقتَه`);
  }
});

test("كلُّ طبقةٍ في الشجرة تُغلق بالرجوع أو مستثناةٌ بعلّتها", () => {
  const files = walk(src);
  assert.ok(files.length > 30, "المسحُ أعمى");
  const exempt = EXEMPT[app] ?? {};
  const offenders = files
    .map((path) => relative(src, path).split("\\").join("/"))
    .filter((rel) => {
      const text = readFileSync(join(src, rel), "utf8");
      return OVERLAY.test(text) && !USES.test(text) && !(rel in exempt);
    });
  assert.deepEqual(offenders, [], "طبقةٌ لا يغلقها الرجوع — نادِ useBackLayer أو ابنِ على لبنةٍ مسجَّلة");
  for (const rel of Object.keys(exempt)) {
    assert.match(readFileSync(join(src, rel), "utf8"), OVERLAY, `استثناءٌ لملفٍّ لم يعد طبقة: ${rel}`);
  }
});

/** **ولا ظلَّ يُغلق بيده** (بلاغُ المالك ٢٠٢٦-١٢-٢٣): `onClick={onClose}` على غلاف نافذةٍ لا يوقف النقرةَ، فيغلقه لمسُ خانةٍ في نافذةٍ فوقه.
 *  الغلافُ يأخذ مستمعَيه من `useOverlay` وحدَه. */
test("لا نافذةَ في اللوحة تُغلق بنقرٍ مكتوبٍ بيد", { skip: app !== "admin-panel" }, () => {
  const shade = /<div[^>]*className=(?:"[^"]*(?:fixed inset-0|ad-modal|ad-drawer|ad-sheet-wrap|ad-mv)["\s]|\{[^}]*ad-drawer)[^>]*onClick=/;
  const offenders = walk(src)
    .map((path) => relative(src, path).split("\\").join("/"))
    .filter((rel) => shade.test(readFileSync(join(src, rel), "utf8")));
  assert.deepEqual(offenders, [], "ظلٌّ بـonClick مكتوبٍ بيد — استعمل useOverlay");
  for (const file of ["components/ui/Modal.tsx", "components/ui/Sheet.tsx", "components/ui/Drawer.tsx", "components/ui/MediaViewer.tsx", "components/profile/ProfileShell.tsx"]) {
    assert.match(readFileSync(join(src, file), "utf8"), /\{\.\.\.(?:shade|\(page \? \{\} : shade\))\}/, `${file} لا يضع مستمعَي useOverlay على ظلِّه`);
    // **والظلُّ هو الغلافُ نفسُه** — عنصرُ ظلٍّ داخله هدفٌ آخر، فلا تُغلق النافذةُ بالنقر خارجها (رآه المتصفّحُ ولم يره اختبارُ السلوك)
    assert.doesNotMatch(readFileSync(join(src, file), "utf8"), /className="[^"]*(?:scrim|backdrop)/, `${file} فيه عنصرُ ظلٍّ داخل الغلاف`);
  }
});
