// **بديلٌ كاملٌ لـ`lib/firebase`** — الأصلُ مكتبةُ Firebase **للويب** (reCAPTCHA وعاملُ الرسائل في المتصفّح)، ولا مقابلَ لها هنا.
// الأسماءُ المصدَّرةُ هي أسماءُ الأصل (`customer-app/src/lib/firebase.ts`) بتواقيعها، ليُنقل من يستوردها كما هو.
//
// **الحال**:
//   · `requestPushToken` و`onForegroundMessage` و`onNotificationTap`: طريقُ **المتصفّح** للإشعارات — الأصلُ نفسُه يعيد «لا شيء»
//     حين لا عاملَ رسائل، وهنا كذلك. إشعاراتُ الهاتف طريقُها `lib/push` (لم تُبنَ بعد — `bridge/README.md`).
//   · `startPhoneVerification`: التحقّقُ برسالة Firebase — **لم يُبنَ بعد**، يُرفض صريحاً. يُبنى مع شاشات الدخول،
//     ولا يُعرض قبلها طريقٌ يصل إليه.

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  appId: string;
  messagingSenderId?: string;
}

export interface PhoneChallenge {
  /** يكمل التحقق ويعيد **رمز الهوية** الذي ترسله الواجهة للخلفية. */
  confirm(code: string): Promise<string>;
}

export async function startPhoneVerification(
  _config: FirebaseWebConfig,
  _phoneE164: string,
  _containerId: string,
): Promise<PhoneChallenge> {
  throw new Error('التحقّقُ برسالة Firebase لم يُبنَ في هذه النسخة بعد');
}

export async function requestPushToken(_config: FirebaseWebConfig, _vapidKey: string): Promise<string | null> {
  return null;
}

export async function onForegroundMessage(
  _config: FirebaseWebConfig,
  _handler: (payload: { title?: string; body?: string; data?: Record<string, string> }) => void,
): Promise<() => void> {
  return () => undefined;
}

export function onNotificationTap(_go: (path: string, data: Record<string, string>) => void): () => void {
  return () => undefined;
}
