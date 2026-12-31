/** **خطوطُ قارئ PDF ورموزُه من الحزمة المثبَّتة** — تُخدَم من أصلنا (`public/vendor/pdfjs`) لا من CDN، ونسخةٌ تُنسخ باليد تتخلّف عن حزمتها بلا صوت
 *  (قاعدةُ `check-rtl.mjs`): يقارن بايتاً ببايت ويصلح الفرقَ بنفسه. */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let copied = 0;
for (const name of ["cmaps", "standard_fonts"]) {
  const src = join(root, "node_modules/pdfjs-dist", name);
  const dst = join(root, "public/vendor/pdfjs", name);
  if (!existsSync(src)) {
    console.error("✗ check:pdf · pdfjs-dist غيرُ مثبَّتة — npm install أوّلاً");
    process.exit(1);
  }
  const want = readdirSync(src).sort();
  const same = existsSync(dst) && readdirSync(dst).sort().join() === want.join() && want.every((file) => readFileSync(join(src, file)).equals(readFileSync(join(dst, file))));
  if (same) continue;
  rmSync(dst, { recursive: true, force: true });
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
  copied += 1;
}
console.log(copied ? `✓ check:pdf · نُسخ ${copied} من الحزمة` : "✓ check:pdf · المنشورُ هو المثبَّت");
