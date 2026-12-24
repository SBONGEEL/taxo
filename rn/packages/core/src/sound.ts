// **مشغّلُ النغمات القصيرة** — الوجهُ الذي يعزف به جسرا الصوت (`bridge/<rider|captain>/lib/sound.ts`) ملفّاتِ التطبيقَين
// الحاليَّين نفسَها (`packages/core/sounds/`)، فوق الوحدة الأصليّة المحلّيّة `modules/taxo-sound`.
//
// الملفُّ يُحزم أصلاً مع التطبيق (`require('…mp3')`)، والنظامُ يعرفه في بناء الإصدار باسم موردٍ خامّ وفي بناء التطوير بعنوان —
// و`Image.resolveAssetSource` يعطي أيَّهما كان. **وكلُّ عطبٍ صامت**: بناءٌ بلا الوحدة، أو ملفٌّ لم يُحزم، لا يُسقط شيئاً.

import { requireOptionalNativeModule } from 'expo';
import { Image, Vibration } from 'react-native';

interface TaxoSound {
  play(source: string): number;
  loop(source: string): number;
  stop(handle: number): void;
}

const native = requireOptionalNativeModule<TaxoSound>('TaxoSound');

function sourceOf(asset: number): string | null {
  try {
    return Image.resolveAssetSource(asset)?.uri ?? null;
  } catch {
    return null;
  }
}

/** أفي هذا البناء مشغّلُ نغمات؟ — مقابلُ «فُتح الصوت» في المتصفّح */
export function soundPlayerAvailable(): boolean {
  return native !== null;
}

/** نغمةٌ مرّةً واحدة — المقبضُ لإيقافها قبل نهايتها (0 = لم تُعزف) */
export function playSoundAsset(asset: number): number {
  const source = sourceOf(asset);
  if (!native || !source) return 0;
  try {
    return native.play(source);
  } catch {
    return 0;
  }
}

/** نغمةٌ تتكرّر حتى يُنادى ما تعيده */
export function loopSoundAsset(asset: number): () => void {
  const source = sourceOf(asset);
  let handle = 0;
  if (native && source) {
    try {
      handle = native.loop(source);
    } catch {
      handle = 0;
    }
  }
  return () => stopSound(handle);
}

export function stopSound(handle: number): void {
  if (!native || handle === 0) return;
  try {
    native.stop(handle);
  } catch {
    // انتهت من قبل
  }
}

/** نبضةُ اهتزاز — مقابلُ `navigator.vibrate`: رقمٌ واحدٌ مدّة، وقائمةٌ نمطُ «اهتزاز، سكون، اهتزاز…» */
export function vibratePattern(pattern: readonly number[]): void {
  try {
    if (pattern.length === 1) Vibration.vibrate(pattern[0]);
    // نمطُ أندرويد يبدأ بسكون، ونمطُ المتصفّح باهتزاز — فيُسبق بصفر
    else Vibration.vibrate([0, ...pattern]);
  } catch {
    // لا اهتزاز في هذا الجهاز
  }
}
