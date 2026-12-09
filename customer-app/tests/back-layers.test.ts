/** **طبقاتُ الرجوع** (`src/lib/back-layers.ts`) — أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/د: الرجوعُ يغلق الطبقةَ العليا أوّلاً ثمّ الصفحة.
 *
 * **تاريخُ ملاحٍ مصطنعٌ بسلوك المتصفّح**: `pushState` يقطع ما أمامه، و`back()` **لا يقع في لحظته** بل يُطلق `popstate` بعدها —
 * وهذا ما جعل «أُغلقت طبقةٌ وفُتحت أخرى في اللحظة نفسِها» حالةً تُقاس هنا. **ونسخُ الملفِّ الثلاث تُقاس بايتاً.**
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

type Entry = { state: unknown };
const listeners: Array<() => void> = [];
const nav = {
  entries: [{ state: { idx: 0, key: "home" } }] as Entry[],
  index: 0,
  get state(): unknown {
    return this.entries[this.index].state;
  },
  pushState(state: unknown): void {
    this.entries.splice(this.index + 1);
    this.entries.push({ state });
    this.index += 1;
  },
  pending: 0,
  back(): void {
    this.pending += 1;
    setTimeout(() => {
      try {
        if (this.index === 0) return;
        this.index -= 1;
        listeners.forEach((listener) => listener());
      } finally {
        this.pending -= 1;
      }
    }, 0);
  },
};
(globalThis as Record<string, unknown>).window = {
  history: nav,
  addEventListener: (type: string, listener: () => void) => {
    if (type === "popstate") listeners.push(listener);
  },
};

const here = dirname(fileURLToPath(import.meta.url));
const layers = await import(join(here, "../src/lib/back-layers.ts"));
/** **ينتظر حتى لا يبقى رجوعٌ معلّق** — لا زمناً ثابتاً: مدخلٌ ميّتٌ يُتخطّى برجوعين متتاليين، وعشرُ ميلي ثانيةٍ ثابتةٌ سقطت على الخادم
 *  حين بُنيت الواجهاتُ الأربعُ معاً (الرفع ٢٤، ٢٠٢٦-١٢-٠٩) فسبق مؤقّتُها الرجوعَ الثاني. والسلوكُ المقيسُ نفسُه لم يتغيّر. */
async function settle(): Promise<void> {
  do {
    await new Promise((resolve) => setTimeout(resolve, 1));
  } while (nav.pending > 0);
  await new Promise((resolve) => setTimeout(resolve, 1));
}

/** يبدأ كلُّ اختبارٍ على صفحةٍ واحدةٍ بلا طبقة. */
function fresh(): void {
  assert.equal(layers.openLayerCount(), 0, "طبقةٌ بقيت من اختبارٍ سابق");
  nav.entries = [{ state: { idx: 0, key: "home" } }];
  nav.index = 0;
}

test("الرجوعُ من عارض الوثيقة يغلقه وحدَه، والملفُّ تحته باقٍ — ثمّ رجوعٌ ثانٍ يغلق الملفّ", async () => {
  fresh();
  const closed: string[] = [];
  const dropProfile = layers.pushBackLayer(() => closed.push("profile"));
  const dropViewer = layers.pushBackLayer(() => closed.push("viewer"));
  assert.equal(nav.index, 2);
  nav.back(); // زرُّ المتصفّح أو الإيماءة أو زرُّ غلاف المشرف
  await settle();
  assert.deepEqual(closed, ["viewer"]);
  assert.equal(layers.openLayerCount(), 1);
  dropViewer(); // تفكيكُ العارض بعد إغلاقه — لا يرجع مرّةً أخرى
  await settle();
  assert.equal(nav.index, 1, "التفكيكُ بعد الرجوع أزال مدخلاً زائداً");
  nav.back();
  await settle();
  assert.deepEqual(closed, ["viewer", "profile"]);
  dropProfile();
  await settle();
  assert.equal(nav.index, 0);
  assert.equal(layers.openLayerCount(), 0);
});

test("الإغلاقُ باليد (✕ أو Esc) يزيل مدخلَ الطبقة ولا يغلق ما تحتها", async () => {
  fresh();
  const closed: string[] = [];
  const dropProfile = layers.pushBackLayer(() => closed.push("profile"));
  const dropViewer = layers.pushBackLayer(() => closed.push("viewer"));
  dropViewer();
  await settle();
  assert.deepEqual(closed, []);
  assert.equal(nav.index, 1);
  assert.equal(layers.openLayerCount(), 1);
  dropProfile();
  await settle();
  assert.equal(nav.index, 0);
});

test("زرُّ الجهاز في التطبيقين (closeTopLayer) يغلق العليا ويزيل مدخلها", async () => {
  fresh();
  const closed: string[] = [];
  const drop = layers.pushBackLayer(() => closed.push("sheet"));
  assert.equal(layers.closeTopLayer(), true);
  drop();
  await settle();
  assert.deepEqual(closed, ["sheet"]);
  assert.equal(nav.index, 0);
  assert.equal(layers.closeTopLayer(), false, "لا طبقةَ ⇒ يُترك الزرُّ للتاريخ");
});

test("طبقةٌ تُفتح في لحظة إغلاق أخرى لا يأكل مدخلَها رجوعُ الأولى", async () => {
  fresh();
  const closed: string[] = [];
  const dropFirst = layers.pushBackLayer(() => closed.push("first"));
  dropFirst();
  const dropSecond = layers.pushBackLayer(() => closed.push("second"));
  await settle();
  assert.equal(nav.index, 1, "مدخلُ الثانية دُفع بعد وصول رجوع الأولى");
  nav.back();
  await settle();
  assert.deepEqual(closed, ["second"]);
  dropSecond();
  await settle();
  assert.equal(nav.index, 0);
});

test("حالُ الملاح تُنسخ إلى مدخل الطبقة — فلا يرى الملاحُ ولا زرُّ الجهاز عمقاً جديداً", async () => {
  fresh();
  nav.entries = [{ state: { idx: 3, key: "drivers" } }];
  const drop = layers.pushBackLayer(() => undefined);
  const state = nav.state as { idx: number; key: string; backLayer: number };
  assert.equal(state.idx, 3);
  assert.equal(state.key, "drivers");
  assert.equal(typeof state.backLayer, "number");
  drop();
  await settle();
});

test("مدخلٌ ميّت (مضى الملاحُ فوق طبقةٍ مفتوحة) يُتخطّى ولا يكلّف ضغطةً فارغة", async () => {
  fresh();
  const drop = layers.pushBackLayer(() => undefined);
  nav.pushState({ idx: 1, key: "next" }); // انتقالٌ إلى صفحةٍ أخرى من داخل الطبقة
  drop(); // الطبقةُ فُكّت مع صفحتها — ومدخلُها ليس الأعلى فيبقى
  await settle();
  assert.equal(nav.index, 2);
  nav.back(); // من الصفحة الجديدة
  await settle();
  assert.equal(nav.index, 0, "وصل إلى الصفحة الأولى بضغطةٍ واحدة");
});

test("النسخُ الثلاث (اللوحة وتطبيقُ المشرف · الكبتن · الراكب) حرفٌ واحد", () => {
  const read = (app: string) => readFileSync(join(here, "../..", app, "src/lib/back-layers.ts"), "utf8");
  const panel = read("admin-panel");
  assert.equal(read("driver-app"), panel);
  assert.equal(read("customer-app"), panel);
});
