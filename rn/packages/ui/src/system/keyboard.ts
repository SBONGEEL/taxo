// **لوحةُ المفاتيح لا تغطّي ما يُكتب** — في الشاشات العاديّة كما في الألواح (قِيس على S21 ٢٠٢٦-١٢-٢٧، بناء 2230: خانةُ رقم اللوحة في تسجيل
// الكابتن تحت اللوحة وصاحبُها لا يرى ما يكتب).
//
// النافذةُ شفّافةُ الحوافّ فلا تنكمش وحدَها. فأرضُ التطبيق (`PageGround`) تترك مكانَ اللوحة، **فتنكمش القائمةُ وتُنزل أندرويدُ الخانةَ المكتوبَ
// فيها إلى ما يُرى** — مرّةً واحدةً للشاشات كلِّها. والنوافذُ المستقلّة (اللوحُ الصاعد، البحثُ عن مكان) ترفع نفسَها، فلا تتحرّك الأرضُ تحتها.

import { useEffect, useSyncExternalStore } from 'react';
import { Keyboard } from 'react-native';

let height = 0;
let windows = 0;
let wired = false;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

function subscribe(listener: () => void): () => void {
  if (!wired) {
    wired = true;
    Keyboard.addListener('keyboardDidShow', (event) => {
      height = event.endCoordinates.height;
      tell();
    });
    Keyboard.addListener('keyboardDidHide', () => {
      height = 0;
      tell();
    });
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** ارتفاعُ لوحة المفاتيح حين تكتب الشاشةُ نفسُها (لا نافذةٌ فوقها) — وإلا صفر. أندرويد يعطيه **فوق شريط التنقّل** */
export function usePageKeyboard(): number {
  return useSyncExternalStore(subscribe, () => (windows > 0 ? 0 : height));
}

/** نافذةٌ مستقلّةٌ فيها خاناتٌ وترفع نفسَها — ما دامت مفتوحة لا تتحرّك الأرضُ تحتها */
export function useOwnKeyboard(open: boolean): void {
  useEffect(() => {
    if (!open) return undefined;
    windows += 1;
    tell();
    return () => {
      windows -= 1;
      tell();
    };
  }, [open]);
}
