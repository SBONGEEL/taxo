// عقدُ أبواب المتجر وجهازه — المبالغُ نصوصٌ عشريّةٌ كما تصل: **لا حسابَ مالٍ هنا**.
import type { Party } from '@taxo/delivery/call/types';
import type { Currency, Money, OrderLine, OrderStatus, PaymentMethod } from '@taxo/delivery/api/types';

export type { Currency, Money, OrderLine, OrderStatus, PaymentMethod };

// ------------------------------------------------------------------ المتجر

export type Category = 'restaurant' | 'cafe' | 'bakery' | 'sweets' | 'grocery' | 'produce' | 'pharmacy' | 'other';
export type StoreStatus = 'pending_review' | 'active' | 'rejected' | 'suspended';
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
/** `{"sat": [["10:00","23:00"]]}` — واليومُ الغائبُ مغلق */
export type Hours = Partial<Record<DayKey, [string, string][]>>;

export interface Branch {
  id: string;
  name: string;
  address_text: string;
  lat: number;
  lng: number;
  phone: string | null;
  opening_hours: Hours;
  status: 'active' | 'paused' | 'closed';
  paused_until: string | null;
  is_open_now: boolean;
  delivery_radius_km: string | null;
  prep_time_default_min: number;
}

export interface DocumentType {
  key: string;
  name: string;
  required: boolean;
}

export interface StoreDocument {
  id: string;
  doc_type: string;
  content_type: string;
  review_status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  reviewed_at: string | null;
  updated_at: string;
}

export interface Store {
  id: string;
  name: string;
  legal_name: string | null;
  owner_name: string | null;
  category: Category;
  is_taxoeat: boolean;
  status: StoreStatus;
  country_code: string;
  /** منطقةُ بلد المتجر — يومُ تقاريره يومُها */
  timezone: string;
  description: string | null;
  public_phone: string | null;
  logo_url: string | null;
  cover_url: string | null;
  cash_accepted: boolean;
  wallet_accepted: boolean;
  min_order_amount: Money;
  settlement_cycle: Cycle | null;
  review_note: string | null;
  suspended_reason: string | null;
  created_at: string;
  branches: Branch[];
  documents: StoreDocument[];
  to_upload: DocumentType[];
  not_approved: DocumentType[];
}

export interface NewStore {
  name: string;
  category: Category;
  owner_name: string;
  branch: { name: string; address_text: string; lat: number; lng: number; opening_hours: Hours };
}

export type StoreChanges = Partial<Pick<Store, 'name' | 'public_phone' | 'cash_accepted' | 'wallet_accepted' | 'min_order_amount'>>;
export type BranchChanges = Partial<Pick<Branch, 'address_text' | 'opening_hours' | 'delivery_radius_km' | 'prep_time_default_min'>>;

// ------------------------------------------------------------------ القائمة

export interface MenuCategory {
  id: string;
  name: string;
  is_active: boolean;
}

export interface Option {
  id: string;
  name: string;
  price_delta: Money;
  is_available: boolean;
}

export interface OptionGroup {
  id: string;
  name: string;
  min_select: number;
  max_select: number;
  options: Option[];
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  base_price: Money;
  image_url: string | null;
  is_active: boolean;
  prep_time_min: number | null;
  available_from: string | null;
  available_to: string | null;
  sold_out_until: string | null;
  unavailable_branches: string[];
  option_groups: OptionGroup[];
}

export interface Menu {
  categories: MenuCategory[];
  items: MenuItem[];
}

export interface NewItem {
  category_id: string;
  name: string;
  description: string | null;
  base_price: Money;
  prep_time_min: number | null;
  available_from: string | null;
  available_to: string | null;
}

export interface GroupDraft {
  id?: string;
  name: string;
  min_select: number;
  max_select: number;
  options: { id?: string; name: string; price_delta: Money; is_available: boolean }[];
}

// ------------------------------------------------------------------ الطلبات

export type RefuseReason = 'out_of_stock' | 'too_busy' | 'closing' | 'cannot_deliver_note' | 'other';

/** ما يشترك فيه الطلبُ على هاتف صاحب المتجر وعلى جهاز الكاشير */
export interface LiveOrder {
  id: string;
  order_no: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  currency: Currency;
  items: OrderLine[];
  subtotal: Money;
  placed_at: string;
  accept_by: string;
  expected_ready_at: string | null;
  closed_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  cancel_note: string | null;
  customer_note: string | null;
  customer_name: string;
  timeline: { status: OrderStatus; at: string }[];
  captain: { name: string; phone: string | null; vehicle: string | null; vehicle_color: string | null; plate_number: string | null } | null;
  printed_at: string | null;
  captain_arrived_at: string | null;
  short_paid_at: string | null;
}

export interface StoreOrder extends LiveOrder {
  branch_id: string;
  customer_phone: string | null;
  /** من يُكلَّم الآن من داخل التطبيق */
  calls: Party[];
  commission_amount: Money;
  /** ما يصل المتجرَ من هذا الطلب */
  merchant_net: Money;
  report: {
    reason_text: string;
    note: string | null;
    opened_at: string;
    decided_at: string | null;
    decision: 'full' | 'partial' | 'rejected' | null;
    decision_note: string | null;
    charged_amount: Money;
  } | null;
  /** قرارُ المشرف في «المبلغ ناقص» — وفارغٌ ما دام يراجعه */
  shortage: {
    decision: 'owed' | 'rejected';
    note: string;
    decided_at: string;
    amount: Money;
    paid_amount: Money;
    left_amount: Money;
    state: 'waiting' | 'paid' | 'cancelled' | null;
  } | null;
}

// ------------------------------------------------------------------ المال

export type Cycle = 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface Settlement {
  id: string;
  currency: Currency;
  period_from: string;
  period_to: string;
  amount: Money;
  status: 'pending' | 'paid' | 'settled' | 'disputed';
  channel: string | null;
  payment_reference: string | null;
  note: string | null;
  paid_at: string | null;
  acknowledged_at: string | null;
  dispute_note: string | null;
}

export interface SettlementDetail extends Settlement {
  entries: { at: string; order_no: number | null; kind: string; amount: Money }[];
}

export interface Dues {
  currency: Currency;
  settlement_cycle: Cycle | null;
  balance: Money;
  issued_amount: Money;
  next_amount: Money;
  /** نقصٌ ثبت على كباتن ولم يسدّدوه بعد — ليس من الرصيد */
  captains_owe_amount: Money;
  settlements: Settlement[];
}

export interface SalesReport {
  currency: Currency;
  first_day: string;
  last_day: string;
  totals: {
    orders: number;
    subtotal: Money;
    commission_amount: Money;
    merchant_net: Money;
    received_cash: Money;
    to_settlements: Money;
    refunds_charged: Money;
  };
  /** فارغٌ حين لم يُسلَّم شيء */
  average_order: Money | null;
  days: { day: string; placed: number; orders: number; subtotal: Money; commission_amount: Money; merchant_net: Money }[];
  top_items: { name: string; qty: number }[];
  /** أُلغي أو اعتُذر عنه أو انتهى وقتُه */
  not_delivered: number;
}

// ------------------------------------------------------------------ الجهاز

/** كما يراه صاحبُ المتجر على هاتفه */
export interface StoreDevice {
  id: string;
  branch_id: string;
  model: string;
  is_paired: boolean;
  is_silent: boolean;
  printer_ok: boolean | null;
  last_seen_at: string | null;
  last_printed_at: string | null;
}

/** أين يعمل هذا الجهاز — وهو من يسأل */
export interface DevicePlace {
  device_id: string;
  store_id: string;
  store_name: string;
  branch_id: string;
  branch_name: string;
  currency: Currency;
  logo_url: string | null;
  last_printed_at: string | null;
  category: Category;
  branch: Branch;
  today: { orders: number; subtotal: Money };
}

export interface DeviceOrder extends LiveOrder {
  customer_phone_tail: string;
  address_text: string;
  delivery_fee: Money;
  service_fee: Money;
  total: Money;
  /** ما يدفعه الكابتنُ نقداً — وصفرٌ لطلب المحفظة */
  cash_due: Money;
  needs_print: boolean;
}
