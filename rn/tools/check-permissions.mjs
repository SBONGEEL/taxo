#!/usr/bin/env node
// **حارسُ الأذونات** (قرارُ المالك ٢٣/١٢، docs/rn/PLAN.md §٧): «لا إذنَ جديداً بسبب مكتبة».
// يقرأ الأذونات من **الحزمة الناتجة نفسِها** (بعد دمج كلِّ ملفّات المكتبات) ويقارنها بأذونات التطبيق الحاليّ:
//   · إذنٌ في الحزمة الجديدة **ليس** في التطبيق الحاليّ ⇒ يسقط باسمه.
//   · إذنٌ في الحاليّ لم يدخل الجديدةَ بعد ⇒ يُطبع «لم يُنقل بعد» ولا يُسقط (النقلُ على مراحل).
//
// الاستعمال: node check-permissions.mjs <app.apk> <AndroidManifest.xml الحاليّ> <applicationId الجديد>
// يحتاج `aapt2` (من ANDROID_HOME/build-tools) — وغيابُه يُسقط باسمه، لا يمرّ صامتاً.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const [apk, referenceManifest, appId] = process.argv.slice(2);
if (!apk || !referenceManifest || !appId) {
  console.error('الاستعمال: check-permissions.mjs <app.apk> <AndroidManifest.xml الحاليّ> <applicationId>');
  process.exit(2);
}
for (const f of [apk, referenceManifest]) {
  if (!existsSync(f)) {
    console.error(`✗ الملفُّ غيرُ موجود: ${f}`);
    process.exit(2);
  }
}

function findAapt2() {
  const home = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!home) return null;
  const dir = path.join(home, 'build-tools');
  if (!existsSync(dir)) return null;
  const versions = readdirSync(dir).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  for (const v of versions) {
    const bin = path.join(dir, v, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2');
    if (existsSync(bin)) return bin;
  }
  return null;
}

const aapt2 = findAapt2();
if (!aapt2) {
  console.error('✗ لا aapt2 (ANDROID_HOME/build-tools) — الأذوناتُ لم تُقَس.');
  process.exit(2);
}

const dump = execFileSync(aapt2, ['dump', 'permissions', apk], { encoding: 'utf8' });
const inApk = new Set();
for (const m of dump.matchAll(/uses-permission(?:-sdk-\d+)?:\s+name='([^']+)'/g)) inApk.add(m[1]);

const reference = new Set();
for (const m of readFileSync(referenceManifest, 'utf8').matchAll(/<uses-permission(?:-sdk-\d+)?\s[^>]*android:name="([^"]+)"/g)) {
  reference.add(m[1]);
}
if (reference.size === 0) {
  console.error(`✗ لم يُقرأ إذنٌ واحدٌ من المرجع ${referenceManifest} — المقارنةُ بلا مرجعٍ لا تُعدّ قياساً.`);
  process.exit(2);
}

// إذنٌ يصنعه النظامُ للتطبيق نفسِه (اسمُه يبدأ بمعرّف الحزمة) ليس إذناً يُطلب من المستخدم ولا من النظام
const own = (p) => p.startsWith(`${appId}.`);

const extra = [...inApk].filter((p) => !own(p) && !reference.has(p)).sort();
const kept = [...inApk].filter((p) => !own(p) && reference.has(p)).sort();
const pending = [...reference].filter((p) => !inApk.has(p)).sort();

console.log(`الأذوناتُ في الحزمة (${kept.length + extra.length}):`);
for (const p of kept) console.log(`  ✓ ${p}`);
for (const p of extra) console.log(`  ✗ ${p} — ليس في التطبيق الحاليّ`);
if (pending.length) {
  console.log(`لم تُنقل بعد (${pending.length} من ${reference.size}):`);
  for (const p of pending) console.log(`  · ${p}`);
}

if (extra.length) {
  console.error(`\n✗ ${extra.length} إذنٌ جديدٌ دخل بسبب مكتبة — يُعرض على المالك بسببه أو تُنزع المكتبة.`);
  process.exit(1);
}
console.log('\n✓ لا إذنَ جديداً.');
