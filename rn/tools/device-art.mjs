// **ما يُرسم في الجهاز من بيته الواحد**: ملفّاتُ الرسم في `driver-app/src/lib` ⇐ `modules/taxo-files/…/taxo-art/*.js`، بلا كتابةٍ ثانية.
//
//   node rn/tools/device-art.mjs          يولّد الملفّات
//   node rn/tools/device-art.mjs --check  يسقط إن افترق المولَّدُ عن أصله
//
// يُحذف الاستيرادُ وحدَه: `digits` يُنقل من `lib/utils.ts` بمعناه، و`QRCode.create` يقرأ خاناتٍ يحسبها التطبيقُ (`toqr`) ويمرّرها.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'rn/modules/taxo-files/android/src/main/assets/taxo-art');
const ARTS = { founder: 'founder-art.ts', sticker: 'invite-sticker.ts', savings: 'savings-art.ts' };
/** ما يعرفه المولّد من الاستيراد — وغيرُه يُسقطه */
const KNOWN = [/^import QRCode from "qrcode";\n/m, /^import \{ digits \} from "@\/lib\/utils";\n/m, /^import type [^;]*;\n/m];

const HEAD = (source) => `// مولَّدٌ من driver-app/src/lib/${source} — لا يُحرَّر باليد (rn/tools/device-art.mjs)
let QR_CELLS = [];
const QRCode = {
  create() {
    const size = Math.round(Math.sqrt(QR_CELLS.length));
    return { modules: { size, get: (row, col) => QR_CELLS[row * size + col] } };
  },
};
/** أرقامٌ لاتينيّةٌ دائماً — كما في lib/utils.ts */
const digits = (value) =>
  String(value ?? '').replace(/[\\u0660-\\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\\u06f0-\\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
`;

let failed = false;
for (const [name, source] of Object.entries(ARTS)) {
  let text = readFileSync(join(ROOT, 'driver-app/src/lib', source), 'utf8');
  for (const rule of KNOWN) text = text.replace(rule, '');
  if (/^import /m.test(text)) throw new Error(`${source}: استيرادٌ لا يعرفه المولّد`);
  const { outputText } = ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, removeComments: true },
  });
  const out = HEAD(source) + outputText.replace(/^export \{\};\s*$/m, '').replace(/^export (async function|function|const|class)/gm, '$1');
  if (/^export /m.test(out)) throw new Error(`${source}: تصديرٌ لم يُنزَع`);
  if (out.includes('</script')) throw new Error(`${source}: نصٌّ يقطع الصفحة`);
  const target = join(OUT, `${name}.js`);
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') === out) continue;
    failed = true;
    console.error(`✗ ${name}.js افترق عن ${source} — شغّل: node rn/tools/device-art.mjs`);
  } else {
    writeFileSync(target, out);
    console.log(`✓ ${name}.js ${out.length} حرفاً`);
  }
}
if (failed) process.exit(1);
if (process.argv.includes('--check')) console.log('✓ رسومُ الجهاز من أصولها.');
