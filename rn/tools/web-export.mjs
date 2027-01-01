// **نسخةُ الآيفون من الشيفرة نفسِها** (أمرُ المالك ١/١/٢٠٢٧): يصدّر تطبيقَ الراكب للمتصفّح ويجمع ما يُخدَم تحت `/n/` على موقع التطبيق.
//
//   node rn/tools/web-export.mjs <المجلّد>      (من أيِّ مكان — وبقيم البيئة نفسِها التي يُصدَّر بها التحديثُ المباشر)
//
// والرابطُ نفسُه (`app.tajora.ly`) ينقل الآيفونَ إليها (`customer-app/index.html`) — فالأيقونةُ القديمةُ والجلسةُ كما هما.

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/n';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'apps/rider');
const out = resolve(process.argv[2] ?? '');
const build = process.env.EXPO_PUBLIC_TAXO_VERSION_CODE;
if (!process.argv[2] || !build || !process.env.VITE_API_BASE_URL) {
  console.error('✗ المجلّد، وEXPO_PUBLIC_TAXO_VERSION_CODE، وVITE_API_BASE_URL');
  process.exit(1);
}
/** **اليمينُ واليسارُ كما في الهاتف**: React Native يقلب `left/right` وما يشتقّ منهما مع اتّجاه الجذر، ومكتبةُ المتصفّح لا تقلبها و`start/end` عندها
 *  تتبع سياقاً لا `direction`. فتُكتب كلُّها خصائصَ CSS المنطقيّة ويقلبها المتصفّحُ بنفسه — في مكان المكتبة، ولا يقرؤها بناءُ أندرويد. */
const LOGICAL = {
  left: 'insetInlineStart', right: 'insetInlineEnd', marginLeft: 'marginInlineStart', marginRight: 'marginInlineEnd',
  paddingLeft: 'paddingInlineStart', paddingRight: 'paddingInlineEnd',
  borderTopLeftRadius: 'borderStartStartRadius', borderTopRightRadius: 'borderStartEndRadius', borderBottomLeftRadius: 'borderEndStartRadius', borderBottomRightRadius: 'borderEndEndRadius',
  borderLeftWidth: 'borderInlineStartWidth', borderRightWidth: 'borderInlineEndWidth', borderLeftColor: 'borderInlineStartColor', borderRightColor: 'borderInlineEndColor',
  borderLeftStyle: 'borderInlineStartStyle', borderRightStyle: 'borderInlineEndStyle',
};
function patch(file, pairs) {
  const path = join(root, 'node_modules/react-native-web/dist', file);
  let text = readFileSync(path, 'utf8');
  if (text.includes('/*taxo*/')) return;
  for (const [from, to] of pairs) {
    if (text.split(from).length !== 2) throw new Error(`react-native-web تغيّرت: ${file} ⇐ ${from}`);
    text = text.replace(from, to);
  }
  writeFileSync(path, text);
}
for (const kind of ['', 'cjs/']) {
  patch(`${kind}exports/StyleSheet/preprocess.js`, [
    ['var PROPERTIES_STANDARD = {', `var PROPERTIES_STANDARD = {/*taxo*/${Object.entries(LOGICAL).map(([from, to]) => `${from}:'${to}'`).join(',')},`],
    ["    if (prop === 'aspectRatio'", "    if (prop === 'textAlign') _value = _value === 'left' ? 'start' : _value === 'right' ? 'end' : _value;\n    if (prop === 'aspectRatio'"],
  ]);
  patch(`${kind}exports/StyleSheet/compiler/index.js`, [
    ['var PROPERTIES_I18N = {', 'var PROPERTIES_I18N = {/*taxo*/};\nvar TAXO_UNUSED = {'],
    ["var PROPERTIES_VALUE = ['clear', 'float', 'textAlign'];", "var PROPERTIES_VALUE = ['clear', 'float'];"],
  ]);
}

const raw = `${out}.raw`;
// **إعدادُ المتصفّح يُضاف لهذا التصدير وحدَه ثمّ يعود الملفُّ كما كان**: `app.config.ts` من بصمة الحزمة الأصليّة (`check-runtime`) ولا يمسّها المتصفّحُ في شيء
const config = join(app, 'app.config.ts');
const original = readFileSync(config, 'utf8');
const anchor = '\n  ios: {\n';
if (original.split(anchor).length !== 2) throw new Error('app.config.ts تغيّر: لا موضعَ لإعداد المتصفّح');
try {
  writeFileSync(config, original.replace(anchor, `\n  web: { bundler: 'metro', output: 'single' },\n  experiments: { baseUrl: '${BASE}' },${anchor}`));
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', raw, ...(process.argv.includes('--debug') ? ['--no-minify'] : [])], {
    cwd: app,
    stdio: 'inherit',
    env: { ...process.env, CI: '1', EXPO_PUBLIC_TAXO_WEB_BASE: BASE },
  });
} finally {
  writeFileSync(config, original);
}
mkdirSync(out, { recursive: true });
cpSync(join(raw, '_expo'), join(out, '_expo'), { recursive: true });
cpSync(join(raw, 'assets'), join(out, 'assets'), { recursive: true });
// حزمُ الإقلاع بترتيبها كما كتبها Expo — والكسولةُ (Firebase) تُطلب حين تُستعمل
const scripts = [...readFileSync(join(raw, 'index.html'), 'utf8').matchAll(/<script src="([^"]+\.js)"/g)].map((hit) => hit[1]);
rmSync(raw, { recursive: true, force: true });
if (scripts.length === 0 || scripts.some((src) => !src.startsWith(`${BASE}/_expo/`))) throw new Error(`حزمُ الإقلاع: ${scripts.join(' ')}`);
const js = join(out, '_expo/static/js/web');
const code = readdirSync(js).filter((name) => name.endsWith('.js')).map((name) => readFileSync(join(js, name), 'utf8')).join('\n');
if (!code.includes(process.env.VITE_API_BASE_URL)) throw new Error('عنوانُ الخادم ليس في الشيفرة');
if (!code.includes(`${BASE}/assets/`)) throw new Error(`الصورُ لا تُطلب من ${BASE}/`);
mkdirSync(join(out, 'vendor'), { recursive: true });
for (const name of ['maplibre-gl.js', 'maplibre-gl.css']) cpSync(join(root, 'node_modules/maplibre-gl/dist', name), join(out, 'vendor', name));
cpSync(join(root, '../customer-app/public/vendor/mapbox-gl-rtl-text.js'), join(out, 'vendor/mapbox-gl-rtl-text.js'));
const fill = (name) => readFileSync(join(app, 'web', name), 'utf8').replaceAll('__BUILD__', build).replaceAll('__BASE__', BASE).replaceAll('__SCRIPTS__', scripts.map((src) => `<script src="${src}" defer></script>`).join('\n    '));
writeFileSync(join(out, 'index.html'), fill('index.html'));
for (const name of ['sw.js', 'go.js', 'guide.js']) writeFileSync(join(out, name), fill(name));
writeFileSync(join(out, 'version.json'), `${JSON.stringify({ build: Number(build), commit: process.env.EXPO_PUBLIC_TAXO_COMMIT ?? null })}\n`);
console.log(`✓ نسخةُ المتصفّح ${build}: ${scripts.length} حزم`);
