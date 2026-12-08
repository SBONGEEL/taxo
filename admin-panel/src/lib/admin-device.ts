/** **جسرُ ما يخصّ الهاتف** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٣) — مرآةُ `AdminDevicePlugin.java`.
 *
 * قفلُ البصمة ومهلتُه · اختصاراتُ الضغط المطوّل · أرقامُ الودجة · وحدثُ `openPath` (اختصارٌ أو ودجةٌ تفتح صفحتَها).
 *
 * **كلُّ نداءٍ يصمت إن فشل**: في المتصفّح لا ملحق، **وغلافٌ أقدمُ من هذه الحزمة** لا يعرفه (الشاشاتُ من الخادم قد تسبق الحزمة) —
 * فيبقى كلُّ شيءٍ كما كان بلا سطرٍ أحمر. **ولا سرَّ يعبر هنا**: أعدادٌ جامعةٌ ومساراتٌ وأسماءُ صفحات.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

import type { Overview } from "@/api/types";

export interface LockState {
  available: boolean;
  enabled: boolean;
  minutes: number;
}

interface AdminDeviceNative {
  lock(): Promise<LockState>;
  setLock(options: { enabled?: boolean; minutes?: number }): Promise<LockState>;
  lockNow(): Promise<void>;
  setSession(options: { active: boolean }): Promise<void>;
  setShortcuts(options: { items: { path: string; label: string }[] }): Promise<void>;
  setWidget(numbers: Record<string, number>): Promise<void>;
  addListener(event: "openPath", listener: (data: { path: string }) => void): Promise<PluginListenerHandle>;
  permissions(): Promise<{ rows: DevicePermission[] }>;
  openPermission(options: { key: DevicePermission["key"] }): Promise<void>;
}

/** **«جاهزية التطبيق»** (§١٥٠) — ما يعلنه بيانُ تطبيق المشرف وحدَه */
export interface DevicePermission {
  key: "notifications" | "install_updates";
  on: boolean;
}

const native = Capacitor.isNativePlatform() ? registerPlugin<AdminDeviceNative>("AdminDevice") : null;

export async function lockState(): Promise<LockState | null> {
  try {
    return native ? await native.lock() : null;
  } catch {
    return null;
  }
}

export async function setLock(options: { enabled?: boolean; minutes?: number }): Promise<LockState | null> {
  try {
    return native ? await native.setLock(options) : null;
  } catch {
    return null;
  }
}

/** **الصفحاتُ اليوميّة للضغط المطوّل** — بترتيبها، ويُرشَّح منها ما تملكه الجلسة */
export const DAILY_SHORTCUTS = [
  { path: "/drivers?tab=review", label: "الكباتن" },
  { path: "/alerts", label: "الإشعارات" },
  { path: "/support", label: "الشكاوى" },
  { path: "/live-map", label: "الرحلات الحيّة" },
  { path: "/overview", label: "الرئيسيّة" },
];

/** **الجلسةُ فُتحت أو أُغلقت** — تُسلِّح القفلَ وتضع الاختصارات، أو تمحوهما مع الودجة */
export async function syncDeviceSession(active: boolean, shortcuts: { path: string; label: string }[]): Promise<void> {
  if (!native) return;
  try {
    await native.setSession({ active });
    if (active) await native.setShortcuts({ items: shortcuts.slice(0, 4) });
  } catch {
    // غلافٌ أقدم — لا شيء
  }
}

/** **أرقامُ الرئيسيّة للودجة** — ما قرأته الصفحةُ للتوّ، لا نداءٌ ثانٍ */
export function pushWidget(data: Overview): void {
  if (!native) return;
  native
    .setWidget({
      online: data.online_drivers,
      active: data.active_rides,
      completed: data.completed_rides,
      review: data.pending_review,
      documents: data.pending_documents,
    })
    .catch(() => undefined);
}

export async function listenToOpenPath(onPath: (path: string) => void): Promise<() => void> {
  if (!native) return () => undefined;
  try {
    const handle = await native.addListener("openPath", (data) => {
      if (typeof data?.path === "string" && data.path.startsWith("/")) onPath(data.path);
    });
    return () => void handle.remove();
  } catch {
    return () => undefined;
  }
}

// ── **تنبيهُ التحديث** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١) — مرآةُ `appVersion`/`installUpdate` في `AdminDevicePlugin.java`
interface UpdateNative {
  appVersion(): Promise<{ code: number; name: string }>;
  installUpdate(options: { base64: string; sha256: string }): Promise<void>;
}

const updater = Capacitor.isNativePlatform() ? registerPlugin<UpdateNative>("AdminDevice") : null;

/** رقمُ الإصدار المثبَّت (`versionCode`) — **أو `null`** في المتصفّح وفي غلافٍ أقدمَ من هذه الحزمة */
export async function installedVersion(): Promise<{ code: number; name: string } | null> {
  try {
    return updater ? await updater.appVersion() : null;
  } catch {
    return null;
  }
}

/** **يسلّم الحزمةَ للمثبّت** بعد أن يطابق الغلافُ بصمتَها واسمَها ورقمَها وشهادتَها — والرفضُ برمزٍ يُسمّى (`sha256_mismatch` …) */
export async function installUpdate(base64: string, sha256: string): Promise<void> {
  if (!updater) throw new Error("unsupported");
  await updater.installUpdate({ base64, sha256 });
}

/** **أذوناتُ الجهاز** (§١٥٠) — فارغةٌ في المتصفّح وفي غلافٍ أقدمَ لا يعرف الباب */
export async function devicePermissions(): Promise<DevicePermission[]> {
  try {
    return native ? ((await native.permissions()).rows ?? []) : [];
  } catch {
    return [];
  }
}

/** **الصفحةُ بعينها**: إشعاراتُ التطبيق، أو «التثبيت من هذا المصدر» */
export async function openDevicePermission(key: DevicePermission["key"]): Promise<void> {
  try {
    if (native) await native.openPermission({ key });
  } catch {
    // غلافٌ أقدم — لا بابَ يُفتح
  }
}

/** **حوارُ النظام للإشعارات أوّلاً** — `true` إن مُنحت؛ والرفضُ (أو الرفضُ النهائيُّ بلا حوار) يقع على الصفحة */
export async function requestNotifications(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    return (await PushNotifications.requestPermissions()).receive === "granted";
  } catch {
    return false;
  }
}
