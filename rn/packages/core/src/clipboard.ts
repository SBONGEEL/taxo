// **النسخُ إلى الحافظة** — فوق الوحدة المحلّيّة `modules/taxo-clip` (حافظةُ النظام، بلا مكتبةٍ ولا إذن).
// يعيد `true` حين نُسخ فعلاً؛ وبناءٌ بلا الوحدة أو عطبٌ فيها يعيد `false` — والشاشةُ تُبقي النصَّ قابلاً للتحديد فيُنسخ باليد.

import { requireOptionalNativeModule } from 'expo';

interface TaxoClip {
  copy(text: string): boolean;
}

const native = requireOptionalNativeModule<TaxoClip>('TaxoClip');

export function copyText(text: string): boolean {
  try {
    return native?.copy(text) === true;
  } catch {
    return false;
  }
}
