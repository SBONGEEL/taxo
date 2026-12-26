import type { ExpoConfig } from 'expo/config';

// **المعرّفُ التجريبيّ** `ly.tajora.driver.rn` — يُثبَّت بجانب `ly.tajora.driver` الحاليّ ولا يحلّ محلَّه (docs/rn/PLAN.md §٧).
// **`versionCode` = عددُ الإيداعات** كما في التطبيق الحاليّ؛ يمرّره البناءُ الآليّ، ومحلّيّاً 1.
// **الأذونات**: لا يُضاف إذنٌ بسبب مكتبة — القائمةُ تُقاس على الحزمة الناتجة (`rn/tools/check-permissions.mjs`).

const versionCode = Number(process.env.TAXO_VERSION_CODE ?? '1');

const config: ExpoConfig = {
  name: 'TAXO كابتن RN',
  slug: 'taxo-captain-rn',
  // مخطَّطُ روابط **النسخة التجريبيّة** — غيرُ `taxo-driver` المنشور فلا يخطف رابطاً له (`rn/packages/core/src/links.ts`)
  scheme: 'taxo-driver-rn',
  version: '0.0.1',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  // **الخريطةُ الأصليّة** (MapLibre) — ملحقُها يضبط إعدادَ البناء. تجرّ إذنَي الموقع (الدقيق والتقريبيّ)، **وهما في التطبيق
  // الحاليّ أصلاً** (الخريطةُ تحتاجهما لـ«أنت هنا») — فليسا إذناً جديداً، وحارسُ الأذونات يقيسهما على مرجعه.
  plugins: ['@maplibre/maplibre-react-native', '../../tools/with-calls.js'],
  android: {
    // `TAXO_TRIAL_APP_ID`: حزمةُ تجربة الترقية وحدَها (`rn.yml → upgraded`)
    package: process.env.TAXO_TRIAL_APP_ID ?? 'ly.tajora.driver.rn',
    versionCode,
    // ملفُّ التسجيل في خدمة الإشعارات من سرِّ البناء (`RN_GOOGLE_SERVICES_B64`) — **لا يُودَع**؛ وبلاه تُبنى الحزمةُ بلا إشعارات
    ...(process.env.TAXO_GOOGLE_SERVICES ? { googleServicesFile: process.env.TAXO_GOOGLE_SERVICES } : null),
    predictiveBackGestureEnabled: false,
    // رمزُ الدخول سيُحفظ في المخزن الآمن — فلا نسخَ احتياطيّاً من النظام لبيانات التطبيق
    allowBackup: false,
    permissions: [],
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      // مكتبةُ المخزن الآمن تجرّ إذنَي البصمة (من androidx.biometric) ولا نستعمل البصمةَ بعد — يُنزعان من الحزمة
      // (قِيس: حارسُ الأذونات أسقط «RN» ‏51444357451 بهما). يعودان بسببهما حين يُنقل «الدخول بالبصمة».
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      // مكتبةُ الخريطة تطلب «حالة الواي فاي» ولا تحتاجه لرسم خريطة — **ليس في التطبيق المنشور** فيُنزع
      // (قِيس: حارسُ الأذونات أسقط «RN» ‏51453490754 به). «حالةُ الشبكة» معها باقٍ: التطبيقُ المنشورُ يحمله.
      'android.permission.ACCESS_WIFI_STATE',
    ],
  },
  ios: {
    bundleIdentifier: 'ly.tajora.driver.rn',
    supportsTablet: false,
  },
};

export default config;
