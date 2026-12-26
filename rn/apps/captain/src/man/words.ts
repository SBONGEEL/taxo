// كلماتُ وضع التوصيل وحسابُ عرضٍ واحد: كم يعيد للزبون. وما عداه من المال يكتبه الخادم.
import { Linking } from 'react-native';

import { linksFor } from '@/lib/external-maps';
import type { Money } from '@taxo/delivery/api/types';
import { clock, ltr } from '@taxo/delivery/kit/format';

import type { CaptainOrder } from './api';

export const number = (no: number) => ltr(`#${no}`);

export function orders(count: number): string {
  if (count === 0) return 'لا طلبات بعد';
  if (count === 1) return 'طلب واحد';
  if (count === 2) return 'طلبان';
  return count <= 10 ? `${count} طلبات` : `${count} طلباً`;
}

export const passed = (iso: string) => new Date(iso).getTime() < Date.now();

/** متى يجهز — وموعدٌ فات لا يُعرض موعداً، وما جهز لا يُقال إنه يتأخّر */
export function readyAt(iso: string, ready = false): string {
  if (ready) return 'الطلب جاهز';
  return passed(iso) ? 'يتأخّر قليلاً' : `يجهز ${clock(iso)}`;
}

const mils = (value: Money) => Math.round(Number(value) * 1000);
const money = (value: number): Money => (value / 1000).toFixed(3);

/** ما يعيده للزبون من ورقةٍ أعطاها — و`null`: أعطاه المبلغَ نفسَه */
export function change(given: number, due: Money): Money | null {
  const back = given * 1000 - mils(due);
  return back > 0 ? money(back) : null;
}

export const above = (note: number, due: Money) => note * 1000 > mils(due);

/** ما بقي من مستحقٍّ سُدّد بعضُه */
export const rest = (amount: Money, collected: Money): Money => money(mils(amount) - mils(collected));

/** زيادةٌ أو نقصٌ على ما معه، بين الصفر وسقف الإدارة */
export function step(value: Money, by: number, max: Money): Money {
  return money(Math.min(mils(max), Math.max(0, mils(value) + by * 1000)));
}

export const arrivedAt = (order: CaptainOrder, where: 'store' | 'customer') => order.steps.includes(`arrived_${where}`);
export const pickedUp = (order: CaptainOrder) => order.status === 'picked_up';

/** يفتح تطبيقَ الملاحة الذي اختاره في إعداداته، وإلا فالخرائطُ في المتصفّح */
export async function navigate(to: { lat: number; lng: number }, label: string): Promise<boolean> {
  for (const url of linksFor({ lat: to.lat, lng: to.lng, label, cta: label })) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // لا تطبيقَ يفتحه — يُجرَّب التالي
    }
  }
  return false;
}

export function dial(phone: string): void {
  void Linking.openURL(`tel:${phone}`).catch(() => undefined);
}

/** أسبابُ تعذّر التسليم — مفاتيحُ الخادم (`dispute_options.REASONS`) */
export const REASONS: { key: string; text: string; early?: boolean }[] = [
  { key: 'no_answer', text: 'لا يردّ' },
  { key: 'not_there', text: 'لا أحد هناك' },
  { key: 'refused', text: 'رفض الاستلام' },
  { key: 'cannot_pay', text: 'ليس معه الثمن' },
  { key: 'wrong_address', text: 'العنوان خاطئ' },
  { key: 'cannot_reach', text: 'تعذّر الوصول', early: true },
  { key: 'other', text: 'سبب آخر', early: true },
];

/** ممّ نشأ المستحقّ (`DriverDebtSource` في الخادم) */
export const SOURCES: Record<string, string> = {
  store_commission: 'حصة TAXO من طلب نقدي',
  service_fee: 'رسم الخدمة من طلب نقدي',
  ride_commission: 'عمولة رحلة نقدية',
  intercity_commission: 'عمولة رحلة بين المدن',
};
