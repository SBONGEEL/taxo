// **بديلُ `@capacitor/core`** — ما يسأله المنقولُ عن الغلاف: أيُّ منصّة؟ أأصليٌّ هو؟ أهذا الملحقُ موجود؟
// (انظر `bridge/README.md`.)

import { Platform } from 'react-native';

/** الملحقاتُ التي بُني مقابلُها الأصليُّ هنا — **وما ليس فيها يُجاب «غيرُ موجود»** فيسلك المنقولُ طريقَه لجهازٍ بلا الملحق */
const BUILT_PLUGINS: ReadonlySet<string> = new Set(['App']);

export const Capacitor = {
  getPlatform(): string {
    return Platform.OS;
  },
  isNativePlatform(): boolean {
    return true;
  },
  isPluginAvailable(name: string): boolean {
    return BUILT_PLUGINS.has(name);
  },
};

/** ملحقٌ أصليٌّ خاصٌّ بالغلاف الحاليّ (مثل `SecureFlush`) — **لا مقابلَ له هنا بعد**: كلُّ نداءٍ يُرفض،
 *  والمنقولُ يلتقط الرفضَ كما يلتقطه على غلافٍ أقدمَ بلا الملحق. */
export function registerPlugin<T>(name: string): T {
  return new Proxy(
    {},
    {
      get: (_target, method) => () => Promise.reject(new Error(`الملحق ${name}.${String(method)} غيرُ مبنيٍّ في هذه النسخة`)),
    },
  ) as T;
}
