#!/usr/bin/env node
// **حارسُ ألوان الخريطة** — `rn/packages/core/src/map-tokens.ts` يساوي رموزَ `--t2-map-*` في `taxo2/tokens.css`
// للتطبيقَين الحاليَّين، نهاراً وليلاً. الويبُ يقرأ الرموزَ من الصفحة؛ النسخةُ الجديدةُ تكتبها — فهذا ما يمنع افتراقَهما صامتَين.
//
// **الظهورُ الأوّلُ للرمز في الملفّ نهارُه، والثاني ليلُه** (هكذا يُكتب `tokens.css`)؛ رمزٌ لم يظهر مرّتَين يُسقط الحارسَ باسمه.
//
// الاستعمال (من أيِّ مجلّد): node rn/tools/check-map-tokens.mjs

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');

const TOKENS = {
  land: '--t2-map-land',
  park: '--t2-map-park',
  water: '--t2-map-water',
  building: '--t2-map-building',
  road: '--t2-map-road',
  roadMinor: '--t2-map-road-minor',
  label: '--t2-map-label',
  labelMinor: '--t2-map-label-minor',
  halo: '--t2-map-label-halo',
  route: '--t2-map-route',
};

const failures = [];

function cssValues(file) {
  const css = readFileSync(path.join(repo, file), 'utf8');
  const out = { light: {}, dark: {} };
  for (const [key, token] of Object.entries(TOKENS)) {
    const found = [...css.matchAll(new RegExp(`^\\s*${token}:\\s*([^;]+);`, 'gm'))].map((m) => m[1].trim().toLowerCase());
    if (found.length < 2) {
      failures.push(`${file}: ${token} ظهر ${found.length} مرّةً — يُنتظر نهارٌ وليل`);
      continue;
    }
    out.light[key] = found[0];
    out.dark[key] = found[1];
  }
  return out;
}

function tsValues() {
  const file = 'rn/packages/core/src/map-tokens.ts';
  const ts = readFileSync(path.join(repo, file), 'utf8');
  const out = {};
  for (const scheme of ['light', 'dark']) {
    const block = ts.match(new RegExp(`\\n  ${scheme}: \\{([\\s\\S]*?)\\n  \\},`));
    if (!block) {
      failures.push(`${file}: لا كتلةَ «${scheme}»`);
      continue;
    }
    out[scheme] = Object.fromEntries(
      [...block[1].matchAll(/^\s*(\w+): '([^']+)',/gm)].map((m) => [m[1], m[2].toLowerCase()]),
    );
  }
  return out;
}

const ours = tsValues();
let measured = 0;
for (const file of ['customer-app/src/taxo2/tokens.css', 'driver-app/src/taxo2/tokens.css']) {
  const theirs = cssValues(file);
  for (const scheme of ['light', 'dark']) {
    for (const key of Object.keys(TOKENS)) {
      const want = theirs[scheme][key];
      const have = ours[scheme]?.[key];
      if (want === undefined) continue;
      measured += 1;
      if (have !== want) failures.push(`${scheme}.${key}: هنا «${have ?? 'غائب'}» وفي ${file} «${want}»`);
    }
  }
}

console.log(`ألوانُ الخريطة: ${measured} قيمةً مقيسة.`);
if (measured === 0) {
  console.error('✗ لم تُقَس قيمةٌ واحدة — حارسٌ بلا مقيسٍ ليس أخضر.');
  process.exit(1);
}
if (failures.length) {
  for (const f of failures) console.error(`  ✗ ${f}`);
  console.error(`\n✗ ${failures.length} فرقاً بين ألوان الخريطة ورموز التطبيق الحاليّ.`);
  process.exit(1);
}
console.log('✓ ألوانُ الخريطة تطابق رموزَ التطبيق الحاليّ.');
