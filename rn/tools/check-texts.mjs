// **حارسُ النصوص** (يُشغَّل من جذر المستودع): كلُّ نصٍّ داخل tr('…') في شاشات النسخة الجديدة يجب أن يوجد حرفاً في التطبيق الحاليّ.
// **ولمَ هو**: `tr()` تعيد النصَّ كما كُتب إن لم تجده في جدولها، فنصٌّ كُتب من الذاكرة أو من قراءةٍ مقصوصة يُعرض صامتاً ولا يسقط شيء —
// ووُجد مقيساً ٢٤/١٢: أربعةُ نصوصٍ في دفع الراكب وثلاثةٌ في «حسابي» الكابتن تختلف عن أصلها بكلمة. وما هو جديدٌ بحقّ يُضاف إلى الأصل أوّلاً.
// الاستعمال: node texts.mjs <مجلّدُ الأصل> <مجلّدُ الشاشات الجديدة>   (مثلاً: driver-app/src rn/apps/captain/src)
// الأصلُ المقارَن كلُّ ملفّات مجلّده (شاشاتٌ ومكوّناتٌ ومكتبات) — فالنصُّ قد يسكن مكتبةً لا الشاشةَ نفسَها.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}

const [, , originDir = 'driver-app/src', targetDir = 'rn/apps/captain/src/account'] = process.argv;
const orig = walk(originDir)
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
const re = /\btr\(\s*'((?:[^'\\]|\\.)*)'/g;
let failed = 0;
let files = 0;
let texts = 0;
for (const target of walk(targetDir)) {
  const src = readFileSync(target, 'utf8');
  let match;
  const bad = [];
  while ((match = re.exec(src))) {
    texts += 1;
    const text = match[1].replace(/\\'/g, "'");
    if (!orig.includes(text)) bad.push(text);
  }
  files += 1;
  if (bad.length) {
    failed += bad.length;
    console.log(`${target}:`);
    for (const text of bad) console.log('  ✗', text.slice(0, 130));
  }
}
console.log(`${files} ملفّاً، ${texts} نصّاً، ${failed ? `${failed} ليس في الأصل` : 'كلُّها من الأصل ✓'}`);
process.exit(failed ? 1 : 0);
