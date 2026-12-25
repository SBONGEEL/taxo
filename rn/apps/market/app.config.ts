import { type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';
import type { ExpoConfig } from 'expo/config';

// **«TAXO Market Delivery» — تطبيقُ الزبون** (أمرُ المالك ٢٥/١٢). الاسمُ القصير تحت الأيقونة «TAXO Market».
// **المعرّفُ تجريبيّ** `ly.tajora.market.rn` — ومعرّفُ المتجر يُقرَّر مع المالك قبل أوّل نشر.
// **ولا إذنَ موقعٍ ولا كاميرا هنا**: كلُّ إذنٍ حسّاسٍ يُسأل عنه المالكُ أوّلاً. والإشعاراتُ وحدَها مأذونة (أمرُه ٢٥/١٢ السادس).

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

const versionCode = Number(process.env.TAXO_VERSION_CODE ?? '1');

/** خادمُ التجربة على الحاسوب بلا https — **يُسمح به لهذا العنوان وحدَه**، وبغيره يبقى ممنوعاً كما هو الأصل */
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(process.env.EXPO_PUBLIC_MARKET_API ?? '');
const withLocalServer: ConfigPlugin = (config) =>
  withAndroidManifest(config, (out) => {
    const application = out.modResults.manifest.application?.[0];
    if (application && local) application.$['android:usesCleartextTraffic'] = 'true';
    return out;
  });

/** ملفُّ تسجيل التطبيق في خدمة الإشعارات — من سرِّ البناء، **ولا يُودَع**. وبلا ملفٍّ يُبنى التطبيقُ بلا إشعارات ولا يعرض زرَّها */
const google = process.env.MARKET_GOOGLE_SERVICES;

const config: ExpoConfig = {
  name: 'TAXO Market',
  slug: 'taxo-market-rn',
  version: '0.0.1',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  plugins: [
    '@maplibre/maplibre-react-native',
    // عربيٌّ وحدَه الآن: اليمينُ أوّلاً من أوّل فتحٍ، أيّاً كانت لغةُ الهاتف
    ['expo-localization', { supportsRTL: true, forcesRTL: true }],
    ['expo-notifications', { icon: './assets/notice.png', color: '#F05A28', defaultChannel: 'orders' }],
    withLocalServer as unknown as string,
  ],
  android: {
    package: 'ly.tajora.market.rn',
    versionCode,
    ...(google ? { googleServicesFile: google } : null),
    predictiveBackGestureEnabled: false,
    allowBackup: false,
    permissions: [],
    blockedPermissions: [
      // «الظهور فوق التطبيقات» يضيفه قالبُ React Native لشاشة أخطاء التطوير وحدَها — ولا يُحمل إلى هاتف زبون
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.ACCESS_WIFI_STATE',
      // تجدولُه مكتبةُ الإشعارات بعد إعادة تشغيل الهاتف — ولا إشعارَ مجدولاً هنا
      'android.permission.RECEIVE_BOOT_COMPLETED',
      // وعدّادُ الأيقونة لأسطح هواتفَ قديمة
      ...BADGES,
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
    ],
  },
  ios: { bundleIdentifier: 'ly.tajora.market.rn', supportsTablet: false },
};

export default config;
