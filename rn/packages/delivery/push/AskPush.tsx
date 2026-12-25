// **«أخبرني حين يتحرّك طلبي»** — بطاقةٌ في الطلب الجاري وفي صفحة الإشعارات، تختفي حين يأذن. لا نافذةَ تقفز من نفسها.
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { useFeedback } from '../kit/feedback';
import { useLook } from '../kit/look';
import { T } from '../kit/text';
import { PUSH, type PushState, askSystem, pushState } from './push';

/** يطلب الإذنَ من النظام إن لم يُعطَ — لمن ضغط زرّاً لا معنى له بلا إشعار */
export function useAskPush(): () => Promise<void> {
  return useCallback(async () => {
    if (PUSH) await askSystem().catch(() => undefined);
  }, []);
}

interface AskProps {
  title?: string;
  body?: string;
  done?: string;
}

export function AskPush({ title = 'نخبرك حين يتحرّك طلبك؟', body = 'حين يقبله المتجر، وحين يصل الكابتن', done = 'سنخبرك حين يتحرّك طلبك' }: AskProps) {
  const ui = useUi();
  const look = useLook();
  const { say } = useFeedback();
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    if (!PUSH) return;
    const read = () => void pushState().then(setState, () => undefined);
    read();
    // قد يأذن من إعدادات الهاتف ويعود
    const back = AppState.addEventListener('change', (now) => {
      if (now === 'active') read();
    });
    return () => back.remove();
  }, []);
  if (!PUSH || state === null || state === 'on') return null;
  const blocked = state === 'blocked';
  const press = async () => {
    if (blocked) return Linking.openSettings();
    try {
      const now = await askSystem();
      setState(now);
      if (now === 'on') say(done);
    } catch {
      say('تعذّر تفعيل الإشعارات الآن. أعد المحاولة.');
    }
  };
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
        <LineIcon name="bell" size={20} />
      </View>
      <View style={styles.text}>
        <T as="row">{title}</T>
        <T as="small" color={ui.c.muted}>
          {blocked ? 'الإشعارات مغلقة من إعدادات هاتفك' : body}
        </T>
      </View>
      <Press label={blocked ? 'افتح الإعدادات' : 'فعّل الإشعارات'} onPress={press} style={[styles.button, { backgroundColor: ui.c.accent }]}>
        <T as="chipOn" color={ui.c.onAccent}>
          {blocked ? 'الإعدادات' : 'فعّلها'}
        </T>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 74, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 11, paddingStart: 14, paddingEnd: 9, paddingVertical: 10 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  button: { height: 46, borderRadius: 23, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center' },
});
