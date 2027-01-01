// **نسخةُ الآيفون تُفتح بمحرّك Safari قبل أن تُنشر** (WebKit على لينكس — ليس آيفوناً حقيقيّاً): شاشةُ الدخول تظهر بلا خطأ، ثمّ صاحبُ جلسةٍ محفوظةٍ
// لا يخرج منها حين لا يجيب الخادم. والخادمُ هنا وهميّ: لا طلبَ يخرج.
//
//   node rn/tools/web-smoke.mjs <المجلّد> <صورة.png>        (يحتاج `playwright` ومحرّك webkit)

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';

const [dir, image] = process.argv.slice(2);
const { webkit, devices } = createRequire(join(process.cwd(), 'x.js'))('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((request, answer) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (!path.startsWith('/n')) return void answer.writeHead(404).end();
  let file = join(dir, path.slice(2));
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dir, 'index.html');
  answer.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((ready) => server.listen(4179, ready));
const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 13'], locale: 'ar-JO' });
await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
await context.addInitScript(() => localStorage.setItem('taxo.iphone.guide', String(Date.now())));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => {
  const told = `${error.name}: ${error.message} ${error.stack ?? ''}`.slice(0, 600);
  console.log(`· ${told}`);
  // الشبكةُ مقطوعةٌ هنا عمداً — ما يقوله المتصفّحُ عنها ليس عطباً في الصفحة، وكلُّ ما سواه يُسقط
  if (!/Load failed|access control checks|NetworkError|cancelled/i.test(told)) errors.push(told);
});
page.on('console', (line) => line.type() === 'error' && console.log(`· ${line.text().slice(0, 300)}`));
await page.goto('http://localhost:4179/n/');
await page.getByText('رقم الهاتف').first().waitFor({ timeout: 40_000 });
if (image) await page.screenshot({ path: image });
// ومحرّكُ الخريطة يُحمَّل ويقبله المتصفّح
await page.addScriptTag({ url: '/n/vendor/maplibre-gl.js' });
if ((await page.evaluate(() => typeof globalThis.maplibregl?.Map)) !== 'function') errors.push('maplibre لم تُحمَّل');
await page.evaluate(() => localStorage.setItem('taxo.refresh_token', 'kept'));
await page.reload();
await page.waitForTimeout(6000);
if ((await page.evaluate(() => localStorage.getItem('taxo.refresh_token'))) !== 'kept') errors.push('مُحيت الجلسةُ والخادمُ لا يجيب');
await browser.close();
server.close();
if (errors.length) {
  console.error(`✗ ${[...new Set(errors)].join('\n✗ ')}`);
  process.exit(1);
}
console.log('✓ نسخةُ الآيفون تُفتح بمحرّك WebKit، والجلسةُ باقية');
