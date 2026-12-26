// **نقرةٌ خفيفةٌ على الزرّ الرئيسيّ** — مقابلُ `lib/haptics.ts` في التطبيق الحاليّ (٨ ملّي ثانية، بلا نمطٍ ولا تكرار)، خلف `haptics`.
// المفتاحُ يضعه كلُّ تطبيقٍ من إعداد دولته (`Gates.tsx`)، والزرُّ يناديها عند اللمس. وهي مطفأةٌ حتى يُعرف المفتاح.

import { Vibration } from 'react-native';

const TAP_MS = 8;
let enabled = false;

export function setTapHaptics(on: boolean): void {
  enabled = on;
}

export function tapHaptic(): void {
  if (!enabled) return;
  try {
    Vibration.vibrate(TAP_MS);
  } catch {
    // هاتفٌ بلا هزّاز
  }
}
