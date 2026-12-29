// **المتصفّحُ الداخليُّ للّعبة وحدَها** (`packages/ui/src/system/DriveGame.tsx`) — يُنزع من مكتبته ما لا تستعمله:
//
//   · مزوّدُ ملفّاتٍ بالعنوان `<المعرّف>.fileprovider`، **وهو عنوانُ مزوّد تطبيقنا نفسِه** (حفظُ الصور ومشاركتُها): عنوانٌ واحدٌ لاثنين يُسقط
//     أندرويدُ أحدَهما بلا قول؛
//   · وسؤالُ الهاتف عن تطبيقات الدفع في المتصفّح — لا دفعَ في اللعبة.
const { withAndroidManifest } = require('expo/config-plugins');

const PAY = ['org.chromium.intent.action.PAY', 'org.chromium.intent.action.IS_READY_TO_PAY', 'org.chromium.intent.action.UPDATE_PAYMENT_DETAILS'];

module.exports = function withLeanWebview(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = manifest.application[0];
    app.provider = [
      ...(app.provider ?? []).filter((entry) => !String(entry.$['android:name']).endsWith('RNCWebViewFileProvider')),
      { $: { 'android:name': 'com.reactnativecommunity.webview.RNCWebViewFileProvider', 'tools:node': 'remove' } },
    ];
    manifest.queries = [
      ...(manifest.queries ?? []),
      { intent: PAY.map((name) => ({ $: { 'tools:node': 'remove' }, action: [{ $: { 'android:name': name } }] })) },
    ];
    return mod;
  });
};
