// **حارسُ موضع العناصر في مقدّمة الحزم** (`modules/taxo-legacy/…/SafeViews.kt`) — المُجيبُ الأوّلُ عن `RCTView` هو الذي يُؤخذ، فيُضاف أوّلاً لا أخيراً.
// **وتغيّر قالبُ `MainApplication` ⇐ يسقط البناءُ** ولا يُبنى تطبيقٌ بلا الحارس صامتاً.
const { withMainApplication } = require('expo/config-plugins');

const MARK = 'PackageList(this).packages.apply {';
const LINE = '          add(0, ly.tajora.legacy.SafeViewsPackage())';

module.exports = function withSafeViews(config) {
  return withMainApplication(config, (mod) => {
    const text = mod.modResults.contents;
    if (text.includes('SafeViewsPackage')) return mod;
    if (!text.includes(MARK)) throw new Error('with-safe-views: قالبُ MainApplication تغيّر — لا موضعَ للحارس');
    mod.modResults.contents = text.replace(MARK, `${MARK}\n${LINE}`);
    return mod;
  });
};
