// **بديلُ `@capacitor/core`** — ما يسأله المنقولُ عن الغلاف: أيُّ منصّة؟ أأصليٌّ هو؟ أهذا الملحقُ موجود؟
// (انظر `bridge/README.md`.)

import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

import { registerPlugin as shellPlugin, shellApp } from '../../src/shell-plugins';
import { riderPermissions } from './permissions';
import { pushAvailable } from './push-notifications';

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

/** **ملحقاتُ تطبيق الكابتن الحاليّ المبنيّةُ كما هي** في وحدته الأصليّة (`modules/taxo-captain-native` — القائمةُ قائمةُ
 *  `TaxoCaptainNativeModule.kt`)، تُنادى بأسمائها وأبوابها نفسِها عبر `src/shell-plugins`. **ولتطبيق الراكب وحدتُه
 *  وقائمتُه** (`RIDER_PLUGINS` أدناه) — وما ليس في قائمة التطبيق الحاضر يبقى «غيرَ موجود». */
const CAPTAIN_PLUGINS: ReadonlySet<string> = new Set([
  'OnlineService',
  'OfferAlert',
  'Launcher',
  'ScreenSecure',
  'CallBridge',
  'NativeCrash',
  'MediaSave',
  // مُحيلُ التثبيت من Google Play — رمزُ رابط التتبّع (`lib/source`)
  'InstallReferrer',
  // بطاقةُ تقييم Google داخل التطبيق («تقييمك يهمّنا») — `lib/rate-prompt.ts` يسأل عنها قبل أن يرسم بطاقتَه
  'InAppReview',
]);

/** **وملحقاتُ الراكب** في وحدته (`modules/taxo-rider-native` — القائمةُ قائمةُ `TaxoRiderNativeModule.kt`) */
const RIDER_PLUGINS: ReadonlySet<string> = new Set([
  'ScreenSecure',
  'NativeCrash',
  // الإشعارُ الحيّ أثناء الرحلة
  'RideLive',
  // الاختصاراتُ والبلاطةُ والودجات
  'Launcher',
  'RiderBubble',
  'InAppReview',
  // حسابُ المكالمة في النظام (البلوتوث والسيّارة) وزرُّ الصوت ثلاثاً للطوارئ
  'CallBridge',
  'VolumeTrigger',
  // مُحيلُ التثبيت من Google Play — رمزُ الدعوة ورابطُ التتبّع (`lib/invite`)
  'InstallReferrer',
]);

function captainPlugin(name: string): boolean {
  if (shellApp === 'captain') return CAPTAIN_PLUGINS.has(name);
  return shellApp === 'rider' && RIDER_PLUGINS.has(name);
}

/** الملحقاتُ التي بُني مقابلُها الأصليُّ هنا — **وما ليس فيها يُجاب «غيرُ موجود»** فيسلك المنقولُ طريقَه لجهازٍ بلا الملحق */
const BUILT_PLUGINS: Readonly<Record<string, () => boolean>> = {
  App: () => true,
  // ورقةُ المشاركة في النظام (`bridge/capacitor/share.ts`) — «شارك رحلتي» يسلك طريقَها لا طريقَ المتصفّح
  Share: () => true,
  // إشعاراتُ النظام (`modules/taxo-push`) — وحزمةٌ بُنيت بلا ملفّ تسجيلها تقول «لا»
  PushNotifications: pushAvailable,
  // هاتفٌ بلا خدمة تعرّفٍ صوتيّ لا زرَّ فيه — كغلافٍ أقدمَ بلا الملحق
  SpeechInput: speechAvailable,
  // **مركزُ الأذونات للراكب** (`bridge/capacitor/permissions.ts`) — بما في React Native وحدَه. وتطبيقُ الكابتن (وحدتُه الأصليّةُ حاضرة)
  // يبقى «بلا الملحق» كما كان: شاشتُه تقرأ من `OfferAlert` حتى يُبنى مقابلُ `Permissions` الأصليُّ فيه
  Permissions: () => Platform.OS === 'android' && shellApp !== 'captain',
};

export const Capacitor = {
  getPlatform(): string {
    return Platform.OS;
  },
  isNativePlatform(): boolean {
    return true;
  },
  isPluginAvailable(name: string): boolean {
    return BUILT_PLUGINS[name]?.() === true || captainPlugin(name);
  },
};

/** ما يعيده `addListener` على ملحق — يُزال به السامع. */
export interface PluginListenerHandle {
  remove: () => Promise<void>;
}

type PluginMethod =(options: Record<string, unknown>) => Promise<unknown>;

/** ملحقاتٌ خاصّةٌ بالغلاف الحاليّ **بُني مقابلُها** — بأسماء أبوابها ونداءاتها نفسِها، فيناديها المنقولُ بلا تعديل */
const NATIVE_PLUGINS: Readonly<Record<string, Record<string, PluginMethod>>> = {
  SpeechInput: {
    listen: async (options) => {
      if (!speech) throw new Error('الملحق SpeechInput غيرُ مبنيٍّ في هذه النسخة');
      const text = await speech.listen(String(options.language ?? 'ar'), String(options.prompt ?? ''));
      return { text: text ?? '' };
    },
  },
  // لا يُنادى إلا حيث قالت `isPluginAvailable('Permissions')` نعم — أي في تطبيق الراكب
  Permissions: riderPermissions,
};

/** ملحقٌ أصليٌّ خاصٌّ بالغلاف الحاليّ (مثل `SecureFlush`) — **ما لا مقابلَ له هنا بعد**: كلُّ نداءٍ يُرفض،
 *  والمنقولُ يلتقط الرفضَ كما يلتقطه على غلافٍ أقدمَ بلا الملحق. */
export function registerPlugin<T>(name: string): T {
  const built = NATIVE_PLUGINS[name];
  if (built) return built as T;
  // ملحقُ الكابتن الأصليّ: البابُ نفسُه والحمولةُ نفسُها — `OfferAlert.show(…)` هنا هو النداءُ نفسُه في التطبيق الحاليّ
  if (captainPlugin(name)) return shellPlugin<object>(name) as T;
  return new Proxy(
    {},
    {
      get: (_target, method) => () => Promise.reject(new Error(`الملحق ${name}.${String(method)} غيرُ مبنيٍّ في هذه النسخة`)),
    },
  ) as T;
}
