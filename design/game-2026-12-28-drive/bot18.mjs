// bot18.mjs <عدد الرحلات> — القائدُ الآليّ يكمل رحلاتٍ كاملةً بلا شاشة: أتصل كلُّها؟ وبكم نجمة؟ وكم تطول؟
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const S = 'C:/Users/loly3/AppData/Local/Temp/claude/s/419425791209/scratchpad/board18/';
const ctx = vm.createContext({ console, Math, Float32Array, module: { exports: {} } });
vm.runInContext(readFileSync(S + 'world.js', 'utf8') + '\n' + readFileSync(S + 'drive.js', 'utf8') + '\nthis.Drive=Drive;', ctx);
const n = +process.argv[2] || 12; let ok = 0; const time = [], stars = [], why = {};
for (let k = 0; k < n; k++) {
  const g = new ctx.Drive(3 + k * 7); let t = 0, t0 = null; const ev = {};
  while (t < 400 && g.phase !== 'rated') { if (g.phase === 'ask') { g.accept(); t0 = t; } g.auto(); g.step(1 / 60); t += 1 / 60; for (const [e, x] of g.ev) { ev[e] = (ev[e] || 0) + 1; if (e === 'cut') why[x] = (why[x] || 0) + 1; } g.ev = []; }
  if (g.phase === 'rated') { ok++; time.push(t - t0); stars.push(g.stars); } else console.log('✗ لم تكتمل', k, g.phase, 'سرعة', g.car.v.toFixed(1), 'باقٍ', g.left?.toFixed(0), JSON.stringify(ev), g.car.x.toFixed(0), g.car.z.toFixed(0));
}
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(`اكتملت ${ok}/${n} · المدّة ${avg(time)} ث (${Math.min(...time).toFixed(0)}–${Math.max(...time).toFixed(0)}) · النجوم ${avg(stars)} · ما نقّصها:`, why);
const g = new ctx.Drive(7); console.log('مثلّثات المدينة:', g.city.g.v.length / 36, 'والظلال:', g.city.sh.v.length / 36);
