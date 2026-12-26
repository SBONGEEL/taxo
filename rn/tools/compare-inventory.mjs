// **مقارنةُ الجرد بالنسخة الجديدة — آليّاً** (أمرُ المالك ٢٥/١٢ الثاني، البند ٦: «ثم مقارنة الجرد كله بالتطبيقين القديمين»).
//
//     node rn/tools/compare-inventory.mjs          # يكتب docs/rn/COVERAGE.md ويطبع الخلاصة
//
// **ما تقيسه**: لكلِّ بندٍ في `docs/rn/inventory.json` (الشاشاتُ من `PROGRESS.md`، والنصوصُ، وأبوابُ الخادم، ومفاتيحُ الإدارة،
// والأحداثُ المباشرة، ومفاتيحُ الحفظ، وأكوادُ الأخطاء المعامَلة بأسمائها، والأزرارُ بأسمائها، والأصواتُ والقنواتُ والودجاتُ والروابطُ) —
// **أهو حاضرٌ في شيفرة النسخة الجديدة؟** والحضورُ ثلاثُ درجات:
//   · «في شاشاتها»: النصُّ أو الاسمُ مكتوبٌ في `rn/apps/<التطبيق>` نفسِه.
//   · «منقولٌ يُستعمل»: في ملفٍّ منقولٍ حرفاً (`packages/core/ported`) **تصله** شاشاتُ النسخة الجديدة باستيرادٍ فعليّ.
//   · «غائب»: لا هذا ولا ذاك.
//
// **وما لا تقيسه — ويُقال**: الحضورُ في الشيفرة **ليس تجربةً على الهاتف**؛ عدّادُ «مجرَّبة» في `PROGRESS.md` وحدَه يقول ذلك.
// والأزرارُ بلا اسمٍ مكتوبٍ (أيقونةٌ وحدَها) لا تُقاس آليّاً وتُعدّ «لا تُقاس». ولا شيءَ هنا يُحرَّر بيد.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rn = join(root, 'rn');
const inventory = JSON.parse(readFileSync(join(root, 'docs/rn/inventory.json'), 'utf8'));

const APPS = {
  rider: { name: 'الراكب', dir: join(rn, 'apps/rider'), original: join(root, 'customer-app/src'), ported: join(rn, 'packages/core/ported/rider'), bridges: [join(rn, 'packages/core/bridge/rider'), join(rn, 'packages/core/bridge')] },
  captain: { name: 'الكابتن', dir: join(rn, 'apps/captain'), original: join(root, 'driver-app/src'), ported: join(rn, 'packages/core/ported/captain'), bridges: [join(rn, 'packages/core/bridge/captain'), join(rn, 'packages/core/bridge')] },
};

const read = (file) => readFileSync(file, 'utf8');
const isFile = (file) => existsSync(file) && statSync(file).isFile();

function walk(dir, keep, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'build' || entry.name === '.gradle' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, keep, out);
    else if (keep(entry.name)) out.push(full);
  }
  return out;
}
const isCode = (name) => /\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts');

/** ملفٌّ من مسارٍ بلا امتداد */
function withExt(base) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) if (isFile(candidate)) return candidate;
  return null;
}

/** ما يستورده ملفّ — حتى الاستيرادُ المؤجَّل */
function importsOf(source) {
  const found = new Set();
  const patterns = [/from\s+['"]([^'"]+)['"]/g, /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g, /require\(\s*['"]([^'"]+)['"]\s*\)/g, /^\s*import\s+['"]([^'"]+)['"]/gm];
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) found.add(match[1]);
  return [...found];
}

/** الملفّاتُ التي تصلها شاشاتُ التطبيق باستيرادٍ فعليّ (التطبيقُ نفسُه + المنقول + الجسر) */
function reachable(app) {
  const start = [join(app.dir, 'App.tsx'), join(app.dir, 'index.ts'), ...walk(join(app.dir, 'src'), isCode)].filter(isFile);
  const seen = new Set(start);
  const queue = [...start];
  while (queue.length > 0) {
    const file = queue.pop();
    for (const spec of importsOf(read(file))) {
      let target = null;
      if (spec.startsWith('.')) target = withExt(resolve(dirname(file), spec));
      else if (spec.startsWith('@/')) {
        const rest = spec.slice(2);
        for (const base of [app.ported, ...app.bridges]) {
          target = withExt(join(base, rest));
          if (target) break;
        }
      }
      if (target && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return [...seen];
}

const normalize = (path) =>
  path
    .replace(/\$\{[^}]*\}/g, '{}')
    .replace(/\{[^}]*\}/g, '{}')
    .replace(/\?.*$/, '')
    .replace(/\/$/, '');

const METHOD = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', del: 'DELETE', delete: 'DELETE', blob: 'GET' };

/** نداءاتُ الخادم في ملفّ: الفعلُ والمسارُ واسمُ الدالّة المصدَّرة التي تحويه (إن وُجدت) */
function callsIn(source) {
  const calls = [];
  // حدودُ التصريحات المصدَّرة — ليُنسب النداءُ إلى دالّته
  const heads = [...source.matchAll(/export\s+(?:async\s+)?(?:const|function)\s+([A-Za-z0-9_$]+)/g)].map((m) => ({ at: m.index, name: m[1] }));
  const ownerAt = (index) => {
    let owner = null;
    for (const head of heads) if (head.at <= index) owner = head.name;
    return owner;
  };
  const pattern = /\bapi\s*\.\s*(get|post|put|patch|del|delete|blob|upload[A-Za-z]*|form[A-Za-z]*)\s*(?:<[^;]*?>)?\s*\(\s*([`'"])([^`'"]+)\2/gs;
  for (const match of source.matchAll(pattern)) {
    const verb = match[1];
    calls.push({ method: METHOD[verb] ?? 'POST', path: normalize(match[3]), owner: ownerAt(match.index) });
  }
  return calls;
}

/** الوحداتُ الأصليّةُ التي يربطها التطبيقُ فعلاً: كلُّ ما في `rn/modules` ناقصاً ما يستثنيه `expo.autolinking.exclude` */
function linkedModules(app) {
  const manifest = JSON.parse(read(join(app.dir, 'package.json')));
  const excluded = new Set(manifest.expo?.autolinking?.exclude ?? []);
  const base = join(rn, 'modules');
  return readdirSync(base, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !excluded.has(entry.name))
    .map((entry) => join(base, entry.name));
}

/** ما تبنيه وحدةٌ مربوطةٌ من ملفّات أندرويد في التطبيق الحاليّ **كما هي** — يُقرأ من `build.gradle` نفسِه:
 *  `legacyMain` (من أين)، `notPorted` (ما لا يُنقل)، وما يستثنيه نسخُ الموارد. */
function legacyNative(app, modules) {
  const out = { javaText: '', raw: new Set(), resNames: new Set(), plugins: new Set() };
  const appRoot = resolve(app.original, '..');
  for (const dir of modules) {
    const gradle = join(dir, 'android/build.gradle');
    if (!isFile(gradle)) continue;
    const source = read(gradle);
    const from = source.match(/def legacyMain = file\("\$projectDir\/([^"]+)"\)/);
    if (!from) continue;
    const legacyMain = resolve(join(dir, 'android'), from[1]);
    if (!legacyMain.startsWith(appRoot)) continue;
    const block = source.match(/def notPorted = \[([\s\S]*?)\n\]/);
    const skipped = new Set(block ? [...block[1].matchAll(/^\s*'([A-Za-z0-9_]+)'/gm)].map((m) => m[1]) : []);
    const include = source.match(/include '([^']+)\/\*\.java'/);
    const javaDir = include ? join(legacyMain, 'java', include[1]) : null;
    if (javaDir && existsSync(javaDir)) {
      for (const entry of readdirSync(javaDir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.java')) continue;
        const name = entry.name.replace(/\.java$/, '');
        if (skipped.has(name)) continue;
        out.javaText += `${read(join(javaDir, entry.name))}\n`;
        if (name.endsWith('Plugin')) out.plugins.add(name.replace(/Plugin$/, ''));
      }
    }
    // ملفّاتٌ منفردةٌ من نكهةٍ أخرى (`include '…/XPlugin.java'`)
    for (const single of source.matchAll(/include '[^']*\/([A-Za-z0-9_]+)Plugin\.java'/g)) out.plugins.add(single[1]);
    const resExcluded = new Set([...source.matchAll(/exclude '([^']+\.xml)'/g)].map((m) => m[1]));
    const resDir = join(legacyMain, 'res');
    for (const file of walk(resDir, () => true)) {
      const rel = relative(resDir, file).replaceAll('\\', '/');
      if (resExcluded.has(rel)) continue;
      const base = rel.split('/').pop();
      if (rel.startsWith('raw/')) out.raw.add(base);
      out.resNames.add(base.replace(/\.[a-z0-9]+$/, ''));
    }
  }
  return out;
}

/** أفي `packages/core/sounds` نغمةٌ بالاسم نفسِه؟ — `taxo2_captain_arrived_3.ogg` ⇐ `tones2/arrived_3.mp3`، و`taxo_notify.ogg` ⇐ `notify.mp3`.
 *  المطابقةُ بالكلمات: كلُّ كلمات الملفّ هنا في اسم الأصل، والرقمُ (إن وُجد) هو نفسُه. */
function inAppTones() {
  const base = join(rn, 'packages/core/sounds');
  const words = (name) => name.replace(/\.[a-z0-9]+$/, '').split(/[_-]/).filter(Boolean);
  const list = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => words(entry.name)) : []);
  const second = list(join(base, 'tones2'));
  const first = [...list(join(base, 'tones')), ...list(base)];
  return (original) => {
    const isSecond = original.startsWith('taxo2_');
    const want = words(original.replace(/^taxo2?_/, ''));
    const number = want.find((word) => /^\d+$/.test(word)) ?? null;
    return (isSecond ? second : first).some((have) => have.every((word) => want.includes(word)) && (have.find((word) => /^\d+$/.test(word)) ?? null) === number);
  };
}

/** ما يقول الجسرُ إنه مبنيّ من وظائف الغلاف (`bridge/capacitor/core.ts`): قائمةُ الكابتن، و`BUILT_PLUGINS` بشرط كلٍّ منها. */
function bridgePlugins(key) {
  const source = read(join(rn, 'packages/core/bridge/capacitor/core.ts'));
  const built = new Set();
  const captain = source.match(/const CAPTAIN_PLUGINS[^=]*=\s*new Set\(\[([\s\S]*?)\]\)/);
  if (captain && key === 'captain') for (const match of captain[1].matchAll(/^\s*'([A-Za-z0-9_]+)'/gm)) built.add(match[1]);
  const rider = source.match(/const RIDER_PLUGINS[^=]*=\s*new Set\(\[([\s\S]*?)\]\)/);
  if (rider && key === 'rider') for (const match of rider[1].matchAll(/^\s*'([A-Za-z0-9_]+)'/gm)) built.add(match[1]);
  const table = source.match(/const BUILT_PLUGINS[^\n]*=\s*\{\n([\s\S]*?)\n\};/);
  if (table) {
    for (const match of table[1].matchAll(/^\s*([A-Za-z0-9_]+):\s*(.+),\s*$/gm)) {
      // `shellApp !== 'captain'` = في تطبيق الراكب وحدَه
      if (match[2].includes("shellApp !== 'captain'") && key === 'captain') continue;
      built.add(match[1]);
    }
  }
  // ما يضبط **صفحةَ الويب** في الغلاف الحاليّ (حواشيها، تكبيرُ نصّها، تثبيتُ مخزنها) — لا صفحةَ ويب هنا فلا مقابلَ يُطلب
  // (السببُ مكتوبٌ عند كلٍّ منها في `notPorted` بـ`modules/taxo-captain-native/android/build.gradle`)
  const webShellOnly = new Set(['SystemBars', 'TextZoom', 'SecureFlush']);
  return { built, webShellOnly };
}

function compareApp(key) {
  const app = APPS[key];
  const inv = inventory.apps[key];
  const appFiles = [join(app.dir, 'App.tsx'), ...walk(join(app.dir, 'src'), isCode)].filter(isFile);
  const reach = reachable(app);
  const appText = appFiles.map(read).join('\n');
  const reachText = reach.map(read).join('\n');
  const reachPorted = new Set(reach.filter((file) => file.startsWith(app.ported)).map((file) => relative(app.ported, file).replaceAll('\\', '/')));
  const portedText = new Map();
  const portedOf = (file) => {
    for (const candidate of [file, `${file}.ts`, `${file}.tsx`]) {
      if (reachPorted.has(candidate)) {
        if (!portedText.has(candidate)) portedText.set(candidate, read(join(app.ported, candidate)));
        return portedText.get(candidate);
      }
    }
    return null;
  };

  const groups = [];
  const absent = {};
  const add = (group, counts, missing) => {
    groups.push({ group, ...counts });
    if (missing && missing.length > 0) absent[group] = missing;
  };

  // ——— النصوص
  const byFile = new Map();
  const text = { app: 0, ported: 0, absent: 0 };
  const missingTexts = [];
  for (const item of inv.texts) {
    let where = 'absent';
    if (appText.includes(item.text)) where = 'app';
    else if ((item.files ?? []).some((file) => (portedOf(file) ?? '').includes(item.text))) where = 'ported';
    text[where] += 1;
    if (where === 'absent') missingTexts.push(`${item.text.replaceAll('\n', ' ')} — ${(item.files ?? []).join('، ')}`);
    for (const file of item.files ?? []) {
      const row = byFile.get(file) ?? { total: 0, app: 0, ported: 0, absent: 0 };
      row.total += 1;
      row[where] += 1;
      byFile.set(file, row);
    }
  }
  add('نصّ', { total: inv.texts.length, app: text.app, ported: text.ported, absent: text.absent, unmeasured: 0 }, missingTexts);

  // ——— أبوابُ الخادم: من يناديها في الأصل، وهل تصله النسخةُ الجديدة
  const originalCalls = new Map();
  for (const file of walk(app.original, isCode)) {
    const rel = relative(app.original, file).replaceAll('\\', '/');
    for (const call of callsIn(read(file))) {
      const id = `${call.method} ${call.path}`;
      const list = originalCalls.get(id) ?? [];
      list.push({ file: rel, owner: call.owner });
      originalCalls.set(id, list);
    }
  }
  const newDirect = new Set(appFiles.flatMap((file) => callsIn(read(file)).map((call) => `${call.method} ${call.path}`)));
  const usedName = (name, definedIn) => {
    const word = new RegExp(`\\b${name.replace(/[$]/g, '\\$')}\\b`);
    return reach.some((file) => {
      const rel = file.startsWith(app.ported) ? relative(app.ported, file).replaceAll('\\', '/') : null;
      if (rel === definedIn) return false;
      return word.test(read(file));
    });
  };
  const endpoint = { app: 0, ported: 0, absent: 0, unmeasured: 0 };
  const missingEndpoints = [];
  const unknownEndpoints = [];
  const nameCache = new Map();
  for (const raw of inv.endpoints) {
    const [method, ...rest] = raw.split(' ');
    const id = `${method} ${normalize(rest.join(' '))}`;
    if (newDirect.has(id)) {
      endpoint.app += 1;
      continue;
    }
    const callers = originalCalls.get(id);
    if (!callers) {
      endpoint.unmeasured += 1;
      unknownEndpoints.push(raw);
      continue;
    }
    const used = callers.some((caller) => {
      if (caller.owner === null) return reachPorted.has(caller.file);
      const cacheKey = `${caller.file}#${caller.owner}`;
      if (!nameCache.has(cacheKey)) nameCache.set(cacheKey, usedName(caller.owner, caller.file));
      return nameCache.get(cacheKey);
    });
    if (used) endpoint.ported += 1;
    else {
      endpoint.absent += 1;
      missingEndpoints.push(`${raw} — ${[...new Set(callers.map((caller) => caller.owner ?? caller.file))].join('، ')}`);
    }
  }
  add('باب خادم', { total: inv.endpoints.length, ...endpoint }, [...missingEndpoints, ...unknownEndpoints.map((raw) => `${raw} — (لم يُعرف نداؤه في الأصل آليّاً)`)]);

  // ——— ما يُعرف باسمه في الشيفرة
  const byName = (group, names) => {
    const counts = { app: 0, ported: 0, absent: 0, unmeasured: 0 };
    const missing = [];
    for (const name of names) {
      if (appText.includes(name)) counts.app += 1;
      else if (reachText.includes(name)) counts.ported += 1;
      else {
        counts.absent += 1;
        missing.push(name);
      }
    }
    add(group, { total: names.length, ...counts }, missing);
  };
  byName('مفتاح إدارة يقرؤه التطبيق', Object.entries(inv.features).filter(([, files]) => files.length > 0).map(([flag]) => flag));
  byName('حدث مباشر', inv.events);
  byName('حفظ على الجهاز', inv.storage);
  byName('كود خطأ يعامله باسمه', inv.handledCodes);

  // ——— الأزرارُ والخاناتُ والروابط: باسمها المكتوب
  const action = { app: 0, ported: 0, absent: 0, unmeasured: 0 };
  const missingActions = [];
  for (const item of inv.actions) {
    const label = (item.label ?? '').split(' / ')[0].trim();
    if (label.length < 2 || /[{}‹›]/.test(label)) {
      action.unmeasured += 1;
      continue;
    }
    if (appText.includes(label)) action.app += 1;
    else {
      const file = item.id.split('#')[0];
      if ((portedOf(file) ?? '').includes(label)) action.ported += 1;
      else {
        action.absent += 1;
        missingActions.push(`${item.kind} «${label}» — ${file}`);
      }
    }
  }
  add('زرٌّ أو خانةٌ أو رابط', { total: inv.actions.length, ...action }, missingActions);

  // ——— الأصليّ: الأصواتُ والقنواتُ والودجاتُ والروابطُ العميقة والوظائف
  // **من أين يُقرأ** (ولا قائمةَ تُكتب بيد): الوحداتُ الأصليّةُ التي يربطها التطبيقُ فعلاً (`rn/modules` ناقصاً ما يستثنيه
  // `package.json`)، **وما تبنيه وحدةٌ منها من ملفّات أندرويد في التطبيق الحاليّ كما هي** (`legacyMain` و`notPorted` في `build.gradle`) —
  // فالقناةُ التي يعرّفها ملفُّ Java منقولٌ حاضرةٌ في الحزمة وإن لم يُكتب اسمُها في `rn/` قطّ.
  const modules = linkedModules(app);
  const legacy = legacyNative(app, modules);
  const nativeFiles = [
    ...modules.flatMap((dir) => walk(dir, (name) => /\.(kt|java|xml|ts|tsx|json)$/.test(name))),
    ...walk(join(rn, 'packages/core/src'), isCode),
    ...walk(join(rn, 'packages/core/bridge'), isCode),
    join(app.dir, 'app.config.ts'),
  ].filter(isFile);
  const nativeText = `${nativeFiles.map(read).join('\n')}\n${legacy.javaText}\n${appText}`;
  const tones = inAppTones();
  const bridge = bridgePlugins(key);
  const native = (group, names, where) => {
    const counts = { app: 0, ported: 0, absent: 0, unmeasured: 0 };
    const missing = [];
    for (const name of names) {
      const at = where(name);
      counts[at] += 1;
      if (at === 'absent') missing.push(name);
    }
    add(group, { total: names.length, ...counts }, missing);
  };
  // الصوت: «في شاشاتها» = الملفُّ الأصليُّ نفسُه في الحزمة (يعزفه النظامُ مع الإشعار والتطبيقُ مغلق)؛
  // «منقولٌ يُستعمل» = النغمةُ نفسُها حاضرةٌ **داخل التطبيق وحدَه** (`packages/core/sounds`) — تُعزف وهو مفتوح، ولا صوتَ إشعارٍ بها بعد
  native('صوت', inv.native.sounds, (name) => (legacy.raw.has(name) ? 'app' : tones(name) ? 'ported' : 'absent'));
  native('قناة إشعار', inv.native.channels, (name) => (nativeText.includes(`"${name}"`) || nativeText.includes(`'${name}'`) ? 'app' : 'absent'));
  native('ودجة', inv.native.widgets, (name) => (legacy.resNames.has(name) || nativeText.includes(name) ? 'app' : 'absent'));
  // الرابط: حاضرٌ إن كُتب بنصّه؛ وإن سُجّل مخطَّطُه وحدَه في بيان التطبيق فمسارُه «لا يُقاس» (لا يُعرف آليّاً أيُعالَج)
  native('رابط عميق', inv.native.links, (name) => {
    const literal = name.replace(/\/$/, '');
    if (nativeText.includes(literal) || reachText.includes(literal)) return 'app';
    const scheme = name.split('://')[0];
    if (scheme !== 'https' && scheme !== 'http' && nativeText.includes(`'${scheme}'`)) return 'unmeasured';
    return 'absent';
  });
  // الوظيفة: ما يقول الجسرُ نفسُه إنه مبنيّ (`bridge/capacitor/core.ts`) — لا البحثُ عن الاسم (فـ«Permissions» كلمةٌ في كلِّ مكان)
  native('وظيفة أصليّة', [...new Set(inv.native.plugins.map((plugin) => plugin.name))], (name) => {
    if (bridge.built.has(name)) return 'app';
    if (bridge.webShellOnly.has(name)) return 'unmeasured';
    if (legacy.plugins.has(name)) return 'ported';
    return 'absent';
  });

  // ——— جدولُ الملفّات الأصليّة: كم من نصوص كلِّ ملفٍّ حاضر
  const files = [...byFile.entries()]
    .map(([file, row]) => ({ file, ...row, present: row.app + row.ported }))
    .sort((a, b) => b.absent - a.absent || a.file.localeCompare(b.file));

  return { key, name: app.name, groups, absent, files, reachCount: reach.length, appFiles: appFiles.length };
}

/** عدّادُ الشاشات من PROGRESS.md — كما يعدّه count_progress.py (يُقرأ ناتجُه إن وُجد في السطر الأوّل للجدول) */
function screensLine() {
  const progress = read(join(root, 'docs/rn/PROGRESS.md'));
  const rows = progress.split('\n').filter((line) => /^\| (الراكب|الكابتن) \| \d+ \|/.test(line));
  return rows;
}

const results = Object.keys(APPS).map(compareApp);
const lines = [];
lines.push('# مقارنةُ الجرد بالنسخة الجديدة — آليّاً');
lines.push('');
lines.push('> **يُولَّد بـ`node rn/tools/compare-inventory.mjs` ولا يُحرَّر بيد.** يقيس **حضورَ البند في شيفرة النسخة الجديدة** لا تجربتَه على الهاتف —');
lines.push('> «مجرَّبة» عدّادُها في `PROGRESS.md` وحدَه. «في شاشاتها» = مكتوبٌ في `rn/apps`؛ «منقولٌ يُستعمل» = في ملفٍّ منقولٍ حرفاً تصله الشاشاتُ باستيراد؛');
lines.push('> «غائب» = لا هذا ولا ذاك؛ «لا يُقاس» = لا اسمَ مكتوباً يُبحث عنه (زرٌّ بأيقونةٍ وحدَها، أو بابٌ لم يُعرف نداؤه).');
lines.push('>');
lines.push('> **وفي الأصليّ** (الصوت والقناة والودجة والوظيفة): «في شاشاتها» = **مبنيٌّ في الحزمة** — ملفٌّ أصليٌّ من التطبيق الحاليّ تبنيه وحدةٌ مربوطةٌ كما هو،');
lines.push('> أو وظيفةٌ يقول الجسرُ إنها مبنيّة؛ «منقولٌ يُستعمل» للصوت = **النغمةُ نفسُها داخل التطبيق وحدَه** (تُعزف وهو مفتوح، ولا صوتَ إشعارٍ بها بعد)،');
lines.push('> وللوظيفة = ملفُّها مبنيٌّ في الحزمة والجسرُ لا يناديه بعد. ووظائفُ صفحة الويب في الغلاف الحاليّ (حواشيها وتكبيرُ نصّها وتثبيتُ مخزنها) «لا تُقاس»: لا صفحةَ ويب هنا.');
lines.push('');
const screens = screensLine();
if (screens.length > 0) {
  lines.push('## الشاشات (من `PROGRESS.md`)');
  lines.push('');
  lines.push('| التطبيق | مبنيّة | مجرَّبة على الهاتف | منها جزئيّاً | لم تُبنَ | من |');
  lines.push('|---|---|---|---|---|---|');
  lines.push(...screens);
  lines.push('');
}
for (const result of results) {
  lines.push(`## ${result.name}`);
  lines.push('');
  lines.push(`ملفّاتُ شاشاته ${result.appFiles} · وما تصله باستيراد (مع المنقول والجسر) ${result.reachCount}.`);
  lines.push('');
  lines.push('| البند | في الجرد | في شاشاتها | منقولٌ يُستعمل | غائب | لا يُقاس | الحاضر ٪ |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const group of result.groups) {
    const measured = group.total - group.unmeasured;
    const percent = measured > 0 ? Math.round(((group.app + group.ported) / measured) * 100) : 0;
    lines.push(`| ${group.group} | ${group.total} | ${group.app} | ${group.ported} | ${group.absent} | ${group.unmeasured} | ${percent}٪ |`);
  }
  lines.push('');
  lines.push('### الملفّاتُ الأصليّة بنصوصها — الأكثرُ غياباً أوّلاً');
  lines.push('');
  lines.push('| الملفُّ في التطبيق الحاليّ | نصوصُه | حاضر | غائب |');
  lines.push('|---|---|---|---|');
  for (const file of result.files.filter((row) => row.absent > 0)) lines.push(`| \`${file.file}\` | ${file.total} | ${file.present} | ${file.absent} |`);
  lines.push('');
  lines.push(`ملفّاتٌ نصوصُها كلُّها حاضرة: ${result.files.filter((row) => row.absent === 0).length} من ${result.files.length}.`);
  lines.push('');
  for (const [group, missing] of Object.entries(result.absent)) {
    lines.push(`### الغائب — ${group} (${missing.length})`);
    lines.push('');
    for (const item of missing) lines.push(`- ${item.replaceAll('|', '/')}`);
    lines.push('');
  }
}
writeFileSync(join(root, 'docs/rn/COVERAGE.md'), `${lines.join('\n')}\n`);

for (const result of results) {
  console.log(`— ${result.name} (ملفّاتُ شاشاته ${result.appFiles}، يصل ${result.reachCount})`);
  for (const group of result.groups) {
    const measured = group.total - group.unmeasured;
    const percent = measured > 0 ? Math.round(((group.app + group.ported) / measured) * 100) : 0;
    console.log(`  ${group.group}: ${group.app + group.ported} من ${measured} (${percent}٪) · غائب ${group.absent} · لا يُقاس ${group.unmeasured}`);
  }
}
console.log('✓ docs/rn/COVERAGE.md');
