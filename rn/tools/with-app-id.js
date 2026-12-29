// **الحزمةُ بمعرّفٍ غيرِ معرّف التجربة** (`TAXO_APP_ID`) — تجربةُ الترقية اليومَ، والمعرّفُ الحقيقيُّ يومَ يأذن المالك.
//
// **لا يُغيَّر `android.package`** (حزمةُ الشيفرة المولَّدة تبقى `….rn`): الملفّاتُ الأصليّةُ المنقولةُ تعيش في `ly.tajora.driver` و`ly.tajora.rider`
// وفيها `MainActivity` باسمه، فلو صار معرّفُ المولَّد هو نفسَه لاصطدم صنفان بالاسم الواحد. **فيُبدَّل `applicationId` وحدَه.**
//
// **وأيقونةُ الشاشة الرئيسيّة تبقى عند صاحبها**: الهاتفُ يحفظ الأيقونةَ باسم نشاط البداية؛ فإن تبدّل الاسمُ بعد التحديث اختفت من شاشته
// (وبقيت في قائمة التطبيقات). فنشاطُ البداية هنا هو الاسمُ القديم — بابٌ بلا شاشة في وحدة كلِّ تطبيق — يسلّم إلى نشاط React Native
// بفعل `ly.tajora.action.OPEN`.
const { AndroidConfig, withAndroidManifest, withAppBuildGradle } = require('expo/config-plugins');

const OPEN = 'ly.tajora.action.OPEN';
const isLauncher = (filter) => (filter.category ?? []).some((entry) => entry.$['android:name'] === 'android.intent.category.LAUNCHER');

module.exports = function withAppId(config, { door }) {
  const id = process.env.TAXO_APP_ID;
  const manifested = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const main = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    main['intent-filter'] = [
      ...(main['intent-filter'] ?? []).filter((filter) => !id || !isLauncher(filter)),
      { action: [{ $: { 'android:name': OPEN } }], category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }] },
    ];
    // **نسخةُ التجربة وحدَها** (بلا `TAXO_APP_ID`) تظهر فوق القفل: يُجرَّب وصولُ الطلب على هاتفٍ مقفلٍ لا أحدَ عنده يفتحه — وحزمةُ المتجر بلا هذا
    if (!id) main.$['android:showWhenLocked'] = 'true';
    if (id) {
      app.activity = [
        ...app.activity.filter((entry) => entry.$['android:name'] !== door),
        {
          $: { 'android:name': door, 'android:exported': 'true', 'tools:replace': 'android:exported' },
          'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] }],
        },
      ];
    }
    return mod;
  });
  if (!id) return manifested;
  return withAppBuildGradle(manifested, (mod) => {
    const before = mod.modResults.contents;
    const after = before.replace(/applicationId\s+['"][^'"]+['"]/, `applicationId '${id}'`);
    if (after === before) throw new Error('with-app-id: لم يوجد applicationId في build.gradle');
    mod.modResults.contents = after;
    return mod;
  });
};
