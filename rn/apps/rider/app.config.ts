import type { ExpoConfig } from 'expo/config';

// **المعرّفُ التجريبيّ** `ly.tajora.rider.rn` — يُثبَّت بجانب `ly.tajora.rider` الحاليّ ولا يحلّ محلَّه (docs/rn/PLAN.md §٧).
// **`versionCode` = عددُ الإيداعات** كما في التطبيق الحاليّ؛ يمرّره البناءُ الآليّ، ومحلّيّاً 1.
// **الأذونات**: لا يُضاف إذنٌ بسبب مكتبة — القائمةُ تُقاس على الحزمة الناتجة (`rn/tools/check-permissions.mjs`).

const versionCode = Number(process.env.TAXO_VERSION_CODE ?? '1');

/** البناءُ بمعرّف التطبيق الأخير (`EXPO_PUBLIC_TAXO_SCHEME_SUFFIX` فارغة) — روابطُ الدعوة الموثَّقة له وحدَه: التوثيقُ بمعرّف الحزمة وتوقيعها */
const release = process.env.EXPO_PUBLIC_TAXO_SCHEME_SUFFIX === '';

const LEGACY_ICONS = '../../../customer-app/android/app/src/main/res/mipmap-xxxhdpi';

const FONTS = [
  '../../node_modules/@expo-google-fonts/readex-pro/400Regular/ReadexPro_400Regular.ttf',
  '../../node_modules/@expo-google-fonts/readex-pro/500Medium/ReadexPro_500Medium.ttf',
  '../../node_modules/@expo-google-fonts/readex-pro/600SemiBold/ReadexPro_600SemiBold.ttf',
  '../../node_modules/@expo-google-fonts/readex-pro/700Bold/ReadexPro_700Bold.ttf',
  '../../node_modules/@expo-google-fonts/unbounded/600SemiBold/Unbounded_600SemiBold.ttf',
  '../../node_modules/@expo-google-fonts/unbounded/800ExtraBold/Unbounded_800ExtraBold.ttf',
];

// **التحديثُ المباشر** (أمرُ المالك ٣١/١٢ الرابع، `packages/core/src/live-update.ts`): من خادم القناة نفسِها، **وموقَّعٌ بمفتاحنا** — الشهادةُ في الحزمة.
// والمفتاحُ الخاصُّ خارج المستودع والخادم معاً. وبلا عنوانِ خادم (تشغيلٌ محلّيّ) لا تحديث.
const RUNTIME = (require('../../runtime.json') as Record<string, string>).rider;
const API = process.env.VITE_API_BASE_URL;

const config: ExpoConfig = {
  name: release ? 'TAXO' : 'TAXO راكب RN',
  slug: 'taxo-rider-rn',
  // مخطَّطُ روابط **النسخة التجريبيّة** — غيرُ `taxo-rider` المنشور فلا يخطف رابطاً له (`rn/packages/core/src/links.ts`)
  scheme: `taxo-rider${process.env.EXPO_PUBLIC_TAXO_SCHEME_SUFFIX ?? '-rn'}`,
  version: release ? '3.0' : '0.0.1',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  // **الخريطةُ الأصليّة** (MapLibre) — ملحقُها يضبط إعدادَ البناء. تجرّ إذنَي الموقع (الدقيق والتقريبيّ)، **وهما في التطبيق
  // الحاليّ أصلاً** (الخريطةُ تحتاجهما لـ«أنت هنا») — فليسا إذناً جديداً، وحارسُ الأذونات يقيسهما على مرجعه.
  // **والدخولُ بالبصمة** — إذناه في التطبيق المنشور أصلاً (`published-permissions.json`).
  plugins: [
    // **الخطوطُ في الحزمة نفسِها** — كانت تُحمَّل ملفّاً ملفّاً عند كلِّ فتحٍ ولا يُرسم شيءٌ قبلها
    ['expo-font', { fonts: FONTS }],
    // نافذةُ البداية بلون الافتتاحيّة — كانت بيضاءَ نصفَ ثانية
    ['../../tools/with-launch-color.js', { color: '#F05A28' }],
    '@maplibre/maplibre-react-native', '../../tools/with-calls.js', '../../tools/with-safe-views.js', '../../tools/with-lean-webview.js', ['../../tools/with-app-id.js', { door: 'ly.tajora.rider.MainActivity' }], ['expo-local-authentication', { faceIDPermission: 'لتسجيل الدخول السريع ببصمة الوجه بدل كتابة كلمة المرور.' }]],
  runtimeVersion: RUNTIME,
  updates: API
    ? {
        url: `${API}/api/v1/app-updates/rider/manifest`,
        // الإقلاعُ لا ينتظر شبكةً أبداً: يُفتح بما في الهاتف، والسؤالُ من `live-update.ts` بعد أن تهدأ أوّلُ دقيقة
        fallbackToCacheTimeout: 0,
        checkAutomatically: 'ON_ERROR_RECOVERY',
        codeSigningCertificate: '../../certs/live-update.crt',
        codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
      }
    : { enabled: false },
  android: {
    // `TAXO_TRIAL_APP_ID`: حزمةُ تجربة الترقية وحدَها (`rn.yml → upgraded`)
    package: 'ly.tajora.rider.rn',
    versionCode,
    // ملفُّ التسجيل في خدمة الإشعارات من سرِّ البناء (`RN_GOOGLE_SERVICES_B64`) — **لا يُودَع**؛ وبلاه تُبنى الحزمةُ بلا إشعارات
    ...(process.env.TAXO_GOOGLE_SERVICES ? { googleServicesFile: process.env.TAXO_GOOGLE_SERVICES } : null),
    // **أيقونةُ التطبيق الحاليّ نفسُها بطبقتَيها** — صورةٌ واحدةٌ بلا طبقات قصّها الهاتفُ «TAXC» (S21 في 2213)، وكانت ستتبدّل عند الناس
    adaptiveIcon: { foregroundImage: `${LEGACY_ICONS}/ic_launcher_foreground.png`, backgroundImage: `${LEGACY_ICONS}/ic_launcher_background.png` },
    predictiveBackGestureEnabled: false,
    // `https://taxo.tajora.ly/i/<الرمز>` — رابطُ دعوة الصديق كما في التطبيق الحاليّ (ملفُّ التوثيق على الموقع أصلاً)
    intentFilters: release
      ? [{ action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'], data: [{ scheme: 'https', host: 'taxo.tajora.ly', pathPrefix: '/i/' }] }]
      : [],
    // رمزُ الدخول سيُحفظ في المخزن الآمن — فلا نسخَ احتياطيّاً من النظام لبيانات التطبيق
    allowBackup: false,
    permissions: [],
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      // مكتبةُ الخريطة تطلب «حالة الواي فاي» ولا تحتاجه لرسم خريطة — **ليس في التطبيق المنشور** فيُنزع
      // (قِيس: حارسُ الأذونات أسقط «RN» ‏51453490754 به). «حالةُ الشبكة» معها باقٍ: التطبيقُ المنشورُ يحمله.
      'android.permission.ACCESS_WIFI_STATE',
    ],
  },
  // **نسخةُ الآيفون من المتصفّح** (أمرُ المالك ١/١/٢٠٢٧) — الشاشاتُ نفسُها، صفحةً واحدة
  web: { bundler: 'metro', output: 'single' },
  ...(process.env.EXPO_PUBLIC_TAXO_WEB_BASE ? { experiments: { baseUrl: process.env.EXPO_PUBLIC_TAXO_WEB_BASE } } : {}),
  ios: {
    bundleIdentifier: 'ly.tajora.rider.rn',
    supportsTablet: false,
  },
};

export default config;
