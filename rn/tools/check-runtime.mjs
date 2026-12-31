// **التحديثُ المباشرُ لا يصل حزمةً لا تحمله** (أمرُ المالك ٣١/١٢ الرابع).
//
//   node rn/tools/check-runtime.mjs            يقيس
//   node rn/tools/check-runtime.mjs --write    يكتب البصمةَ بعد رفع رقمَي `rn/runtime.json`
//
// `runtime.json` رقمُ الحزمة الأصليّة؛ والتحديثُ يصل من رقمُه رقمُها وحدَه. **فمن غيّر شيئاً أصليّاً — وحدةً عندنا، أو مكتبةً فيها شيفرةُ أندرويد، أو
// إعدادَ البناء — ولم يرفع الرقم** أرسل شيفرةً تنادي ما ليس في الهاتف فتسقط عند الفتح. وهذا الحارسُ يقف عندها.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCK = join(root, 'runtime-native.json');
const sha = (raw) => createHash('sha256').update(raw).digest('hex').slice(0, 16);
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? (name === 'node_modules' || name === 'build' ? [] : walk(path)) : [path];
});

const files = [
  ...walk(join(root, 'modules')),
  ...readdirSync(join(root, 'tools')).filter((name) => name.startsWith('with-')).map((name) => join(root, 'tools', name)),
  join(root, 'certs', 'live-update.crt'),
  ...['rider', 'captain'].map((app) => join(root, 'apps', app, 'app.config.ts')),
];
const packages = {};
for (const [path, item] of Object.entries(JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages)) {
  if (!path.includes('node_modules/') || item.link) continue;
  const at = join(root, path);
  if (existsSync(join(at, 'android')) || existsSync(join(at, 'expo-module.config.json')) || path === 'node_modules/react-native') packages[path.replace(/^node_modules\//, '')] = item.version;
}
const now = {
  runtime: JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8')),
  files: Object.fromEntries(files.map((path) => [relative(root, path).replaceAll('\\', '/'), sha(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'))]).sort()),
  packages: Object.fromEntries(Object.entries(packages).sort()),
};
if (Object.keys(packages).length < 10) {
  console.error('✗ لا مكتباتِ أندرويد في node_modules — شغّل npm ci أوّلاً');
  process.exit(1);
}
const kept = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')) : null;
const diff = kept ? ['files', 'packages'].flatMap((part) => [...new Set([...Object.keys(kept[part]), ...Object.keys(now[part])])].filter((name) => kept[part][name] !== now[part][name])) : [];
const bumped = !kept || (kept.runtime.rider !== now.runtime.rider && kept.runtime.captain !== now.runtime.captain);
if (process.argv.includes('--write')) {
  if (diff.length && !bumped) {
    console.error(`✗ تغيّر الأصليُّ (${diff.join('، ')}) — ارفع رقمَي rn/runtime.json أوّلاً، ثمّ --write`);
    process.exit(1);
  }
  writeFileSync(LOCK, `${JSON.stringify(now, null, 2)}\n`);
  console.log(`✓ كُتبت بصمةُ الحزمة الأصليّة: ${files.length} ملفّاً · ${Object.keys(packages).length} مكتبة`);
} else if (!kept || diff.length || JSON.stringify(kept.runtime) !== JSON.stringify(now.runtime)) {
  console.error(`✗ الحزمةُ الأصليّةُ تغيّرت ورقمُها لم يُرفع: ${diff.join('، ') || 'runtime.json'}\n  ارفع رقمَي rn/runtime.json ثمّ: node rn/tools/check-runtime.mjs --write — ويصل هذا بنسخة متجرٍ لا بتحديثٍ مباشر`);
  process.exit(1);
} else console.log(`✓ الحزمةُ الأصليّةُ كما هي (${now.runtime.rider}/${now.runtime.captain}): ${files.length} ملفّاً · ${Object.keys(packages).length} مكتبة`);
