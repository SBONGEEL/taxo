// **أبوابُ وضع التوصيل** (`/drivers/me/delivery`) — كلُّ بابٍ يغيّر شيئاً يعيد الحالَ كلَّها، فلا تُبنى حالٌ في الهاتف.
import { api, sendForm } from '@/api/client';
import { type Party, callDoor } from '@taxo/delivery/call/types';
import type { Currency, Money, OrderLine, OrderStatus, PaymentMethod } from '@taxo/delivery/api/types';
import { type Photo, asUpload } from '@taxo/delivery/kit/photo';

export interface OrderMoney {
  currency: Currency;
  payment_method: PaymentMethod;
  /** نقداً للمتجر عند الاستلام — وصفرٌ لطلب المحفظة */
  pay_merchant: Money;
  collect_from_customer: Money;
  earning: Money;
  /** ما قبضه عن TAXO فيسدّده */
  owed_to_taxo: Money;
}

export interface StoreStop {
  merchant_name: string;
  branch_name: string;
  address_text: string;
  phone: string | null;
  lat: number;
  lng: number;
}

export interface DeliveryOffer {
  order_id: string;
  order_no: number;
  store: StoreStop;
  money: OrderMoney;
  items_count: number;
  distance_to_store_km: string;
  distance_km: string;
  expected_ready_at: string | null;
  is_ready?: boolean;
  expires_at: string;
  seconds_left: number;
  seconds_given: number;
}

export interface CaptainOrder {
  id: string;
  order_no: number;
  status: OrderStatus;
  store: StoreStop;
  /** يغيب بعد نهاية الطلب */
  customer: { name: string; phone: string | null; address_text: string; note: string | null; lat: number; lng: number } | null;
  money: OrderMoney;
  items: OrderLine[];
  distance_km: string;
  expected_ready_at: string | null;
  steps: string[];
  code_locked: boolean;
  can_release: boolean;
  /** من يُكلَّم الآن من داخل التطبيق */
  calls: Party[];
  closed_at: string | null;
}

export interface DeliveryState {
  available: boolean;
  in_mode: boolean;
  since: string | null;
  blocker: { code: string; message: string } | null;
  currency: Currency;
  max_orders: number;
  cash_cap: Money;
  cash_max: Money;
  cash_on_hand: Money | null;
  cash_out: Money;
  cash_left: Money;
  today: { orders: number; earned: Money; in_cash: Money; in_wallet: Money };
  offer: DeliveryOffer | null;
  orders: CaptainOrder[];
}

/** مكالمةُ الطلب — بعميل الكابتن نفسِه */
export const calls = callDoor((method, path, body) => (method === 'GET' ? api.get(path) : api.post(path, body)));

const ROOT = '/drivers/me/delivery';
const door = (id: string, verb: string, body?: unknown) => api.post<DeliveryState>(`${ROOT}/orders/${id}/${verb}`, body);

export const getState = () => api.get<DeliveryState>(ROOT);
export const enter = () => api.post<DeliveryState>(`${ROOT}/enter`);
export const leave = () => api.post<DeliveryState>(`${ROOT}/leave`);
export const declareCash = (amount: Money) => api.put<DeliveryState>(`${ROOT}/cash`, { amount });
export const getPast = (limit = 30, offset = 0) => api.get<CaptainOrder[]>(`${ROOT}/orders?limit=${limit}&offset=${offset}`);

export const accept = (id: string) => door(id, 'accept');
export const decline = (id: string, noCash: boolean) => door(id, 'decline', { no_cash: noCash });
export const arrivedStore = (id: string) => door(id, 'arrived-store');
export const arrivedCustomer = (id: string) => door(id, 'arrived-customer');
export const release = (id: string) => door(id, 'release');
export const pickUp = (id: string, paid: boolean) => door(id, 'pickup', { paid_merchant: paid });
export const deliver = (id: string, code: string) => door(id, 'deliver', { code });

export function undeliverable(id: string, reason: string, note: string, photo: Photo): Promise<DeliveryState> {
  const form = new FormData();
  form.append('reason', reason);
  if (note) form.append('note', note);
  form.append('photo', asUpload(photo));
  return sendForm<DeliveryState>('POST', `${ROOT}/orders/${id}/undeliverable`, form);
}

export interface DebtPaid {
  currency: Currency;
  paid_amount: Money;
  left_amount: Money;
  blocked: boolean;
}
/** `key` من الشاشة: ضغطتان أو إعادةٌ بعد انقطاع — سدادٌ واحد */
export const payFromWallet = (key: string) => api.post<DebtPaid>(`${ROOT}/debt/pay-from-wallet`, { request_key: key });
