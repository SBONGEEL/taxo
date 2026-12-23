// **مخزنُ التحويل يتبع قيمَ البناء** — وإلا خُبز عنوانُ خادمٍ من بناءٍ سابق في بناءٍ جديد.
//
// `babel-import-meta-env.js` يخبز `import.meta.env.VITE_*` من بيئة البناء، ومخزنُ Metro يحفظ ناتجَ التحويل بمفتاحٍ لا يعرف
// البيئة: بناءٌ بعنوان القناة التجريبيّة ثمّ بناءٌ بعنوانٍ آخر كان سيخرج بالعنوان الأوّل صامتاً. فكلُّ قيم `VITE_*` تدخل في
// رقم نسخة المخزن — تغيّرت واحدةٌ ⇒ مخزنٌ آخر.

const { createHash } = require('node:crypto');

module.exports = function metroEnvCacheVersion() {
  const pairs = Object.keys(process.env)
    .filter((name) => name.startsWith('VITE_'))
    .sort()
    .map((name) => `${name}=${process.env[name]}`);
  return `taxo-env-${createHash('sha256').update(pairs.join('\n')).digest('hex').slice(0, 16)}`;
};
