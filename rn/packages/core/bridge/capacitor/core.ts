// **بديلُ `@capacitor/core`** — ما يسأله المنقولُ عن الغلاف: أيُّ منصّة؟ أأصليٌّ هو؟ أهذا الملحقُ موجود؟
// (انظر `bridge/README.md`.)

import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/** **نافذةُ التعرّف الصوتيّ** (`modules/taxo-speech`) — مقابلُ `SpeechInputPlugin` في تطبيق الراكب الحاليّ. `null` حيث لم تُربط
 *  الوحدة (تطبيقُ الكابتن، أو بناءٌ أقدم) — فيُجاب «غيرُ موجود» ولا يُرسم الزرّ. */
const speech = requireOptionalNativeModule<{
  available(): boolean;
  listen(language: string, prompt: string): Promise<string>;
}>('TaxoSpeech');

function speechAvailable(): boolean {
  try {
    return speech?.available() === true;
  } catch {
    return false;
  }
}

/** الملحقاتُ التي بُني مقابلُها الأصليُّ هنا — **وما ليس فيها يُجاب «غيرُ موجود»** فيسلك المنقولُ طريقَه لجهازٍ بلا الملحق */
const BUILT_PLUGINS: Readonly<Record<string, () => boolean>> = {
  App: () => true,
  // هاتفٌ بلا خدمة تعرّفٍ صوتيّ لا زرَّ فيه — كغلافٍ أقدمَ بلا الملحق
  SpeechInput: speechAvailable,
};

export const Capacitor = {
  getPlatform(): string {
    return Platform.OS;
  },
  isNativePlatform(): boolean {
    return true;
  },
  isPluginAvailable(name: string): boolean {
    return BUILT_PLUGINS[name]?.() === true;
  },
};

type PluginMethod = (options: Record<string, unknown>) => Promise<unknown>;

/** ملحقاتٌ خاصّةٌ بالغلاف الحاليّ **بُني مقابلُها** — بأسماء أبوابها ونداءاتها نفسِها، فيناديها المنقولُ بلا تعديل */
const NATIVE_PLUGINS: Readonly<Record<string, Record<string, PluginMethod>>> = {
  SpeechInput: {
    listen: async (options) => {
      if (!speech) throw new Error('الملحق SpeechInput غيرُ مبنيٍّ في هذه النسخة');
      const text = await speech.listen(String(options.language ?? 'ar'), String(options.prompt ?? ''));
      return { text: text ?? '' };
    },
  },
};

/** ملحقٌ أصليٌّ خاصٌّ بالغلاف الحاليّ (مثل `SecureFlush`) — **ما لا مقابلَ له هنا بعد**: كلُّ نداءٍ يُرفض،
 *  والمنقولُ يلتقط الرفضَ كما يلتقطه على غلافٍ أقدمَ بلا الملحق. */
export function registerPlugin<T>(name: string): T {
  const built = NATIVE_PLUGINS[name];
  if (built) return built as T;
  return new Proxy(
    {},
    {
      get: (_target, method) => () => Promise.reject(new Error(`الملحق ${name}.${String(method)} غيرُ مبنيٍّ في هذه النسخة`)),
    },
  ) as T;
}
