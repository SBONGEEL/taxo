// **يجمع تحديثاً مباشراً ويوقّعه** (أمرُ المالك ٣١/١٢ الرابع) — على حاسوبنا: المفتاحُ الخاصُّ لا يدخل CI ولا الخادم.
//
//   node rn/tools/live-pack.mjs --app rider --dist <مجلّدُ expo export> --base https://…/api/v1/app-updates --key <private-key.pem>
//        --bundle 2410 --commit abc1234 --notes "…" --out <مجلّد> [--previous <update.json السابق في الحزمة نفسِها>]
//
// يكتب `update.json` و`assets/<البصمة>.<الامتداد>` — ويقرؤهما `backend/scripts/app_update_publish.py` بعد أن يتحقّق منهما ثانية.
//
// **ثلاثةُ نصوصٍ تُوقَّع معاً**: التحديث، وما قبله بتاريخٍ أحدثَ بثانية («ارجع للسابق» يعمل من اللوحة بلا مفتاح)، وأمرُ العودة إلى ما في الحزمة.
import { createHash, createSign, createVerify, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).join('\u0000').split('\u0000--').map((part) => part.replace(/^--/, '').split('\u0000')).map(([key, ...value]) => [key, value.join(' ')]));
for (const name of ['app', 'dist', 'base', 'key', 'bundle', 'commit', 'out']) if (!args[name]) throw new Error(`✗ ينقص --${name}`);
const runtime = JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8'))[args.app];
const certificate = readFileSync(join(root, 'certs', 'live-update.crt'), 'utf8');
const key = readFileSync(args.key, 'utf8');
const TYPES = { js: 'application/javascript', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', ttf: 'font/ttf', otf: 'font/otf', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', json: 'application/json' };

const sign = (body) => {
  const value = createSign('RSA-SHA256').update(body, 'utf8').sign(key, 'base64');
  if (!createVerify('RSA-SHA256').update(body, 'utf8').verify(certificate, value, 'base64')) throw new Error('✗ المفتاحُ ليس مفتاحَ الشهادة التي في التطبيق');
  return `sig="${value}", keyid="main"`;
};

mkdirSync(join(args.out, 'assets'), { recursive: true });
const asset = (path, ext, launch = false) => {
  const raw = readFileSync(join(args.dist, path));
  const kind = launch ? 'js' : ext.replace(/^\./, '').toLowerCase().replace('jpeg', 'jpg');
  const named = TYPES[kind] ? kind : 'bin';
  const name = `${createHash('sha256').update(raw).digest('hex')}.${named}`;
  const to = join(args.out, 'assets', name);
  if (!existsSync(to)) copyFileSync(join(args.dist, path), to);
  return {
    hash: createHash('sha256').update(raw).digest('base64url'),
    // بصمةُ MD5 مفتاحُ الملفّ في المكتبة — ما في الحزمة منه لا يُنزَّل ثانية
    key: createHash('md5').update(raw).digest('hex'),
    contentType: TYPES[kind] ?? 'application/octet-stream',
    ...(launch ? { fileExtension: '.bundle' } : { fileExtension: `.${kind}` }),
    url: `${args.base}/assets/${name}`,
  };
};

const files = JSON.parse(readFileSync(join(args.dist, 'metadata.json'), 'utf8')).fileMetadata.android;
const config = JSON.parse(readFileSync(join(args.dist, 'expoConfig.json'), 'utf8'));
if (String(config.runtimeVersion) !== runtime) throw new Error(`✗ صُدّر لحزمةٍ أخرى: ${config.runtimeVersion} لا ${runtime}`);
const createdAt = new Date();
const after = new Date(createdAt.getTime() + 1000).toISOString();
const manifest = {
  id: randomUUID(),
  createdAt: createdAt.toISOString(),
  runtimeVersion: runtime,
  launchAsset: asset(files.bundle, 'js', true),
  assets: files.assets.map((item) => asset(item.path, item.ext)),
  metadata: {},
  extra: { expoClient: config, bundle: Number(args.bundle) },
};
const body = JSON.stringify(manifest);
const embedded = JSON.stringify({ type: 'rollBackToEmbedded', parameters: { commitTime: after } });
const out = { app: args.app, bundle: Number(args.bundle), commit: args.commit, notes: args.notes ?? '', certificate, body, signature: sign(body), embedded_body: embedded, embedded_signature: sign(embedded) };
if (args.previous) {
  const last = JSON.parse(JSON.parse(readFileSync(args.previous, 'utf8')).body);
  if (last.runtimeVersion !== runtime) throw new Error('✗ السابقُ لحزمةٍ أخرى');
  const undo = JSON.stringify({ ...last, id: randomUUID(), createdAt: after });
  Object.assign(out, { undo_body: undo, undo_signature: sign(undo) });
}
writeFileSync(join(args.out, 'update.json'), JSON.stringify(out));
console.log(`✓ ${args.app} ${args.bundle}: ${manifest.assets.length + 1} ملفّاً · ${manifest.id} · الرجوعُ إلى ${args.previous ? 'السابق' : 'ما في الحزمة'}`);
