// **سؤالُ التأكيد بهويّة التطبيق** — ورقةٌ من الأسفل بزرّين، لا نافذةَ الهاتف الرماديّة. والإغلاقُ بأيِّ طريقٍ جوابُه «لا».
import { type ReactNode, createContext, useCallback, useContext, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Sheet, useUi } from '@taxo/ui';

import { Cta } from './parts';
import { T } from './text';

interface Question {
  title: string;
  body: string;
  yes: string;
  no: string;
  /** أيُّ الجوابين هو الزرُّ الأوّل؛ وما يحذف أو يُلغي لا يكون أوّلاً */
  lead?: 'yes' | 'no';
}

const Context = createContext<((question: Question) => Promise<boolean>) | null>(null);

/** `true` = وافق */
export function useAsk(): (question: Question) => Promise<boolean> {
  const held = useContext(Context);
  if (held === null) throw new Error('useAsk خارج AskProvider');
  return held;
}

export function AskProvider({ children }: { children: ReactNode }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  // يبقى مكتوباً حتى تنزل الورقة
  const [question, setQuestion] = useState<Question | null>(null);
  const reply = useRef<((yes: boolean) => void) | null>(null);
  const answer = useCallback((yes: boolean) => {
    setOpen(false);
    reply.current?.(yes);
    reply.current = null;
  }, []);
  const ask = useCallback((next: Question) => {
    reply.current?.(false);
    setQuestion(next);
    setOpen(true);
    return new Promise<boolean>((done) => {
      reply.current = done;
    });
  }, []);
  const yes = question ? <Cta key="yes" quiet={question.lead !== 'yes'} label={question.yes} onPress={() => answer(true)} testID="ask-yes" /> : null;
  const no = question ? <Cta key="no" quiet={question.lead === 'yes'} label={question.no} onPress={() => answer(false)} testID="ask-no" /> : null;
  return (
    <Context.Provider value={ask}>
      {children}
      <Sheet open={open} onClose={() => answer(false)} testID="ask">
        <T as="section" center accessibilityRole="header">
          {question?.title ?? ''}
        </T>
        <T center color={ui.c.muted} style={styles.body}>
          {question?.body ?? ''}
        </T>
        <View style={styles.buttons}>{question?.lead === 'yes' ? [yes, no] : [no, yes]}</View>
      </Sheet>
    </Context.Provider>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 4, marginBottom: 18 },
  buttons: { gap: 10 },
});
