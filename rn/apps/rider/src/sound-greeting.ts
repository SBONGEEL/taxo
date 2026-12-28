// **نغمةُ الترحيب عند أوّل لمسةٍ بعد الدخول** — كما في التطبيق الحاليّ (`customer-app/src/App.tsx → useSoundUnlock`):
// أوّلُ ما يفعله صاحبُ الحساب في جلسته يُقابَل بتوقيع العلامة، **ومرّةً واحدةً في الجلسة** (توقيعٌ يتكرّر مع كلِّ لمسةٍ
// يصير إزعاجاً لا هويّة). تُعلَّق على `onTouchStart` لجذر الغلاف.

import { isUnlocked, play, unlock } from '@/lib/sound';

/** **نغمةُ الافتتاحيّة** — تقوم مقامَ الترحيب في تلك الجلسة: التوقيعُ مرّةٌ واحدة */
export function openingSound(): void {
  unlock();
  if (isUnlocked()) play('opening');
}

export function greetOnFirstTouch(): void {
  const first = !isUnlocked();
  unlock();
  // التوقيعُ بعد الفتح مباشرةً — و`isUnlocked` قبله يميّز أوّلَ لمسةٍ فعلاً
  if (first && isUnlocked()) play('signature');
}
