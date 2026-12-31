// **«من وصله التحديث»** (أمرُ المالك ٣١/١٢ الرابع) — مرّةً لكلِّ نسخةٍ عملت فعلاً على هذا الهاتف (`packages/core/src/live-update.ts`).
// هنا لا في `api/endpoints.ts`: المنقولُ نسخةٌ من التطبيق السابق، وهذه ميزةٌ لا وجودَ لها فيه.

import { App } from '@capacitor/app';

import { api } from '@/api/client';
import { deviceId } from '@/lib/device';

export async function reportAppUpdate(app: string, update: string | null, bundle: number): Promise<void> {
  const { build } = await App.getInfo();
  await api.post<void>(`/app-updates/${app}/running`, { update_id: update, bundle, build: Number(build) || 0, device_id: deviceId() });
}
