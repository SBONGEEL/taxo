// **أظاهرٌ التطبيقُ الآن؟** — للنوافذ (`Modal`) التي لا تُرسم ولا تتبدّل وهو غائب.
//
// سقط الكابتنُ 2374 مرّتين على S21 (٣٠/١٢، 02:23 و02:44): بطاقةُ «طلب قريب» وصلت في لحظة خروجه. أندرويد يقف عن الرسم حين يغيب التطبيق وتبقى
// الشيفرةُ تعمل، فتتراكم «افتح النافذة» و«بدّل ما فيها» وتُطبَّق كلُّها عند العودة — `addViewAt: failed to insert view … index=1 count=0`.

import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

function subscribe(listener: () => void): () => void {
  const sub = AppState.addEventListener('change', listener);
  return () => sub.remove();
}
/** ما لم يُعرف بعدُ ظاهر — نافذةٌ لا تظهر أبداً أسوأُ من نافذةٍ تأخّرت */
const read = () => AppState.currentState !== 'background';

export function useAppFront(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
