// **ما تحتاجه مكالمةُ الرحلة في بيان الحزمة** — وما تجرّه مكتبتُها ولا نستعمله يُنزع.
//
//   · `RECORD_AUDIO` و`MODIFY_AUDIO_SETTINGS`: **في التطبيقين المنشورَين أصلاً** (المكالمةُ نفسُها)، فليسا إذناً جديداً — وحارسُ
//     الأذونات (`check-permissions.mjs`) يقيسهما على الحزمة الناتجة.
//   · خدمةُ مشاركة الشاشة (`MediaProjectionService`) من المكتبة تُنزع: لا نعرض شاشةً، ووجودُها يطلب من Google Play إقراراً بنوع
//     الخدمة لا يصدق علينا.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const SERVICE = 'com.oney.WebRTCModule.MediaProjectionService';

module.exports = function withCalls(config) {
  const permitted = AndroidConfig.Permissions.withPermissions(config, ['android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']);
  return withAndroidManifest(permitted, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const services = (app.service ?? []).filter((entry) => entry.$['android:name'] !== SERVICE);
    app.service = [...services, { $: { 'android:name': SERVICE, 'tools:node': 'remove' } }];
    return mod;
  });
};
