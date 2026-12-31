// **كلُّ طبقةِ نصٍّ على خرائط اللوحة تسمّي خطَّها، وخطُّها ممّا تخدمه خريطتُنا** (٣١/١٢: دائرةُ «12 كابتناً» بلا خطٍّ أسقطت كلَّ الكباتن من الخريطة)
// usage: node --experimental-strip-types --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SRC = join(import.meta.dirname, "../src");
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((name) => /\.tsx?$/.test(name));
const read = (name: string) => readFileSync(join(SRC, name), "utf8");

test("لا نصَّ على خريطةٍ بلا خطٍّ مسمّى", () => {
  const bare: string[] = [];
  let seen = 0;
  for (const name of files) {
    const text = read(name);
    for (const found of text.matchAll(/type:\s*"symbol"/g)) {
      const layer = text.slice(found.index, found.index + 900);
      if (!layer.includes('"text-field"')) continue;
      seen += 1;
      const before = layer.slice(0, layer.indexOf('"text-field"') + 260);
      if (!before.includes('"text-font"')) bare.push(`${name}:${text.slice(0, found.index).split("\n").length}`);
    }
  }
  assert.ok(seen >= 6, `لم تُقرأ الطبقات (${seen})`);
  assert.deepEqual(bare, []);
});

test("والخطُّ المكتوبُ باسمه هو خطُّ النمط نفسِه", () => {
  const style = read("lib/open-map-style.ts");
  for (const name of files) {
    for (const found of read(name).matchAll(/"text-font":\s*\["([^"]+)"\]/g)) assert.ok(style.includes(`"${found[1]}"`), `${name}: ${found[1]}`);
  }
});
