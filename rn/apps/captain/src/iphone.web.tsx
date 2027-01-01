// **كابتنُ الآيفون** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، الثاني/٣، SPEC §١٩٣): الآيفونُ يوقف الصفحةَ حين تُقفل الشاشةُ أو يخرج منها —
//   · الشاشةُ تبقى مضاءةً ما دام متّصلاً (`wakeLock`) وتُطلب من جديدٍ كلّما عاد.
//   · وقبل أوّل اتّصالٍ يُقال له ذلك بوضوح، **ومن اللمسة نفسِها** يُسأل عن الإشعارات (الآيفونُ لا يقبل السؤالَ إلا بلمسة).
// والخادمُ يُخرجه بعد نصف دقيقةٍ من غيابه (`ws/routes.py → _iphone_watch`)، ويعود وحدَه حين يعود.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, Sheet, Txt, useUi } from '@taxo/ui';

const TOLD = 'taxo.driver.iphone.told';

let open: ((answer: (go: boolean) => void) => void) | null = null;

export function beforeStart(): Promise<boolean> {
  if (!open || localStorage.getItem(TOLD) === '1') return Promise.resolve(true);
  return new Promise((resolve) => open?.(resolve));
}

interface Lock {
  release(): Promise<void>;
}

export function useAwake(online: boolean): void {
  useEffect(() => {
    const source = (navigator as Navigator & { wakeLock?: { request(kind: 'screen'): Promise<Lock> } }).wakeLock;
    if (!online || !source) return undefined;
    let lock: Lock | null = null;
    let live = true;
    const take = () => {
      if (document.hidden || !live) return;
      source
        .request('screen')
        .then((got) => {
          if (live) lock = got;
          else void got.release();
        })
        .catch(() => undefined);
    };
    take();
    document.addEventListener('visibilitychange', take);
    // رفضه الآيفونُ قبل لمسة — تُعاد مع أوّل لمسة
    document.addEventListener('touchend', take, { once: true });
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', take);
      document.removeEventListener('touchend', take);
      void lock?.release().catch(() => undefined);
    };
  }, [online]);
}

/** **لمسةُ إشعار «طلب قريب» تفتحه** — في الصفحة المفتوحة برسالةٍ من العامل، وفي صفحةٍ جديدةٍ من عنوانها (`?nearby=`) */
export function useIphoneNearby(openAlert: (alertId: string) => void): void {
  const last = useRef(openAlert);
  last.current = openAlert;
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const first = query.get('nearby');
    if (first) {
      history.replaceState(null, '', location.pathname);
      last.current(first);
    }
    const hear = (event: MessageEvent) => {
      const told = event.data as { type?: string; data?: { type?: string; alert_id?: string } } | null;
      if (told?.type === 'taxo:notification-tap' && told.data?.type === 'nearby_request' && told.data.alert_id) last.current(told.data.alert_id);
    };
    navigator.serviceWorker?.addEventListener('message', hear);
    return () => navigator.serviceWorker?.removeEventListener('message', hear);
  }, []);
}

export function IphoneStart() {
  const ui = useUi();
  const [answer, setAnswer] = useState<{ go: (go: boolean) => void } | null>(null);
  useEffect(() => {
    open = (go) => setAnswer({ go });
    return () => {
      open = null;
    };
  }, []);
  const settle = (go: boolean) => {
    answer?.go(go);
    setAnswer(null);
  };
  const start = () => {
    localStorage.setItem(TOLD, '1');
    if ('Notification' in window && Notification.permission === 'default')
      void Notification.requestPermission()
        .then((given) => given === 'granted' && window.dispatchEvent(new Event('taxo:push-allowed')))
        .catch(() => undefined);
    settle(true);
  };
  return (
    <Sheet open={answer !== null} onClose={() => settle(false)} title={ui.pick('قبل أن تبدأ', 'Avant de commencer')} testID="iphone-start">
      <View style={styles.body}>
        <Txt style={styles.main}>{ui.pick('على الآيفون اترك TAXO مفتوحاً على الشاشة حتى توصلك الطلبات', 'Sur iPhone, gardez TAXO ouvert à l’écran pour recevoir les demandes')}</Txt>
        <Txt v="body" color={ui.c.muted}>
          {ui.pick('إذا أقفلت الشاشة أو فتحت تطبيقاً آخر يتوقف الاستقبال، ويعود وحده حين ترجع.', 'Si vous verrouillez l’écran ou changez d’application, la réception s’arrête et reprend à votre retour.')}
        </Txt>
        <Button testID="iphone-start-go" label={ui.pick('فهمت، ابدأ', 'Compris, commencer')} size="md" onPress={start} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: space.md, paddingBottom: space.md }, main: { fontSize: 18, lineHeight: 30 } });
