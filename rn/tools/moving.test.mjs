// node --experimental-strip-types tools/moving.test.mjs — أتُغلق اللعبةُ والسيّارةُ تمشي، وتبقى وصاحبُها جالس؟
import assert from 'node:assert/strict';

import { motionWatch } from '../apps/captain/src/moving.ts';

const M = 1 / 111_195;
/** يمشي شمالاً بـ`v` م/ث ويقول الهاتفُ `told` */
const drive = (v, told, accuracy = 8, step = 1, n = 6) => {
  const watch = motionWatch();
  return Array.from({ length: n }, (_, i) => watch({ lat: 31.95 + v * i * step * M, lng: 35.93, speed: told, accuracy, at: i * step * 1000 }));
};

assert.deepEqual(drive(12, 12).slice(0, 3), [false, true, true], 'سيّارةٌ يقول الهاتفُ سرعتَها: من الالتقاط الثاني');
assert.ok(drive(12, null).includes(true), 'سيّارةٌ لا يقول الهاتفُ سرعتَها: من المسافة');
assert.ok(drive(12, 0).includes(true), 'والهاتفُ يقول صفراً وهي تمشي');
assert.ok(!drive(0, 0).includes(true), 'واقف');
assert.ok(!drive(1.4, 1.4).includes(true), 'ماشٍ على قدميه');
assert.ok(!drive(60, 0, 400).includes(true), 'قفزُ التقاطٍ داخل مبنى (دقّتُه 400 متر) ليس سيراً');
const watch = motionWatch();
const at = (speed, i) => watch({ lat: 31.95, lng: 35.93, speed, accuracy: 400, at: i * 1000 });
assert.deepEqual([at(9, 0), at(0, 1), at(9, 2), at(9, 3)], [false, false, false, true], 'قراءةٌ شاذّةٌ واحدة لا تكفي');
console.log('✓ الحركة: 7 حالات');
