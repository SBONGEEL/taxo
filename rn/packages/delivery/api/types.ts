// **ما يشترك فيه التطبيقان من عقد الخادم** — المبالغُ نصوصٌ عشريّةٌ كما تصل: **لا حسابَ مالٍ في هاتف**.

export type Money = string;
export type Currency = 'JOD' | 'LYD' | 'DZD';
export type PaymentMethod = 'cash' | 'wallet';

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

export interface OrderLine {
  item_id: string | null;
  item_name: string;
  qty: number;
  unit_price: Money;
  line_total: Money;
  options: { group: string; option: string; price_delta: Money }[];
}

/** حالُ المتجر الآن وموعدُه — من الخادم */
export interface OpenState {
  is_open_now: boolean;
  opens_at: string | null;
  eta_min: number | null;
  eta_max: number | null;
}

export interface UserNotice {
  id: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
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

export interface Session {
  user: User;
  tokens: Tokens;
}

export interface Challenge {
  sent: boolean;
  expires_in: number | null;
  resend_after: number | null;
  channel: string | null;
}
