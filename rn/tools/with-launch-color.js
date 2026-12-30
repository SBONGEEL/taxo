// **نافذةُ البداية بلون الافتتاحيّة لا بيضاء** (أمرُ الجودة ٢٩/١٢: قِيس على هواوي في الوضع الداكن — شاشةٌ بيضاءُ نحو نصف ثانيةٍ قبل البرتقاليّ).
//
// ثلاثةُ مواضعَ ترسمها قبل أن يعمل التطبيق: نافذةُ البداية (`splashscreen_background`)، ونافذةُ النشاط بعدها (`android:windowBackground`)،
// وشاشةُ البداية في أندرويد 12 وما فوقه (`android:windowSplashScreenBackground`). **وبعد أوّل رسمٍ يعود لونُ النافذة إلى أرض التطبيق**
// (`expo-system-ui` في `App.tsx`) — فلا يظهر البرتقاليُّ خلف لوحة المفاتيح.
//
// **ولا أيقونةَ فيها** (أمرُ المالك ٣٠/١٢: «بلا شاشةٍ قديمةٍ قبلها»): أندرويد 12 يرسم أيقونةَ التطبيق وسطَها، فكانت أيقونةُ الشتاء تظهر قبل الافتتاحيّة.
const { AndroidConfig, withAndroidColors, withAndroidStyles } = require('expo/config-plugins');

const { assignColorValue } = AndroidConfig.Colors;
const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;

module.exports = function withLaunchColor(config, { color }) {
  const colored = withAndroidColors(config, (mod) => {
    for (const name of ['splashscreen_background', 'activityBackground']) mod.modResults = assignColorValue(mod.modResults, { name, value: color });
    return mod;
  });
  return withAndroidStyles(colored, (mod) => {
    for (const name of ['android:windowBackground', 'android:windowSplashScreenBackground']) {
      mod.modResults = assignStylesValue(mod.modResults, { add: true, parent: getAppThemeGroup(), name, value: '@color/activityBackground' });
    }
    mod.modResults = assignStylesValue(mod.modResults, { add: true, parent: getAppThemeGroup(), name: 'android:windowSplashScreenAnimatedIcon', value: '@android:color/transparent' });
    return mod;
  });
};
