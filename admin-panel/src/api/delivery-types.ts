/** **حمولاتُ التوصيل في اللوحة** — مرايا `backend/app/schemas/{delivery_admin,delivery_order,delivery_report,delivery_stats,merchant,merchant_device}.py`.
 *
 * المبالغُ نصوصٌ كما تصل، **ولا يُحسب منها شيءٌ هنا**: المجاميعُ والنسبُ وأطوالُ الأشرطة من الخلفيّة (`services/delivery_desk.py`).
 * والحالاتُ نصٌّ لا اتّحاد: تُسمّى في `screens/delivery/words.ts`، وما لا اسمَ له يُعرض كما وصل ولا يُسقط الشاشة.
 */

import type { CountryCode, Currency } from "@/api/types";

export interface DeliveryPerson {
  id: string;
  name: string;
  phone: string | null;
}

/** ما ينتظر يداً الآن */
export interface DeliveryAttention {
  currency: Currency;
  stores_waiting: number;
  orders_live: number;
  orders_without_captain: number;
  stuck_since: string | null;
  disputes_open: number;
  disputes_overdue: number;
  reports_open: number;
  reports_overdue: number;
  orders_short_paid: number;
  settlements_to_pay: number;
  settlements_amount: string;
  topups_waiting: number;
  topups_amount: string;
  orders_not_printed: number;
  devices_silent: number;
}

export interface DeliveryLine {
  item_id: string | null;
  item_name: string;
  qty: number;
  unit_price: string;
  line_total: string;
  options: { group: string; option: string }[];
}

export interface DeliveryOrderRow {
  id: string;
  order_no: number;
  status: string;
  payment_method: string;
  currency: Currency;
  items: DeliveryLine[];
  subtotal: string;
  placed_at: string;
  accept_by: string;
  expected_ready_at: string | null;
  closed_at: string | null;
  cancel_note: string | null;
  customer_note: string | null;
  merchant_id: string;
  merchant_name: string;
  merchant_phone: string | null;
  branch_name: string;
  customer: DeliveryPerson;
  courier: DeliveryPerson | null;
  address_text: string;
  delivery_fee: string;
  service_fee: string;
  total: string;
  /** قبولُ المتجر */
  accepted_at: string | null;
  ready_at: string | null;
  /** **قَبِل الكابتنُ الطلب** — وهو غيرُ استلامه من المتجر (`picked_up_at`) */
  assigned_at: string | null;
  captain_arrived_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  eta_to: string | null;
  short_paid_at: string | null;
  is_stuck: boolean;
  dispute_id: string | null;
}

export interface DeliveryOrderStep {
  at: string;
  status: string;
  step: string | null;
  actor_type: string;
  note: string | null;
}

export interface DeliveryOrderDetail extends DeliveryOrderRow {
  steps: DeliveryOrderStep[];
}

export interface DeliveryReport {
  id: string;
  reason: string;
  reason_text: string;
  note: string | null;
  photo_count: number;
  opened_at: string;
  decide_by: string;
  is_overdue: boolean;
  currency: Currency;
  order_id: string;
  order_no: number;
  payment_method: string;
  delivered_at: string | null;
  total: string;
  merchant_id: string;
  merchant_name: string;
  store_balance: string;
  customer: DeliveryPerson;
  customer_report_count: number;
  merchant_report_count: number;
  decided_at: string | null;
  decision: string | null;
  decision_note: string | null;
  decided_by_name: string | null;
  refund_amount: string;
  paid_by: string | null;
}

/** **«المبلغ ناقص»** — بلاغُ المتجر، وقرارُ المشرف، وما سدّده الكابتن */
export interface DeliveryShortage {
  order_id: string;
  order_no: number;
  order_status: string;
  country_code: CountryCode;
  currency: Currency;
  claimed_at: string;
  picked_up_at: string | null;
  /** أخذ الكابتنُ الطلبَ ولم يُقرَّر بعد */
  can_charge: boolean;
  merchant_id: string;
  merchant_name: string;
  merchant_phone: string | null;
  /** ما كان على الكابتن دفعُه للمتجر — وهو حدُّ النقص الأعلى */
  merchant_net: string;
  captain: DeliveryPerson;
  captain_shortage_count: number;
  merchant_shortage_count: number;
  decided_at: string | null;
  decision: "owed" | "rejected" | null;
  note: string | null;
  decided_by_name: string | null;
  amount: string;
  paid_amount: string;
  left_amount: string;
  state: "waiting" | "paid" | "cancelled" | null;
}

/** ما سيقع لو قُرّر هكذا — تحسبه الخلفيّة ولا يتحرّك شيء */
export interface DeliveryReportQuote {
  currency: Currency;
  refund_amount: string;
  store_balance: string;
  store_can_pay: boolean;
  store_left_amount: string;
}

export interface DeliveryDecideBody {
  decision: string;
  refund_amount: string | null;
  paid_by: string | null;
  note: string;
}

export interface DisputeOption {
  key: string;
  title: string;
  approved: boolean;
  refund_amount: string;
  store_amount: string;
  store_charge_amount: string;
  captain_amount: string;
  /** ما يبقى لـTAXO — وسالبٌ ما تتحمّله */
  taxo_amount: string;
}

export interface DeliveryDispute {
  id: string;
  kind: string;
  reason: string;
  reason_text: string;
  note: string | null;
  has_photo: boolean;
  opened_at: string;
  decide_by: string;
  is_overdue: boolean;
  currency: Currency;
  order_id: string;
  order_no: number;
  payment_method: string;
  total: string;
  merchant_net: string;
  delivery_fee: string;
  merchant_id: string;
  merchant_name: string;
  customer: DeliveryPerson;
  customer_undeliverable_count: number;
  customer_cash_blocked: boolean;
  captain: DeliveryPerson;
  options: DisputeOption[];
  decided_at: string | null;
  decided_title: string | null;
  decision_note: string | null;
}

export interface DisputeChoice {
  key: string;
  title: string;
  kind: string;
  payment_method: string | null;
  always_on: boolean;
  approved: boolean;
}

export interface StoreSettlement {
  id: string;
  merchant_id: string;
  merchant_name: string;
  currency: Currency;
  period_from: string;
  period_to: string;
  amount: string;
  status: string;
  channel: string | null;
  payment_reference: string | null;
  note: string | null;
  paid_at: string | null;
  acknowledged_at: string | null;
  dispute_note: string | null;
  orders_count: number;
  wallet_amount: string;
  commission_amount: string;
  refunds_amount: string;
  other_amount: string;
}

export interface StoreSettlementDetail extends StoreSettlement {
  entries: { at: string; order_no: number | null; kind: string; amount: string }[];
}

export interface SettlementTotals {
  currency: Currency;
  settlements: number;
  orders_count: number;
  wallet_amount: string;
  commission_amount: string;
  refunds_amount: string;
  other_amount: string;
  amount: string;
}

export interface CustomerTopup {
  id: string;
  customer: DeliveryPerson;
  method: string;
  amount: string;
  currency: Currency;
  reference_tail: string | null;
  created_at: string;
}

export interface CaptainDeliveryRules {
  driver_id: string;
  name: string;
  currency: Currency;
  in_delivery_mode: boolean;
  delivery_exception_enabled: boolean;
  max_concurrent_orders: number;
  country_cash_cap: string;
  cash_exposure_cap_override: string | null;
  cash_on_hand_limit: string | null;
  orders_carried: number;
  cash_out: string;
  today_orders: number;
  today_earned_amount: string;
  debt_amount: string;
  /** ما منه للمتاجر — نقصٌ ثبت عليه */
  store_debt_amount: string;
}

export interface CaptainRulesPatch {
  delivery_exception_enabled?: boolean;
  max_concurrent_orders?: number;
  cash_exposure_cap_override?: string | null;
}

export interface DebtPaid {
  currency: Currency;
  paid_amount: string;
  left_amount: string;
  blocked: boolean;
}

export interface DeliverySettings {
  country_code: CountryCode;
  currency: Currency;
  delivery_enabled: boolean;
  merchant_signup_enabled: boolean;
  pharmacy_enabled: boolean;
  driver_settle_before_work_enabled: boolean;
  delivery_exception_default: boolean;
  delivery_base_fee: string;
  delivery_per_km: string;
  delivery_min_fee: string;
  delivery_max_fee: string;
  delivery_max_distance_km: string;
  delivery_dispatch_radius_km: string;
  driver_cash_exposure_cap_default: string;
  billing_change_notice_days: number;
  merchant_accept_timeout_sec: number;
  ready_unassigned_alert_min: number;
  merchant_subscription_grace_days: number;
  customer_cash_block_after_undeliverable: number;
  dispute_decision_hours: number;
  max_open_orders: number;
  eta_speed_kmh: number;
  eta_window_min: number;
  offer_timeout_sec: number;
  billing_mode: string;
  merchant_commission_percent: string;
  service_fee_fixed: string;
  service_fee_percent: string;
  service_fee_max: string;
  next_billing_mode: string | null;
  next_billing_mode_effective_from: string | null;
  next_commission_percent: string | null;
  next_commission_effective_from: string | null;
  next_service_fee_fixed: string | null;
  next_service_fee_percent: string | null;
  next_service_fee_max: string | null;
  next_service_fee_effective_from: string | null;
  gaps: string[];
}

export interface DeliverySlice {
  orders: number;
  subtotal: string;
  delivery_fee: string;
  service_fee: string;
  taxo_revenue: string;
}

export interface DeliveryStats {
  currency: Currency;
  first_day: string;
  last_day: string;
  totals: DeliverySlice;
  sections: { taxoeat: DeliverySlice; stores: DeliverySlice };
  days: (DeliverySlice & { day: string; placed: number; bar_percent: number })[];
  not_delivered: Record<string, number>;
  not_delivered_percent: string | null;
  refunds: { store: string; taxo: string; total: string };
  top_stores: (DeliverySlice & { id: string; name: string; bar_percent: number })[];
  top_captains: { id: string; name: string; orders: number; delivery_fee: string }[];
}

export interface StoreBranch {
  id: string;
  name: string;
  address_text: string;
  phone: string | null;
  opening_hours: Record<string, string[][]>;
  status: string;
  paused_until: string | null;
  is_open_now: boolean;
  delivery_radius_km: string | null;
  prep_time_default_min: number;
}

export interface StoreDocument {
  id: string;
  doc_type: string;
  content_type: string;
  review_status: string;
  review_note: string | null;
  updated_at: string;
}

export interface StoreRow {
  id: string;
  name: string;
  category: string;
  status: string;
  owner_phone: string | null;
  settlement_cycle: string | null;
  documents_pending: number;
  documents_missing: number;
  owned_by_taxo: boolean;
  currency: Currency;
  commission_percent: string;
  today_orders: number;
  today_sales_amount: string;
  balance: string;
  created_at: string;
}

export interface StoreList {
  rows: StoreRow[];
  total: number;
}

export interface StoreFile {
  id: string;
  name: string;
  legal_name: string | null;
  owner_name: string | null;
  category: string;
  is_taxoeat: boolean;
  status: string;
  country_code: CountryCode;
  description: string | null;
  public_phone: string | null;
  cash_accepted: boolean;
  wallet_accepted: boolean;
  min_order_amount: string;
  settlement_cycle: string | null;
  review_note: string | null;
  suspended_reason: string | null;
  created_at: string;
  branches: StoreBranch[];
  documents: StoreDocument[];
  to_upload: { key: string; name: string; required: boolean }[];
  not_approved: { key: string; name: string; required: boolean }[];
  owner_phone: string | null;
  owned_by_taxo: boolean;
  commission_percent_override: string | null;
  free_until: string | null;
  approved_at: string | null;
  currency: Currency;
  commission_percent: string;
  today_orders: number;
  today_sales_amount: string;
  today_cash_amount: string;
  today_refused: number;
  balance: string;
  last_payout_amount: string | null;
  last_payout_at: string | null;
  reports_this_month: number;
}

export interface StoreTermsPatch {
  settlement_cycle?: string;
  commission_percent_override?: string | null;
  free_until?: string | null;
}

export interface StoreMenu {
  categories: { id: string; name: string; is_active: boolean }[];
  items: { id: string; category_id: string; name: string; base_price: string; is_active: boolean; sold_out_until: string | null }[];
}

export interface StoreDocumentType {
  id: string;
  key: string;
  name: string;
  required: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface CashierDevice {
  id: string;
  currency: Currency;
  serial: string;
  model: string;
  status: string;
  merchant_id: string | null;
  merchant_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  is_paired: boolean;
  last_seen_at: string | null;
  is_silent: boolean;
  app_version: string | null;
  printer_ok: boolean | null;
  last_printed_at: string | null;
  terms: string | null;
  deposit_amount: string | null;
  monthly_fee: string | null;
  min_term_months: number | null;
  terms_note: string | null;
}

export interface CashierDeviceCode extends CashierDevice {
  pair_code: string;
  pair_expires_at: string;
}

export interface CashierTermsPatch {
  terms?: string;
  deposit_amount?: string | null;
  monthly_fee?: string | null;
  terms_note?: string | null;
}
