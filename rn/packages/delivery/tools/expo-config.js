// **إعدادُ البناء لتطبيقَي التوصيل** — الأذوناتُ والتوقيعُ والخادمُ المحلّيُّ تُكتب مرّةً واحدةً هنا.
//
// **ولا إذنَ موقعٍ ولا كاميرا**: كلُّ إذنٍ حسّاسٍ يُسأل عنه المالكُ أوّلاً. والإشعاراتُ وحدَها مأذونة (أمرُه ٢٥/١٢ السادس).
// JavaScript لا TypeScript: يقرؤه Expo قبل أيِّ تحويل.
const { withAndroidManifest } = require('expo/config-plugins');

/** عدّادُ الأيقونة لأسطح هواتفَ قديمة — تجلبها مكتبةُ الإشعارات ولا تُستعمل */
const BADGES = [
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'android.permission.READ_APP_BADGE',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
];

const BLOCKED = [
  // «الظهور فوق التطبيقات» يضيفه قالبُ React Native لشاشة أخطاء التطوير وحدَها — ولا يُحمل إلى هاتف أحد
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  'android.permission.ACCESS_WIFI_STATE',
  // تجدولُه مكتبةُ الإشعارات بعد إعادة تشغيل الهاتف — ولا إشعارَ مجدولاً هنا
  'android.permission.RECEIVE_BOOT_COMPLETED',
  // «من أين نُزّل التطبيق» — تجلبه مكتبةٌ تابعةٌ للإشعارات، ولا نسأل عنه
  'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
  ...BADGES,
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
];

/** خادمُ التجربة على الحاسوب بلا https — **يُسمح به لهذا العنوان وحدَه**، وبغيره يبقى ممنوعاً كما هو الأصل */
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(process.env.EXPO_PUBLIC_DELIVERY_API ?? '');
const withLocalServer = (config) =>
  withAndroidManifest(config, (out) => {
    const application = out.modResults.manifest.application?.[0];
    if (application && local) application.$['android:usesCleartextTraffic'] = 'true';
    return out;
  });

/** ملفُّ تسجيل التطبيق في خدمة الإشعارات — من سرِّ البناء، **ولا يُودَع**. وبلا ملفٍّ يُبنى التطبيقُ بلا إشعاراتٍ ولا يعرض زرَّها */
const google = process.env.DELIVERY_GOOGLE_SERVICES;

/** **الميكروفونُ لمكالمة الطلب** — إذنٌ جديدٌ ينتظر موافقةَ المالك: بلا المفتاح يُمنع ولو جلبته المكتبة، ولا يظهر زرُّ المكالمة */
const VOICE = ['android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS'];
const calls = process.env.EXPO_PUBLIC_DELIVERY_CALLS === '1';
/** قد تجلبها مكتبةُ الصوت، ولا تلزم مكالمةً بلا صورة */
const NOT_FOR_VOICE = [
  'android.permission.CAMERA',
  'android.permission.BLUETOOTH',
  'android.permission.BLUETOOTH_CONNECT',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION',
];

/** `{ name, slug, id, plugins }` — والمعرّفُ تجريبيٌّ حتى يقرّره المالكُ قبل أوّل نشر */
module.exports = function deliveryConfig({ name, slug, id, plugins = [], ...rest }) {
  return {
    name,
    slug,
    version: '0.0.1',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    plugins: [
      '@maplibre/maplibre-react-native',
      // عربيٌّ وحدَه الآن: اليمينُ أوّلاً من أوّل فتحٍ، أيّاً كانت لغةُ الهاتف
      ['expo-localization', { supportsRTL: true, forcesRTL: true }],
      ['expo-notifications', { icon: '../../packages/delivery/assets/notice.png', color: '#F05A28', defaultChannel: 'orders' }],
      withLocalServer,
      ...plugins,
    ],
    android: {
      package: id,
      versionCode: Number(process.env.TAXO_VERSION_CODE ?? '1'),
      ...(google ? { googleServicesFile: google } : null),
      predictiveBackGestureEnabled: false,
      allowBackup: false,
      permissions: calls ? VOICE : [],
      blockedPermissions: [...BLOCKED, ...NOT_FOR_VOICE, ...(calls ? [] : VOICE)],
    },
    ios: { bundleIdentifier: id, supportsTablet: false },
    ...rest,
  };
};
