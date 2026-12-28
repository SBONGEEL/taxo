// **قوالبُ «كابتن مؤسِّس» من بيتها الواحد**: `driver-app/src/lib/founder-art.ts` ⇐ `modules/taxo-files/…/founder.js`، بلا كتابةٍ ثانية.
//
//   node rn/tools/founder-art.mjs          يولّد الملفّ
//   node rn/tools/founder-art.mjs --check  يسقط إن افترق المولَّدُ عن أصله
//
// يُحذف سطرا الاستيراد وحدَهما: `digits` يُنقل من `lib/utils.ts` بمعناه، و`QRCode.create` يقرأ خاناتٍ يحسبها التطبيقُ (`toqr`) ويمرّرها.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SOURCE = join(ROOT, 'driver-app/src/lib/founder-art.ts');
const TARGET = join(ROOT, 'rn/modules/taxo-files/android/src/main/assets/taxo-founder/founder.js');

let text = readFileSync(SOURCE, 'utf8');
for (const line of ['import QRCode from "qrcode";\n', 'import { digits } from "@/lib/utils";\n']) {
  if (!text.includes(line)) throw new Error(`تغيّر استيرادُ الأصل: ${line.trim()}`);
  text = text.replace(line, '');
}
if (/^import /m.test(text)) throw new Error('استيرادٌ جديدٌ في الأصل لا يعرفه المولّد');

const HEAD = `// مولَّدٌ من driver-app/src/lib/founder-art.ts — لا يُحرَّر باليد (rn/tools/founder-art.mjs)
let QR_CELLS = [];
const QRCode = {
  create() {
    const size = Math.round(Math.sqrt(QR_CELLS.length));
    return { modules: { size, get: (row, col) => QR_CELLS[row * size + col] } };
  },
};
/** أرقامٌ لاتينيّةٌ دائماً — كما في lib/utils.ts */
const digits = (value) =>
  value.replace(/[\\u0660-\\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\\u06f0-\\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
`;
const { outputText } = ts.transpileModule(text, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, removeComments: true },
});
const out = HEAD + outputText.replace(/^export \{\};\s*$/m, '').replace(/^export (async function|function|const|class)/gm, '$1');
if (/^export /m.test(out)) throw new Error('تصديرٌ لم يُنزَع');
if (out.includes('</script')) throw new Error('نصٌّ يقطع الصفحة');

if (process.argv.includes('--check')) {
  if (readFileSync(TARGET, 'utf8') !== out) {
    console.error('✗ قوالبُ المؤسِّس افترقت عن أصلها — شغّل: node rn/tools/founder-art.mjs');
    process.exit(1);
  }
  console.log('✓ قوالبُ المؤسِّس من أصلها.');
} else {
  writeFileSync(TARGET, out);
  console.log(`✓ ${out.length} حرفاً`);
}
