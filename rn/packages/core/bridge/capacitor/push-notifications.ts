// **بديلُ `@capacitor/push-notifications`** — **لم تُبنَ الإشعاراتُ بعد** (مرحلتُها بعد الشاشات — أمرُ المالك ٢٤/١٢ البند ٥).
//
// `Capacitor.isPluginAvailable("PushNotifications")` تجيب «لا» ⇒ `lib/push` المنقولُ يعيد «غيرُ مدعومة» ولا ينادي شيئاً ممّا هنا،
// فلا يُسجَّل الجهازُ عند الخادم ولا يُدَّعى وصولُ إشعار. وما هنا أسماءٌ بأنواعها ليُنقل `lib/push` كما هو، وكلُّ نداءٍ يُرفض صريحاً.
// (انظر `bridge/README.md`.)

interface Handle {
  remove: () => Promise<void>;
}

interface Permission {
  receive: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied';
}

interface Received {
  title?: string;
  body?: string;
  data?: unknown;
}

const unbuilt = (): Promise<never> => Promise.reject(new Error('الإشعاراتُ غيرُ مبنيّةٍ في هذه النسخة'));

export const PushNotifications = {
  checkPermissions: (): Promise<Permission> => unbuilt(),
  requestPermissions: (): Promise<Permission> => unbuilt(),
  register: (): Promise<void> => unbuilt(),
  listChannels: (): Promise<{ channels: { id: string }[] }> => unbuilt(),
  // `notification`: ما يحمله حدثُ النقر على الإشعار (`pushNotificationActionPerformed`) — يقرؤه `lib/push` في تطبيق الكابتن
  addListener: (_event: string, _listener: (item: Received & { value: string; notification: Received }) => void): Promise<Handle> =>
    unbuilt(),
};
