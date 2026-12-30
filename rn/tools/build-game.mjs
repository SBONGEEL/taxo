// يجمع لعبةَ القيادة (`packages/core/game`) في نصٍّ واحد: `packages/core/game/html.ts` — بلا إنترنت: الخطوطُ والشيفرةُ كلُّها داخله.
//
//   node tools/build-game.mjs          يكتب
//   node tools/build-game.mjs --check  يسقط إن كان المكتوبُ لا يطابق مصدرَه
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'core', 'game');
const read = (name) => readFileSync(join(root, name), 'utf8');
// **متصفّحُ هاتفٍ قديمٍ لا يعرف `?.` و`??`** (كروم ٨٠) فيسقط الملفُّ كلُّه: يُكتبان كما يفهمهما، والباقي كما هو
const need = createRequire(import.meta.url);
const babel = need('@babel/core');
const plain = (code) =>
  babel.transformSync(code, {
    babelrc: false,
    configFile: false,
    sourceType: 'script',
    compact: true,
    comments: false,
    assumptions: { noDocumentAll: true },
    plugins: [need.resolve('@babel/plugin-transform-optional-chaining'), need.resolve('@babel/plugin-transform-nullish-coalescing-operator')],
  }).code;
const font = (family, weight, name) =>
  `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff;base64,${readFileSync(join(root, 'fonts', name)).toString('base64')}) format("woff")}`;

const fonts = [font('Readex Pro', '500 600', 'readex-600.woff'), font('Readex Pro', '700 800', 'readex-700.woff'), font('Unbounded', '700 800', 'unbounded-800.woff')].join('\n');
// المتصفّحُ داخل التطبيق لا يفتح شيئاً من الشبكة
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:">`;
let html = read('index.html')
  .replace(/<link rel="stylesheet"[^>]*>\n?/, '')
  .replace(/<meta name="claude:search"[^>]*>\n?/, '')
  .replace('<style>', () => `${policy}\n<script>/*TAXO_GAME*/</script>\n<style>\n${fonts}`);
for (const name of ['guard.js', 'world.js', 'drive.js', 'play.js']) {
  const tag = `<script src="${name}"></script>`;
  if (!html.includes(tag)) throw new Error(`لا وسمَ لـ${name} في index.html`);
  html = html.replace(tag, () => `<script>\n${plain(read(name))}\n</script>`);
}
const out = `// مولَّدٌ من \`tools/build-game.mjs\` — لا يُحرَّر بيد؛ المصدرُ index.html وguard.js وworld.js وdrive.js وplay.js\nexport const GAME_HTML = ${JSON.stringify(html)};\n`;
const target = join(root, 'html.ts');
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== out) {
    console.error('✗ html.ts لا يطابق مصدرَ اللعبة — شغّل: node tools/build-game.mjs');
    process.exit(1);
  }
  console.log('✓ اللعبةُ مجموعةٌ من مصدرها');
} else {
  writeFileSync(target, out);
  console.log(`✓ ${(out.length / 1024).toFixed(0)} ك.ب`);
}
