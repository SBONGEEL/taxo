// node --experimental-strip-types tools/steady.test.mjs — أتنقل قراءةُ البرج كابتناً واقفاً؟
import assert from 'node:assert/strict';

import { steady } from '../apps/captain/src/steady-fix.ts';

const KM = 1 / 111.195;
const fix = (km, accuracy, seconds) => ({
  coords: { latitude: 31.95 + km * KM, longitude: 35.93, heading: NaN, speed: null, accuracy, altitude: null, altitudeAccuracy: null },
  timestamp: seconds * 1000,
});
const at = (position) => Math.round((position.coords.latitude - 31.95) / KM * 100) / 100;

// واقفٌ وGPS دقيق، ثمّ برجٌ على ٧ كم خطؤه كيلومتران، ثمّ GPS
assert.equal(at(steady(fix(0, 10, 0))), 0);
assert.equal(at(steady(fix(7, 2000, 15))), 0, 'قراءةُ البرج لا تنقله');
assert.equal(at(steady(fix(0.02, 12, 30))), 0.02);
// تحت سقف: برجٌ يحوي مكانَه ⇐ الدقيقُ يبقى ووقتُه يتجدّد
const kept = steady(fix(1.2, 1800, 200));
assert.equal(at(kept), 0.02);
assert.equal(kept.timestamp, 200_000, 'ما زال هنا — ووقتُه حديث');
// انتقل حقّاً بلا قمر: بعد أربع دقائق يُصدَّق التقريبيّ
assert.equal(at(steady(fix(9, 1500, 300))), 0.02);
assert.equal(at(steady(fix(9, 1500, 460))), 9);
// والدقيقةُ تُؤخذ فوراً مهما بعُدت
assert.equal(at(steady(fix(3, 8, 461))), 3);
// هاتفٌ لا يعطي إلا التقريبيّ: الأحدثُ دائماً كما كان
steady(fix(3, 900, 1000));
assert.equal(at(steady(fix(20, 900, 1300))), 20);
assert.equal(at(steady(fix(26, 900, 1310))), 26);
console.log('✓ موقعُ الكابتن لا يقفز');
