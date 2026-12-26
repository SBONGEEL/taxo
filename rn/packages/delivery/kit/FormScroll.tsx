// **قائمةٌ فيها ما يُكتب** — حين تظهر لوحةُ المفاتيح يُرفع الحقلُ المكتوبُ فيه فوقها وفوق زرّ الأسفل.
// مقيسٌ على S21 (2083): «رقم الحوالة» اختفى خلف زرّ «أرسل للتأكيد» وصاحبُه يكتب فيه.
import { type ComponentRef, useCallback, useEffect, useRef } from 'react';
import { ScrollView, type ScrollViewProps, TextInput } from 'react-native';

import { useTyping } from './KeyboardRoom';

/** ما يحجبه زرُّ الأسفل من القائمة، وفسحةٌ تحت الحقل */
const DOCKED = 104;

export function FormScroll({ docked = true, onScroll, ...rest }: ScrollViewProps & { docked?: boolean }) {
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const at = useRef(0);
  const typing = useTyping();
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lift = useCallback(() => {
    clearTimeout(wait.current);
    // بعد أن تأخذ الشاشةُ ارتفاعَها الجديد
    wait.current = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const view = list.current?.getNativeScrollRef();
      if (!input || !view) return;
      view.measureInWindow((_x, top, _w, height) => {
        input.measureInWindow((_ix, y, _iw, tall) => {
          const hidden = y + tall + 12 - (top + height - (docked ? DOCKED : 0));
          if (hidden > 0) list.current?.scrollTo({ y: at.current + hidden, animated: true });
        });
      });
    }, 120);
  }, [docked]);
  useEffect(() => {
    if (typing) lift();
    return () => clearTimeout(wait.current);
  }, [lift, typing]);
  return (
    <ScrollView
      ref={list}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={32}
      onScroll={(event) => {
        at.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      }}
      onFocus={lift}
      {...rest}
    />
  );
}
