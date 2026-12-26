// **بديلُ `@capacitor/push-notifications`** — فوق الوحدة الأصليّة `modules/taxo-push` (أمرا المالك السابعُ والثامن ٢٦/١٢)، بالأبواب
// والأحداث نفسِها: فـ`lib/push` المنقولُ يطلب الإذنَ ويأخذ الرمزَ ويسمع «وصل» و«نُقر» بلا سطرٍ يتغيّر فيه.
//
// **وحزمةٌ بلا ملفّ التسجيل** (بُنيت بلا السرّ) أو بلا الوحدة: `pushAvailable()` تقول «لا» ⇒ `isPluginAvailable('PushNotifications')`
// «لا» ⇒ يسلك المنقولُ طريقَ «غيرُ مدعومة»، ولا يُدَّعى وصولُ إشعار. (انظر `bridge/README.md`.)

import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

type Receive = 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied';

interface Handle {
  remove: () => Promise<void>;
}

interface Received {
  title?: string;
  body?: string;
  data?: unknown;
}

/** ما يحمله أيُّ حدث — `value` للرمز، و`notification` للنقر، والباقي للواصل */
type Item = Received & { value: string; notification: Received };

interface PushEvent {
  event: string;
  data: string;
}

const taxoPush = requireOptionalNativeModule<{
  available(): boolean;
  permission(): Receive;
  asked(): void;
  register(): void;
  channels(): string[];
  listen(event: string): void;
  addListener(name: 'pushEvent', listener: (event: PushEvent) => void): { remove(): void };
}>('TaxoPush');

export function pushAvailable(): boolean {
  try {
    return taxoPush?.available() === true;
  } catch {
    return false;
  }
}

function built() {
  if (!taxoPush) throw new Error('الإشعاراتُ غيرُ مبنيّةٍ في هذه النسخة');
  return taxoPush;
}

export const PushNotifications = {
  checkPermissions: async (): Promise<{ receive: Receive }> => ({ receive: built().permission() }),

  requestPermissions: async (): Promise<{ receive: Receive }> => {
    const push = built();
    if (Platform.OS === 'android' && push.permission() !== 'granted') {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      push.asked();
    }
    return { receive: push.permission() };
  },

  register: async (): Promise<void> => built().register(),

  listChannels: async (): Promise<{ channels: { id: string }[] }> => ({ channels: built().channels().map((id) => ({ id })) }),

  addListener: async (event: string, listener: (item: Item) => void): Promise<Handle> => {
    const push = built();
    const heard = push.addListener('pushEvent', (sent) => {
      if (sent.event === event) listener(JSON.parse(sent.data) as Item);
    });
    // **بعد أن وُجد السامع**: ما وقع قبله (نقرةٌ فتحت التطبيقَ من إغلاقه) يُسلَّم الآن
    push.listen(event);
    return { remove: async () => heard.remove() };
  },
};
