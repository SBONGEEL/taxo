#!/usr/bin/env node
// **حارسُ المنقول** (docs/rn/PLAN.md §٢: «يُنقل كما هو، لا يُعاد كتابتُه»).
//
// كلُّ ملفٍّ تحت `rn/packages/core/ported/<rider|captain>/` واحدٌ من اثنين:
//   · **نسخة**: يطابق أصلَه في التطبيق الحاليّ **بايتاً ببايت** (المسارُ نفسُه تحت `customer-app/src` أو `driver-app/src`).
//     تغيّر الأصلُ ولم تُحدَّث النسخة ⇒ يسقط باسمه — فلا يفترق العقدان صامتَين.
//   · **بديل** (سطرُه الأوّل `// @taxo-shim-of <مسارُ الأصل>`): ملفٌّ أصلُه يلمس المتصفّحَ فلا يُنقل؛ يحمل الأنواعَ وحدَها.
//     كلُّ فقرةٍ فيه بعد الترويسة يجب أن توجد **حرفاً** في أصله.
//
// **وحدُّه مُعلَن**: يقيس أن المنقولَ لم يتغيّر، لا أنه كافٍ. وما لم يُنقل بعدُ ليس من شأنه.
//
// الاستعمال (من أيِّ مجلّد): node rn/tools/check-ported.mjs

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const portedRoot = path.join(repo, 'rn', 'packages', 'core', 'ported');

const SOURCES = {
  rider: path.join(repo, 'customer-app', 'src'),
  captain: path.join(repo, 'driver-app', 'src'),
};

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const failures = [];
let copies = 0;
let shims = 0;

for (const [app, srcRoot] of Object.entries(SOURCES)) {
  const root = path.join(portedRoot, app);
  if (!existsSync(root)) {
    failures.push(`${app}: لا مجلّدَ منقولٍ عند ${path.relative(repo, root)}`);
    continue;
  }
  for (const file of walk(root)) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const shown = `ported/${app}/${rel}`;
    const text = readFileSync(file, 'utf8');
    const shim = text.match(/^\/\/ @taxo-shim-of (\S+)\r?\n/);

    if (shim) {
      shims += 1;
      const origin = path.join(repo, shim[1]);
      if (!existsSync(origin)) {
        failures.push(`${shown}: أصلُ البديل غيرُ موجود (${shim[1]})`);
        continue;
      }
      const source = readFileSync(origin, 'utf8').replace(/\r\n/g, '\n');
      // الترويسة = سطورُ التعليق المتّصلةُ في أوّل الملفّ؛ ما بعدها فقراتٌ يفصلها سطرٌ فارغ
      const lines = text.replace(/\r\n/g, '\n').split('\n');
      let i = 0;
      while (i < lines.length && lines[i].startsWith('//')) i += 1;
      const blocks = lines
        .slice(i)
        .join('\n')
        .split(/\n\s*\n/)
        .map((b) => b.trim())
        .filter(Boolean);
      if (blocks.length === 0) failures.push(`${shown}: بديلٌ بلا محتوى`);
      for (const block of blocks) {
        if (!source.includes(block)) {
          failures.push(`${shown}: فقرةٌ ليست حرفاً في ${shim[1]} — «${block.split('\n')[0]}…»`);
        }
      }
      continue;
    }

    copies += 1;
    const origin = path.join(srcRoot, rel);
    if (!existsSync(origin)) {
      failures.push(`${shown}: لا أصلَ له عند ${path.relative(repo, origin)} (ولا ترويسةَ بديل)`);
      continue;
    }
    if (!readFileSync(origin).equals(readFileSync(file))) {
      failures.push(`${shown}: يختلف عن ${path.relative(repo, origin)} — حدِّث النسخة (cp) ثمّ راجع ما تغيّر`);
    }
  }
}

console.log(`المنقول: ${copies} نسخةً مطابقة و${shims} بديلاً بالأنواع.`);
if (copies + shims === 0) {
  console.error('✗ لم يُقَس ملفٌّ واحد — حارسٌ بلا مقيسٍ ليس أخضر.');
  process.exit(1);
}
if (failures.length) {
  for (const f of failures) console.error(`  ✗ ${f}`);
  console.error(`\n✗ ${failures.length} فرقاً بين المنقول وأصله.`);
  process.exit(1);
}
console.log('✓ المنقولُ يطابق أصلَه.');
