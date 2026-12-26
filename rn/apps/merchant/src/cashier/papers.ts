// **ما يُكتب على الورق** — ورقةُ المطبخ بلا سعرِ صنف، وورقةُ الكيس بحسابها كاملاً، وورقةُ الإلغاء. **بلا هاتف الزبون ولا عمولة.**
import { amount, clock, isZero, ltr, sign } from '@taxo/delivery/kit/format';

import type { DeviceOrder, DevicePlace } from '../api/types';
import type { Paper, PaperLine } from '../native/cashier';
import { cashText, dueOf, number, why } from '../orders/stage';

const time = (iso: string) => ltr(clock(iso));
const date = (iso: string) => {
  const at = new Date(iso);
  return ltr(`${at.getDate()}/${at.getMonth() + 1}/${at.getFullYear()}`);
};

function lines(order: DeviceOrder, priced: boolean): PaperLine[] {
  return order.items.map((line) => ({ qty: line.qty, name: line.item_name, options: line.options.map((row) => row.option).join('، '), money: priced ? amount(line.line_total) : '' }));
}

export function kitchen(order: DeviceOrder): Paper {
  const due = dueOf(order);
  return {
    kind: 'kitchen',
    time: time(order.placed_at),
    number: String(order.order_no),
    lines: lines(order, false),
    note: order.customer_note,
    due: due.cash ? { title: 'يدفع الكابتن', money: cashText(due.money, order.currency), foot: 'نقداً، قبل أن يأخذ الطلب' } : { title: 'مدفوع من المحفظة', money: '', foot: 'لا تأخذ من الكابتن شيئاً' },
  };
}

export function bag(order: DeviceOrder, place: DevicePlace): Paper {
  const sums: [string, string][] = [
    ['الأصناف', amount(order.subtotal)],
    ['التوصيل', amount(order.delivery_fee)],
  ];
  if (!isZero(order.service_fee)) sums.push(['الخدمة', amount(order.service_fee)]);
  return {
    kind: 'bag',
    store: place.store_name,
    date: `${date(order.placed_at)}، ${time(order.placed_at)}`,
    number: number(order),
    lines: lines(order, true),
    sums,
    total: ['المجموع', `${ltr(amount(order.total))} ${sign(order.currency)}`],
    paid: order.payment_method === 'cash' ? 'نقداً عند الباب' : 'مدفوع من المحفظة',
    customer: `${order.customer_name}، ${order.address_text}`,
    foot: 'صحتين وعافية. مشكلة؟ من «طلباتي» في التطبيق',
  };
}

export const cancelled = (order: DeviceOrder): Paper => ({ kind: 'cancel', time: time(order.closed_at ?? order.placed_at), number: String(order.order_no), reason: why(order) });
