// **بديلُ `@capacitor/app-launcher`** — «أمثبَّتٌ التطبيقُ الآخر؟» وفتحُه بعنوانه الخاصّ (`lib/switch-app` المنقول: «كن سائقاً» و«كن راكباً»).
//
// الأصلُ يسأل أندرويد **باسم الحزمة**، وهنا يُسأل بالمخطَّط الخاصّ (`taxo-driver://handoff`) — والمخطَّطان مُعلَنان في `<queries>` وحدتَي
// التطبيقين. **ولكلِّ قناةٍ مخطَّطُها** (`SCHEME_SUFFIX`): التجريبيُّ يفتح التجريبيَّ ولا يخطف المنشور. (انظر `bridge/README.md`.)

import { Linking } from 'react-native';

import { SCHEME_SUFFIX } from '../../src/links';

/** `taxo-rider://…` ⇐ مخطَّطُ القناة نفسِها؛ وغيرُه كما هو */
function ofChannel(url: string): string {
  return url.replace(/^(taxo-(?:rider|driver)):\/\//, `$1${SCHEME_SUFFIX}://`);
}

function probeOf(target: string): string {
  if (target.includes('://')) return ofChannel(target);
  return ofChannel(target.startsWith('ly.tajora.driver') ? 'taxo-driver://handoff' : 'taxo-rider://handoff');
}

export const AppLauncher = {
  async canOpenUrl({ url }: { url: string }): Promise<{ value: boolean }> {
    return { value: await Linking.canOpenURL(probeOf(url)) };
  },
  /** **`completed` هو الجواب لا الاستثناء** — «لا تطبيقَ لهذا العنوان» يعود `false` */
  async openUrl({ url }: { url: string }): Promise<{ completed: boolean }> {
    try {
      await Linking.openURL(ofChannel(url));
      return { completed: true };
    } catch {
      return { completed: false };
    }
  },
};
