#!/usr/bin/env node
// **أثرٌ يعيد جوابَ بابٍ أصليّ يُغلق التطبيق** (١/١/٢٠٢٧): `useEffect(() => native?.x(), [])` يعيد `null`، وReact ينادي ما أُعيد عند الإزالة.
// فكلُّ أثرٍ من سطرٍ واحدٍ ينادي الأصليَّ يُكتب بقوسين. الاستعمال: node rn/tools/check-effects.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? (name === 'node_modules' || name === 'android' ? [] : walk(path)) : /\.tsx?$/.test(name) ? [path] : [];
});
const NATIVE = /\buse(?:Layout)?Effect\(\s*\(\)\s*=>\s*(?:void\s+)?(native|plugin|screen|launcher|Updates|Linking|[A-Za-z]*Module)\b[?.]/;
const files = [...walk(join(root, 'packages')), ...walk(join(root, 'apps'))];
const bad = files.flatMap((path) => readFileSync(path, 'utf8').split('\n').flatMap((line, i) => (NATIVE.test(line) && !/=>\s*void\s/.test(line) ? [`${relative(root, path)}:${i + 1}  ${line.trim()}`] : [])));
if (files.length < 100) { console.error(`✗ لم تُقرأ الشاشات (${files.length})`); process.exit(1); }
if (bad.length) { console.error(`✗ أثرٌ يعيد جوابَ بابٍ أصليّ — اكتبه بقوسين:\n  ${bad.join('\n  ')}`); process.exit(1); }
console.log(`✓ لا أثرَ يعيد جوابَ بابٍ أصليّ: ${files.length} ملفّاً`);
