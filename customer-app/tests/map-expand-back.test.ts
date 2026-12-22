/** **الخريطةُ المفتوحة و«إلى أين؟ اطلب رحلة»** — عطبُ ٢٢/١٢ المقيس (أمرُ المالك، `design/OWNER-2026-12-22-RIDER-FULLMAP-ORDER.md`).
 *
 * الراكبُ يفتح الخريطةَ الكاملة ويضغط «إلى أين؟ اطلب رحلة» ⇐ الطورُ يصير «اختر الوجهة» فتُفكَّك البطاقةُ **وتُفتح طبقةُ الاختيار في
 * الإطار نفسِه**. **وكانت البطاقةُ تضع في التاريخ مدخلاً ثانياً بيدها** (`pushState({map:true})`) **وترجع عنه في تنظيفها**
 * (`history.back()`) — رجوعٌ لا يعرفه مكدَّسُ الطبقات، فيسمعه رجوعاً من الراكب ويغلق «اختر الوجهة» ⇐ **يخرج ويعود إلى الرئيسيّة**.
 *
 * **تاريخُ ملاحٍ مصطنعٌ بسلوك المتصفّح** (كـ`back-layers.test.ts`): `pushState` يقطع ما أمامه، و`back()` يقع بعد الإطار.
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
  pending: 0,
  get state(): unknown {
    return this.entries[this.index].state;
  },
  pushState(state: unknown): void {
    this.entries.splice(this.index + 1);
    this.entries.push({ state });
    this.index += 1;
  },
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
  removeEventListener: (type: string, listener: () => void) => {
    const at = listeners.indexOf(listener);
    if (type === "popstate" && at >= 0) listeners.splice(at, 1);
  },
};

const here = dirname(fileURLToPath(import.meta.url));
const layers = await import(join(here, "../src/lib/back-layers.ts"));

async function settle(): Promise<void> {
  do {
    await new Promise((resolve) => setTimeout(resolve, 1));
  } while (nav.pending > 0);
  await new Promise((resolve) => setTimeout(resolve, 1));
}

function fresh(): void {
  assert.equal(layers.openLayerCount(), 0, "طبقةٌ بقيت من اختبارٍ سابق");
  nav.entries = [{ state: { idx: 0, key: "home" } }];
  nav.index = 0;
}

test("الخريطةُ المفتوحة ⇐ «إلى أين؟»: طبقةُ «اختر الوجهة» تبقى مفتوحة (مدخلٌ واحدٌ من المكدَّس)", async () => {
  fresh();
  const closeMap = layers.pushBackLayer(() => {});
  await settle();
  let pickClosed = false;
  // **الإطارُ نفسُه**: تنظيفُ البطاقة المفكَّكة ثمّ تأثيرُ الطور الجديد — بترتيب React
  closeMap();
  const closePick = layers.pushBackLayer(() => {
    pickClosed = true;
  });
  await settle();
  assert.equal(pickClosed, false, "رجوعُ تنظيف الخريطة أغلق «اختر الوجهة»");
  assert.equal(layers.openLayerCount(), 1);
  // **والرجوعُ بعدها يغلق «اختر الوجهة» وحدَها** — لا يخرج من الصفحة
  window.history.back();
  await settle();
  assert.equal(pickClosed, true);
  assert.equal(layers.openLayerCount(), 0);
  closePick();
  await settle();
  assert.equal(nav.index, 0, "بقي مدخلٌ ميّتٌ في التاريخ");
});

test("والعطبُ القديمُ مقيسٌ لا موصوف: مدخلٌ ثانٍ بيد البطاقة ورجوعُه في التنظيف يغلقان «اختر الوجهة»", async () => {
  fresh();
  const closeMap = layers.pushBackLayer(() => {});
  window.history.pushState({ map: true }, ""); // ما كانت البطاقةُ تفعله
  await settle();
  let pickClosed = false;
  closeMap(); // مدخلُ المكدَّس ليس الأعلى فلا يُزال
  if ((window.history.state as { map?: boolean } | null)?.map) window.history.back(); // تنظيفُ البطاقة القديم
  layers.pushBackLayer(() => {
    pickClosed = true;
  });
  await settle();
  assert.equal(pickClosed, true, "النموذجُ لم يُعِد العطبَ القديم — فالاختبارُ الأوّلُ لا يثبت شيئاً");
  assert.equal(layers.openLayerCount(), 0);
});

test("زرُّ ✕ وحدَه يغلق الخريطة ولا يترك مدخلاً", async () => {
  fresh();
  let mapClosed = false;
  const closeMap = layers.pushBackLayer(() => {
    mapClosed = true;
  });
  await settle();
  closeMap(); // ✕: الإغلاقُ باليد يُزيل مدخلَه برجوعٍ يُبلع
  await settle();
  assert.equal(mapClosed, false, "الرجوعُ المبلوعُ نادى المُغلِق ثانيةً");
  assert.equal(layers.openLayerCount(), 0);
  assert.equal(nav.index, 0);
});

test("ورقةُ «أضف مكاناً» فوق الخريطة: تُغلق وحدَها والخريطةُ مفتوحة", async () => {
  fresh();
  let mapClosed = false;
  layers.pushBackLayer(() => {
    mapClosed = true;
  });
  await settle();
  const closeSheet = layers.pushBackLayer(() => {});
  await settle();
  closeSheet();
  await settle();
  assert.equal(mapClosed, false, "إغلاقُ الورقة أغلق الخريطة");
  assert.equal(layers.openLayerCount(), 1);
  assert.equal(layers.closeTopLayer(), true); // زرُّ الجهاز ثمّ يغلق الخريطة
  await settle();
  assert.equal(mapClosed, true);
  assert.equal(nav.index, 0);
});

test("بطاقتا الخريطة في التطبيقين لا تكتبان في التاريخ بيدهما — المكدَّسُ وحدَه", () => {
  for (const app of ["customer-app", "driver-app"]) {
    const source = readFileSync(join(here, `../../${app}/src/components/home/MapCard.tsx`), "utf8");
    const code = source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(code, /history\.(pushState|back)\s*\(/, `${app}: مدخلٌ ثانٍ في التاريخ عاد`);
    assert.match(code, /useBackLayer\(open,/, `${app}: الخريطةُ المفتوحة بلا طبقة`);
  }
});
