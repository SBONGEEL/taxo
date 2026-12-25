import { freshKey } from '../kit/format';
import { recallText, rememberText } from './held';

const DEVICE = 'device';

/** معرّفٌ عشوائيٌّ لهذا التثبيت — لا معرّفَ الهاتف. **والقناةُ الحيّةُ والإشعارُ يذكرانه نفسَه**، وإلا وصل الخبرُ مرّتين */
export function deviceId(): string {
  let held = recallText(DEVICE);
  if (!held) {
    held = freshKey();
    rememberText(DEVICE, held);
  }
  return held;
}
