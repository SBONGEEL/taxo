// **علاماتُ الزمن** — في نسخة التجربة وحدَها، تُقرأ من سجلّ الهاتف (`adb logcat | grep TAXO-PERF`). لا شيءَ في حزمة المتجر.
import { IS_TRIAL } from './trial';

const seen = new Set<string>();

/** أوّلُ مرّةٍ يُبلغ فيها هذا الموضعُ في الفتحة */
export function perfMark(name: string): void {
  if (!IS_TRIAL || seen.has(name)) return;
  seen.add(name);
  console.log(`TAXO-PERF ${name}`);
}
