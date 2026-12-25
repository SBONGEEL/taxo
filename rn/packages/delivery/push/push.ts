// **الإشعارات** — رمزُ هذا الهاتف عند الخادم ما دام صاحبُه داخلاً ومأذوناً، ويُمحى قبل الخروج.
//
// **والإذنُ لا يُطلب عند الفتح** (أمرُ المالك ٢٥/١٢ السادس): يُطلب حين يفهم لماذا — بعد أن أرسل طلباً، أو حين يضغط «نبّهني».
import * as Notifications from 'expo-notifications';

import { forgetDevice, registerDevice } from '../api/account';
import { app } from '../config';
import { deviceId } from '../state/device';

/** بناءٌ بلا تسجيلٍ في خدمة الإشعارات لا يعرض شيئاً منها */
export const PUSH = process.env.EXPO_PUBLIC_DELIVERY_PUSH === '1';
const CHANNEL = 'orders';

export type PushState = 'off' | 'on' | 'blocked';

function stateOf(held: Notifications.NotificationPermissionsStatus): PushState {
  return held.granted ? 'on' : held.canAskAgain ? 'off' : 'blocked';
}

if (PUSH)
  Notifications.setNotificationHandler({
    handleNotification: () => Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });

export async function pushState(): Promise<PushState> {
  return stateOf(await Notifications.getPermissionsAsync());
}

/** يسأل النظامَ مرّةً — ومن رفض مرّتين يُحال إلى إعدادات هاتفه */
export async function askSystem(): Promise<PushState> {
  // قبل السؤال: أندرويد 13 لا يسأل عن تطبيقٍ بلا قناة
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: app().channel, importance: Notifications.AndroidImportance.HIGH, lightColor: '#F05A28' });
  const now = stateOf(await Notifications.requestPermissionsAsync());
  if (now === 'on') await enrol();
  return now;
}

/** يُسجَّل الهاتفُ إن كان مأذوناً — عند كلِّ فتحٍ، فالرمزُ يتبدّل */
export async function enrol(): Promise<void> {
  if (!PUSH || (await pushState()) !== 'on') return;
  const held = await Notifications.getDevicePushTokenAsync();
  await registerDevice(deviceId(), String(held.data), process.env.EXPO_PUBLIC_DELIVERY_VERSION ?? 'rn');
}

/** قبل الخروج — لا يصل إشعارُ حسابٍ إلى هاتفٍ غادره */
export async function withdraw(): Promise<void> {
  if (PUSH) await forgetDevice(deviceId());
}

type Response = Notifications.NotificationResponse;

function dataOf(response: Response): Record<string, unknown> {
  const { content, trigger } = response.notification.request;
  const remote = trigger && 'remoteMessage' in trigger ? (trigger.remoteMessage as { data?: Record<string, unknown> } | null)?.data : undefined;
  return { ...remote, ...content.data };
}

/** ضغطُ إشعارٍ — ومنه الذي فتح التطبيقَ من إغلاقه، مرّةً واحدة */
export function onOpened(go: (data: Record<string, unknown>) => void): () => void {
  if (!PUSH) return () => undefined;
  const first = Notifications.getLastNotificationResponse();
  if (first) {
    Notifications.clearLastNotificationResponse();
    go(dataOf(first));
  }
  const heard = Notifications.addNotificationResponseReceivedListener((response) => {
    Notifications.clearLastNotificationResponse();
    go(dataOf(response));
  });
  return () => heard.remove();
}
