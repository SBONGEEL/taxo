import { freshKey } from '../kit/format';

const DEVICE = 'market.device';

/** معرّفٌ عشوائيٌّ لهذا التثبيت — لا معرّفَ الهاتف. **والقناةُ الحيّةُ والإشعارُ يذكرانه نفسَه**، وإلا وصل الخبرُ مرّتين */
export function deviceId(): string {
  let held = localStorage.getItem(DEVICE);
  if (!held) {
    held = freshKey();
    localStorage.setItem(DEVICE, held);
  }
  return held;
}
