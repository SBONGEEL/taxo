// **لا رسالةَ مؤقّتةً ولا بابَ بلا شاشة في حزمةٍ تُنشر** (أمرُ المالك ٢٨/١٢/٢٠٢٦ العاجل، رابعاً/٢).
//
//   node rn/tools/check-unbuilt.mjs rider|captain [--warn]
//
// وقع مقيساً: الراكبُ 2247 نُشر وفيه سبعُ بطاقاتٍ تفتح `/offers` فتقول «لم تُبنَ بعد» — لأن رابطَ البطاقة يأتي من اللوحة لا من الشيفرة، فلا
// يراه فحصُ الأنواع. فيُسأل هنا خمسة:
//   ١) لا نصَّ مؤقّتاً يُرسم («لم تُبنَ» · «دفعةٍ قادمة» · «النسخة التجريبيّة» …) ولا معالجَ اسمُه Unbuilt.
//   ٢) كلُّ مسارٍ في التطبيق السابق (`App.tsx`) له بابٌ في الجديد، أو استثناءٌ مكتوبٌ بعلّته هنا.
//   ٣) كلُّ قسمٍ يستطيع المشرفُ وضعَه في الشريط (`lib/nav-bar.ts`) يُفتح.
//   ٤) لا زرَّ معالجُه فارغ.
//   ٥) كلُّ نداءٍ للخادم يستعمله التطبيقُ السابق يستعمله الجديد، أو علّةُ غيابه مكتوبةٌ هنا — فميزةٌ تغيب بصمتٍ (لا رسالةَ ولا مسار)
//      لا يراها ما قبله: «رمز الرحلة» للكابتنة غاب هكذا، والرحلةُ لا تبدأ بغيره (٢٨/١٢).
// والمقيسُ منه في الاتّجاهين: أعد سطرَ `setUnbuilt` أو احذف `/offers` من `openPath` ⇐ يسقط.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const app = process.argv[2];
const warn = process.argv.includes('--warn');
if (app !== 'rider' && app !== 'captain') {
  console.error('الاستعمال: check-unbuilt.mjs rider|captain [--warn]');
  process.exit(2);
}
const OLD = app === 'rider' ? 'customer-app' : 'driver-app';
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const walk = (dir) =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(ROOT, path)).isDirectory() ? walk(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
/** التعليقاتُ تُفرَّغ بأسطرها — فالرقمُ يبقى رقمَ السطر */
const bare = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (hit) => hit.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (hit, lead) => lead + ' '.repeat(hit.length - lead.length));

const bad = [];

// ---- ١ و٤: النصُّ المؤقّتُ والمعالجُ الفارغ
/** شاشاتُ القياس والمعرض — لا يصل إليها إلا بناءُ التجربة (`IS_TRIAL`) */
const LAB = [/NativeTrial\.tsx$/, /BuildScreen\.tsx$/, /[\\/]system[\\/]Gallery\.tsx$/];
const TEXT = /لم ت?ي?ُ?بنَ|لم تُبن|لم يُبن|دفعةٍ? قادمة|في النسخة التجريبي|شاشةٌ? تجريبيّ?ة|pas encore construit|prochain lot|version d’essai/;
const NAME = /\b\w*[uU]nbuilt\w*\b/;
const EMPTY = /on(Press|Open|Select)=\{\(\) => (undefined|null|\{\s*\})\}/;
let files = 0;
for (const file of [...walk(`rn/apps/${app}/src`), ...walk('rn/packages/ui/src'), ...walk('rn/packages/core/src')]) {
  if (LAB.some((rule) => rule.test(file))) continue;
  files += 1;
  bare(read(file))
    .split('\n')
    .forEach((line, at) => {
      for (const [rule, what] of [
        [TEXT, 'نصٌّ مؤقّت'],
        [NAME, 'معالجُ «لم تُبنَ»'],
        [EMPTY, 'زرٌّ بلا وظيفة'],
      ])
        if (rule.test(line)) bad.push(`${what}: ${relative('.', file)}:${at + 1}  ${line.trim().slice(0, 110)}`);
    });
}

// ---- ٢: مساراتُ التطبيق السابق
/** ما لا يُفتح بمساره في الجديد — والعلّةُ مكتوبة */
const EXEMPT = {
  rider: {
    '*': 'المجهولُ إلى الرئيسيّة',
    '/login': 'تختاره الجلسةُ لا الرابط',
    '/register': 'تختاره الجلسةُ لا الرابط',
    '/redeem': 'يستقبله `useLinks`: صفحةُ البطاقة برمزها',
    '/t/:token': 'صفحةُ متابعةٍ عامّةٌ تُفتح في المتصفّح لمن لا تطبيقَ عنده',
    '/payments/card/return': 'العودةُ من المتصفّح يلتقطها `AppState` في `Pay` و`WalletTopup`',
    '/wallet/pay/frame': 'إطارُ المزوّد داخل صفحة الويب — وهنا تُفتح صفحتُه في المتصفّح',
    '/wallet/pay/return': 'العودةُ يلتقطها `AppState` (`checkout.ts`) فتُفتح «نتيجة الدفع»',
  },
  captain: {
    '*': 'المجهولُ إلى الرئيسيّة',
    '/login': 'تختاره الجلسةُ لا الرابط',
    '/register': 'تختاره الجلسةُ لا الرابط',
    '/redeem': 'يستقبله `useLinks`: صفحةُ البطاقة برمزها',
    '/payments/card/return': 'العودةُ من المتصفّح يلتقطها `AppState` في «الاشتراك»',
    '/wallet/card-pay': 'صفحةٌ تُفتح بباقتها أو دَينها من «الاشتراك» و«المستحقّات»، لا برابط',
    '/wallet/pay/frame': 'إطارُ المزوّد داخل صفحة الويب — وهنا تُفتح صفحتُه في المتصفّح',
    '/wallet/pay/return': 'العودةُ يلتقطها `AppState` (`checkout.ts`) فتُفتح «نتيجة الدفع»',
  },
}[app];
const shell = bare(read(`rn/apps/${app}/src/Shell.tsx`));
const pages = bare(read(`rn/apps/${app}/src/account/pages.ts`));
const from = shell.indexOf('const openPath = useCallback');
const opener = shell.slice(from, shell.indexOf('\n  }, [', from));
const literals = new Set([...`${pages}\n${opener}`.matchAll(/['"](\/[^'"]*)['"]/g)].map((hit) => hit[1]));
/** الأنماطُ في `openPath` — تُجرَّب على المسار بمعرّفٍ مكتوب */
const patterns = [...opener.matchAll(/\/(\^\\\/.+?\$)\/\.(?:exec|test)/g)].map((hit) => new RegExp(hit[1]));
const routes = [...new Set([...read(`${OLD}/src/App.tsx`).matchAll(/\bpath="([^"]+)"/g)].map((hit) => hit[1]))];
if (from < 0 || routes.length < 30) bad.push(`الحارسُ لا يقرأ ما يحرسه: openPath=${from} · مسارات=${routes.length}`);
for (const route of routes) {
  if (EXEMPT[route]) continue;
  const sample = route.replace(/:\w+/g, 'x1');
  // `/services/<خدمة>` للكابتن تُترجم إلى مسار شاشتها قبل البحث (`serviceTarget`)، والمجهولةُ إلى «خدماتك»
  if (route === '/services/:service' && opener.includes('serviceTarget(')) continue;
  if (literals.has(route) || patterns.some((rule) => rule.test(sample))) continue;
  if (app === 'captain' && [...literals].some((path) => opener.includes(`path.startsWith('${path}`) && sample.startsWith(path) && path !== '/')) continue;
  bad.push(`مسارٌ في التطبيق السابق بلا باب: ${route}`);
}
for (const route of Object.keys(EXEMPT)) if (!routes.includes(route)) bad.push(`استثناءٌ لمسارٍ لم يعد موجوداً: ${route}`);

// ---- ٣: أقسامُ الشريط
const keys = [...read(`rn/packages/core/ported/${app}/lib/nav-bar.ts`).matchAll(/\bkey: ["'](\w+)["']/g)].map((hit) => hit[1]);
const pick = shell.slice(shell.indexOf('const selectTab = useCallback'), shell.indexOf('\n  }, [', shell.indexOf('const selectTab = useCallback')));
if (keys.length < 8) bad.push(`الحارسُ لا يقرأ أقسامَ الشريط: ${keys.length}`);
for (const key of keys)
  if (!pick.includes(`'${key}'`) && !new RegExp(`tab === '${key}'`).test(shell)) bad.push(`قسمٌ في الشريط بلا شاشة: ${key}`);

// ---- وصفوفُ «حسابي»
for (const hit of bare(read(`rn/apps/${app}/src/account/Account.tsx`)).matchAll(/\bto: '(\/[^']+)'/g))
  if (!literals.has(hit[1])) bad.push(`صفٌّ في «حسابي» بلا صفحة: ${hit[1]}`);

// ---- ٥: نداءاتُ الخادم
const GONE = {
  rider: {
    startGuest: 'الدخولُ كضيفٍ لحسابات العرض — ليس في النسخة الجديدة',
    getPublicTrack: 'صفحةُ المتابعة العامّة تُفتح في المتصفّح',
    getTestMarkets: 'أسواقُ التجربة لفريق TAXO وحدَه',
    switchTestMarket: 'أسواقُ التجربة لفريق TAXO وحدَه',
    reportMapDisplayFailure: 'الرجوعُ إلى Mapbox في صفحة الويب — خريطةُ الجهاز محرّكٌ واحد',
  },
  captain: {
    startGuest: 'الدخولُ كضيفٍ لحسابات العرض — ليس في النسخة الجديدة',
    getTestMarkets: 'أسواقُ التجربة لفريق TAXO وحدَه',
    switchTestMarket: 'أسواقُ التجربة لفريق TAXO وحدَه',
    reportMapDisplayFailure: 'الرجوعُ إلى Mapbox في صفحة الويب — خريطةُ الجهاز محرّكٌ واحد',
    mapPlaces: 'أسماءُ الأماكن على الخريطة تأتي من طبقة الخريطة المفتوحة',
    getHeatmap: 'طبقةٌ على الخريطة الموسَّعة — والتصميمُ المعتمَد خريطتُه بطاقة؛ والفقاعةُ تقول «الطلب مرتفع»',
    deleteMyPhoto: 'الصورةُ الشخصيّةُ مطلوبةٌ للعمل فلا تُحذف — والمُعفاةُ تطلبها من الدعم',
    locateCity: 'المدينةُ تُختار من قائمتها — لا إذنَ موقعٍ في التسجيل',
  },
}[app];
const calls = [...bare(read(`${OLD}/src/api/endpoints.ts`)).matchAll(/export (?:const|async function|function) (\w+)/g)].map((hit) => hit[1]);
const oldCode = walk(`${OLD}/src`)
  .filter((file) => !/[\\/](api|demo)[\\/]|\.test\./.test(file))
  .map((file) => bare(read(file)))
  .join('\n');
const newCode = [...walk(`rn/apps/${app}/src`), ...walk(`rn/packages/core/ported/${app}`).filter((file) => !/[\\/]api[\\/]/.test(file))].map((file) => bare(read(file))).join('\n');
const usedBefore = calls.filter((name) => new RegExp(`\\b${name}\\b`).test(oldCode));
if (usedBefore.length < 100) bad.push(`الحارسُ لا يقرأ نداءاتِ الخادم: ${usedBefore.length}`);
for (const name of usedBefore) {
  const here = new RegExp(`\\b${name}\\b`).test(newCode);
  if (!here && !GONE[name]) bad.push(`نداءٌ للخادم في التطبيق السابق غاب عن الجديد: ${name}`);
  if (here && GONE[name]) bad.push(`علّةُ غيابٍ لنداءٍ حاضر — احذفها: ${name}`);
}

const sum = `${app}: ${files} ملفّاً · ${routes.length} مساراً (${Object.keys(EXEMPT).length} باستثناءٍ معلَّل) · ${keys.length} أقسامِ شريط · ${usedBefore.length} نداءً للخادم (${Object.keys(GONE).length} بعلّة غيابها)`;
if (bad.length) {
  console.log(`${warn ? '⚠' : '✗'} ${sum} — ${bad.length} ناقصة:`);
  for (const line of bad) console.log(`  · ${line}`);
  process.exit(warn ? 0 : 1);
}
console.log(`✓ ${sum} — لا رسالةَ مؤقّتةً ولا بابَ بلا شاشة.`);
