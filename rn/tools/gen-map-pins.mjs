#!/usr/bin/env node
// **دبابيسُ الخريطة بأيقونة نوعها** — صورُ `rn/packages/ui/assets/map-pins` و`rn/packages/ui/src/system/map-pins.ts` منها (أمرُ المالك ٣٠/١٢، ثانياً).
//
// في التطبيق القديم تُرسم لحظتَها على لوح المتصفّح (`lib/map-pin-icons.tsx`)، ولا لوحَ هنا: فتُصنع مرّةً بالرسم نفسِه — دائرةٌ وحلقةٌ وأيقونةُ
// Lucide (ISC) — لثلاث مجموعات: `open` الأماكنُ المفتوحة، `own` أماكنُ المالك، `road` بلاغاتُ الطريق؛ نهاراً وليلاً، وألوانُها من رموزنا.
//
// الاستعمال (يحتاج حزمتين لا تدخلان التطبيق):  npm i --no-save lucide-static@0.469.0 @resvg/resvg-js && node rn/tools/gen-map-pins.mjs [مجلّدُ الحزمتين]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const deps = createRequire(join(resolve(process.argv[2] ?? ROOT), 'x.js'));
const { Resvg } = deps('@resvg/resvg-js');
const icons = join(dirname(deps.resolve('lucide-static/package.json')), 'icons');

const SIZE = 26;
const RATIO = 3;
const ICON = {
  market: 'store', shop: 'shopping-bag', mall: 'shopping-cart', mosque: 'moon', church: 'church', hospital: 'hospital', clinic: 'stethoscope',
  school: 'school', university: 'graduation-cap', hotel: 'bed-double', restaurant: 'utensils', landmark: 'landmark', government: 'building-2',
  station: 'train-front', airport: 'plane', pickup: 'map-pin', other: 'map-pin', pharmacy: 'pill', bank: 'banknote', fuel: 'fuel', cafe: 'coffee',
  transport: 'bus', place: 'map-pin', works: 'construction', closed: 'octagon-x', accident: 'triangle-alert', jam: 'car',
};
const OPEN = ['hospital', 'clinic', 'pharmacy', 'university', 'school', 'mosque', 'bank', 'government', 'fuel', 'restaurant', 'cafe', 'hotel', 'mall', 'landmark', 'transport', 'shop', 'place', 'works', 'closed'];
const OWN = ['market', 'shop', 'mall', 'mosque', 'church', 'hospital', 'clinic', 'school', 'university', 'hotel', 'restaurant', 'landmark', 'government', 'station', 'airport', 'pickup', 'other', 'pharmacy', 'bank', 'fuel', 'cafe', 'transport'];
const ROAD = ['works', 'closed', 'accident', 'jam'];

const tokens = readFileSync(join(ROOT, 'packages/core/src/map-tokens.ts'), 'utf8');
const brand = readFileSync(join(ROOT, 'packages/core/src/tokens.ts'), 'utf8');
const pick = (text, name) => [...text.matchAll(new RegExp(`\\b${name}: '(#[0-9A-Fa-f]{6})'`, 'g'))].map((hit) => hit[1]);
const minor = pick(tokens, 'labelMinor');
const halo = pick(tokens, 'halo'); // نهارُ التطبيق الحاليّ، ليلُه، ونهارُ النسخة ج
const accent = pick(brand, 'accentText');
const SCHEMES = {
  light: { pin: minor[0], ring: halo[2], own: accent[0] },
  dark: { pin: minor[1], ring: halo[1], own: accent[1] },
};

function draw(category, fill, ring) {
  const svg = readFileSync(join(icons, `${ICON[category]}.svg`), 'utf8');
  const body = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
  const at = (SIZE - 14) / 2;
  const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${SIZE / 2 - 1.5}" fill="${fill}" stroke="${ring}" stroke-width="1.5"/><g transform="translate(${at} ${at}) scale(${14 / 24})" fill="none" stroke="${ring}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  return new Resvg(out, { fitTo: { mode: 'width', value: SIZE * RATIO } }).render().asPng();
}

const dir = join(ROOT, 'packages/ui/assets/map-pins');
mkdirSync(dir, { recursive: true });
const lines = { light: [], dark: [] };
for (const [scheme, c] of Object.entries(SCHEMES)) {
  if (!c.pin || !c.ring || !c.own) throw new Error(`لونٌ ناقص في ${scheme}`);
  for (const [set, list, fill] of [['open', OPEN, c.pin], ['own', OWN, c.own], ['road', ROAD, c.own]]) {
    for (const category of list) {
      const file = `${set}-${category}-${scheme}.png`;
      // ‏`@3x` تقول للهاتف كثافةَ الصورة فلا يكبّرها ثلاثاً في الذاكرة
      writeFileSync(join(dir, file.replace('.png', `@${RATIO}x.png`)), draw(category, fill, c.ring));
      lines[scheme].push(`  '${set}-${category}': require('../../assets/map-pins/${file}'),`);
    }
  }
}
writeFileSync(
  join(ROOT, 'packages/ui/src/system/map-pins.ts'),
  `// **مولَّد** — \`node rn/tools/gen-map-pins.mjs\` (وفيه الشرح). لا يُحرَّر بيد.
import type { ImageRequireSource } from 'react-native';

/* eslint-disable @typescript-eslint/no-require-imports */
export const PIN_IMAGES: Record<'light' | 'dark', Record<string, ImageRequireSource>> = {
  light: {
${lines.light.map((line) => `  ${line}`).join('\n')}
  },
  dark: {
${lines.dark.map((line) => `  ${line}`).join('\n')}
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */
`,
);
console.log('✓', lines.light.length * 2, 'دبّوساً');
