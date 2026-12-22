/** **لا سؤالَ لخريطةٍ أُزيلت** — عطلُ ٢٠/١٢ في `/rides` (البناء 1939): `TypeError: Cannot read properties of undefined (reading 'getImage')`
 * من `Map.hasImage` بعد `map.remove()`؛ `addPinImages` تنتظر (رسمُ الأيقونة) والتنقّلُ السريعُ يُزيل الخريطةَ بينهما. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hasLayer, mapAlive } from "../src/lib/map-guard.ts";

test("خريطةٌ بلا نمط (أُزيلت أو لم تُحمَّل) ليست حيّة، ولا يُسأل عنها", () => {
  const removed = {
    getLayer() {
      throw new TypeError("Cannot read properties of undefined (reading 'getLayer')");
    },
  };
  assert.equal(mapAlive(removed), false);
  assert.equal(mapAlive(null), false);
  assert.equal(mapAlive(undefined), false);
  assert.equal(hasLayer(removed, "x"), false);
  assert.equal(mapAlive({ style: {} }), true);
});

test("addPinImages تسأل الحارسَ قبل كلِّ hasImage وبعد كلِّ انتظار", () => {
  const source = readFileSync(new URL("../src/lib/map-pin-icons.tsx", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("export async function addPinImages"));
  const loop = body.slice(body.indexOf("for (const category"));
  const firstGuard = loop.indexOf("if (!mapAlive(map)) return;");
  const firstAsk = loop.indexOf("map.hasImage(id)");
  assert.ok(firstGuard >= 0 && firstGuard < firstAsk, "الحارسُ قبل أوّل hasImage");
  const afterRaster = loop.slice(loop.indexOf("await raster("));
  assert.ok(
    afterRaster.indexOf("if (!mapAlive(map)) return;") < afterRaster.indexOf("map.hasImage(id)"),
    "الحارسُ بعد انتظار الرسم وقبل hasImage الثاني",
  );
});

test("وما بعد انتظار الصور يسأل الحارسَ قبل getSource (عطلُ ٢٢/١٢، الراكب 2010)", () => {
  for (const [file, expected] of [["map-labels.ts", 1], ["open-layers.ts", 2]] as const) {
    const source = readFileSync(new URL(`../src/lib/${file}`, import.meta.url), "utf8");
    const after = [...source.matchAll(/void addPinImages\([^\n]*\)\.then\(\(\) => \{([\s\S]*?)getSource\(/g)];
    assert.equal(after.length, expected, `${file}: عددُ مواضع الانتظار`);
    for (const [, before] of after) assert.ok(before.includes("!mapAlive(instance) ||"), `${file}: getSource بعد الانتظار بلا حارس`);
  }
});
