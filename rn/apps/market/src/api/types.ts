// **عقدُ الخادم كما هو** — `backend/app/schemas/{market,delivery_order,auth}.py`. المبالغُ نصوصٌ عشريّةٌ كما تصل: **لا حسابَ مالٍ هنا**.

export type Money = string;
export type Currency = 'JOD' | 'LYD' | 'DZD';
export type PaymentMethod = 'cash' | 'wallet';
export type Section = 'taxoeat' | 'grocery' | 'cafe' | 'bakery' | 'sweets' | 'produce' | 'other';
export type Sort = 'nearest' | 'fastest';

export interface StoreCard {
  id: string;
  branch_id: string;
  name: string;
  category: string;
  is_taxoeat: boolean;
  logo_url: string | null;
  cover_url: string | null;
  is_open_now: boolean;
  opens_at: string | null;
  distance_km: string;
  eta_min: number | null;
  eta_max: number | null;
  rating: string | null;
  rating_count: number;
  delivery_fee: Money | null;
  min_order_amount: Money;
}

export interface Stores {
  currency: Currency;
  total_count: number;
  stores: StoreCard[];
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
  name: string;
  description: string | null;
  base_price: Money;
  image_url: string | null;
  is_available: boolean;
  option_groups: OptionGroup[];
}

export interface Dish {
  store: StoreCard;
  item: MenuItem;
}

export interface Featured {
  currency: Currency;
  dishes: Dish[];
}

export interface MenuCategory {
  id: string;
  name: string;
  items: MenuItem[];
}

export interface StorePage extends StoreCard {
  currency: Currency;
  description: string | null;
  public_phone: string | null;
  branch_name: string;
  address_text: string;
  opening_hours: Record<string, string[][]>;
  payment_methods: PaymentMethod[];
  /** طلب أن يُنبَّه حين يفتح */
  open_alert_on: boolean;
  menu: MenuCategory[];
}

export interface CartLineIn {
  item_id: string;
  qty: number;
  option_ids: string[];
}

export interface CartIn {
  merchant_id: string;
  branch_id: string;
  lat: number;
  lng: number;
  items: CartLineIn[];
}

export interface CartLine {
  item_id: string | null;
  item_name: string;
  qty: number;
  unit_price: Money;
  line_total: Money;
  options: { group: string; option: string; price_delta: Money }[];
}

export interface PricedCart {
  currency: Currency;
  is_open_now: boolean;
  distance_km: string;
  items: CartLine[];
  subtotal: Money;
  delivery_fee: Money;
  service_fee: Money;
  total: Money;
  min_order_amount: Money;
  shortfall: Money;
  eta_min: number | null;
  eta_max: number | null;
  payment_methods: PaymentMethod[];
}

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'pending_review'
  | 'delivered'
  | 'cancelled'
  | 'rejected'
  | 'expired';

export interface Order {
  id: string;
  order_no: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  currency: Currency;
  items: CartLine[];
  subtotal: Money;
  delivery_fee: Money;
  service_fee: Money;
  total: Money;
  placed_at: string;
  accept_by: string;
  expected_ready_at: string | null;
  closed_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  cancel_note: string | null;
  customer_note: string | null;
  captain: { name: string; phone: string | null; vehicle: string | null; vehicle_color: string | null; plate_number: string | null } | null;
  eta_from: string | null;
  eta_to: string | null;
  is_late: boolean;
  /** الزرُّ يظهر حين يعمل: 24 ساعةً من الوصول */
  can_report: boolean;
  report: OrderReport | null;
  store_stars: number | null;
  captain_stars: number | null;
  delivered_by: string | null;
  merchant_id: string;
  merchant_name: string;
  merchant_phone: string | null;
  address_text: string;
  can_cancel: boolean;
  can_confirm: boolean;
  delivery_code: string | null;
  /** ضغط الكابتنُ «وصلت» */
  at_door: boolean;
  timeline: { status: string; at: string }[];
}

export type ReportReason = 'missing' | 'wrong_item' | 'damaged' | 'other';

export interface OrderReport {
  reason: string;
  reason_text: string;
  note: string | null;
  opened_at: string;
  decided_at: string | null;
  decision: 'full' | 'partial' | 'rejected' | null;
  decision_note: string | null;
  refund_amount: Money;
}

export interface UserNotice {
  id: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

export interface TopupRequest {
  id: string;
  amount: Money;
  status: 'pending' | 'confirmed' | 'rejected';
  reference: string | null;
  note: string | null;
  created_at: string;
}

export interface TopupWays {
  currency: Currency;
  /** حسابُ TAXO على كليك — وفارغٌ: لا شحنَ الآن */
  cliq_alias: string | null;
  recent: TopupRequest[];
}

export interface Track {
  store: { lat: number; lng: number };
  customer: { lat: number; lng: number };
  captain: { lat: number; lng: number } | null;
}

export interface Wallet {
  balance: Money;
  currency: Currency;
  frozen: boolean;
}

export interface WalletEntry {
  id: string;
  type: string;
  amount: Money;
  created_at: string;
}

export interface PlaceOrder extends CartIn {
  idempotency_key: string;
  address_text: string;
  note: string | null;
  payment_method: PaymentMethod;
  expected_total: Money;
}

export interface Address {
  id: string;
  label: string;
  address_text: string;
  lat: number;
  lng: number;
  is_default: boolean;
}

export interface User {
  id: string;
  phone: string | null;
  name: string;
  country_code: string;
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
  expires_at: string;
}

export interface Challenge {
  sent: boolean;
  expires_in: number | null;
  resend_after: number | null;
  channel: string | null;
}
