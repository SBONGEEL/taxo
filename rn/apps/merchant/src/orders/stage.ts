// **أين وصل الطلب** — كلمةٌ واحدةٌ وشريطان، للهاتف وللكاشير. والحالُ من الخادم وحدَه.
import { amount, clock, isZero, ltr, mmss, sign } from '@taxo/delivery/kit/format';

import type { DeviceOrder, LiveOrder, OrderStatus, RefuseReason, StoreOrder } from '../api/types';

/**
 * `new` ينتظر جوابي · `prep` يُجهَّز ولا كابتن · `way` يُجهَّز والكابتن قادم · `wait` جاهزٌ والكابتن قادم ·
 * `late` جاهزٌ ولا كابتن · `here` الكابتنُ عندي · `gone` خرج من المتجر · `old` انتهى
 */
export type Stage = 'new' | 'prep' | 'way' | 'wait' | 'late' | 'here' | 'gone' | 'old';

const OVER: ReadonlySet<OrderStatus> = new Set(['delivered', 'cancelled', 'rejected', 'expired']);
const IN_STORE: ReadonlySet<OrderStatus> = new Set(['placed', 'accepted', 'preparing', 'ready']);

export const isOver = (order: LiveOrder) => OVER.has(order.status);
/** ما زال في يد المتجر */
export const inStore = (order: LiveOrder) => IN_STORE.has(order.status);

export function stageOf(order: LiveOrder): Stage {
  if (OVER.has(order.status)) return 'old';
  if (order.status === 'placed') return 'new';
  if (!IN_STORE.has(order.status)) return 'gone';
  if (order.captain && order.captain_arrived_at) return order.status === 'ready' ? 'here' : 'way';
  if (order.status === 'ready') return order.captain ? 'wait' : 'late';
  return order.captain ? 'way' : 'prep';
}

/** شريطُ المتجر وشريطُ الكابتن: كم امتلأ كلٌّ منهما */
export const FILL: Record<Stage, [number, number]> = {
  new: [0, 0],
  prep: [0.62, 0],
  way: [0.8, 0.55],
  wait: [1, 0.6],
  late: [1, 0],
  here: [1, 1],
  gone: [1, 1],
  old: [1, 1],
};
/** أيُّ الشريطين يُنتظر */
export const WAITING: Record<Stage, 'store' | 'captain' | null> = { new: 'store', prep: 'store', way: 'store', wait: 'captain', late: 'captain', here: null, gone: null, old: null };

export const name = (order: LiveOrder) => order.captain?.name.trim().split(/\s+/)[0] ?? 'الكابتن';
export const number = (order: LiveOrder) => ltr(`#${order.order_no}`);
export const minutes = (from: number, to: number) => Math.max(0, Math.round((to - from) / 60_000));
export const readyAt = (order: LiveOrder) => order.timeline.findLast((row) => row.status === 'ready')?.at ?? null;

/** السطرُ تحت رقم الطلب. `left`: ثواني القبول الباقية */
export function told(order: LiveOrder, now: number, left: number): string {
  const due = order.expected_ready_at === null ? null : new Date(order.expected_ready_at).getTime();
  const when = due === null ? 'يُجهَّز' : due > now ? `جاهز بعد ${Math.max(1, minutes(now, due))} د` : `تأخّر ${Math.max(1, minutes(due, now))} د`;
  const since = readyAt(order);
  switch (stageOf(order)) {
    case 'new':
      return left > 0 ? `اقبل خلال ${ltr(mmss(left))}` : 'انتهى وقت القبول';
    case 'prep':
      return when;
    case 'way':
      return order.captain_arrived_at ? `${name(order)} وصل وينتظر` : `${when}، ${name(order)} في الطريق`;
    case 'wait':
      return `جاهز، ${name(order)} في الطريق`;
    case 'late':
      return since ? `لا كابتن بعد، جاهز منذ ${Math.max(1, minutes(new Date(since).getTime(), now))} د` : 'لا كابتن بعد';
    case 'here':
      return `${name(order)} عندك الآن`;
    case 'gone':
      return order.status === 'pending_review' ? 'يراجعه مشرف TAXO' : 'مع الكابتن';
    case 'old':
      return ended(order);
  }
}

export const REASONS: { key: RefuseReason; title: string }[] = [
  { key: 'out_of_stock', title: 'نفد صنف من الطلب' },
  { key: 'too_busy', title: 'ضغط في التحضير' },
  { key: 'closing', title: 'المتجر يغلق الآن' },
  { key: 'cannot_deliver_note', title: 'لا نستطيع تنفيذ الملاحظة' },
  { key: 'other', title: 'سبب آخر' },
];

/** كيف انتهى */
export function ended(order: LiveOrder): string {
  if (order.status === 'delivered') return order.closed_at ? `سُلّم ${ltr(clock(order.closed_at))}` : 'سُلّم';
  if (order.status === 'expired') return 'انتهى وقته بلا رد';
  if (order.cancelled_by === 'customer') return 'ألغاه الزبون';
  if (order.status === 'rejected' || order.cancelled_by === 'merchant') return `اعتذرت عنه: ${why(order)}`;
  return 'أغلقه مشرف TAXO';
}

export function why(order: LiveOrder): string {
  return order.cancel_note ?? REASONS.find((row) => row.key === order.cancel_reason)?.title ?? 'بلا سبب مكتوب';
}

/** ما للمتجر من هذا الطلب، ومن يدفعه */
export interface Due {
  money: string;
  cash: boolean;
  title: string;
  note: string;
}

export function dueOf(order: LiveOrder & (Partial<Pick<StoreOrder, 'merchant_net'>> & Partial<Pick<DeviceOrder, 'cash_due'>>)): Due {
  const cash = order.payment_method === 'cash';
  const money = order.merchant_net ?? (order.cash_due !== undefined && !isZero(order.cash_due) ? order.cash_due : order.subtotal);
  return cash
    ? { money, cash, title: 'يدفع لك الكابتن نقداً', note: 'حين يستلم الطلب' }
    : { money, cash, title: 'مدفوع من المحفظة', note: 'يصلك مع كشف التسوية' };
}

export const cashText = (money: string, currency: LiveOrder['currency']) => `${ltr(amount(money))} ${sign(currency)}`;
export const count = (order: LiveOrder) => order.items.reduce((sum, line) => sum + line.qty, 0);
export const pays = (order: LiveOrder) => (order.payment_method === 'cash' ? 'نقداً' : 'محفظة');
export const PREP = [10, 15, 20, 30];
