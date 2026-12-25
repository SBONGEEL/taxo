import { call, query } from './client';
import type {
  Address,
  CartIn,
  Challenge,
  Featured,
  Order,
  PlaceOrder,
  PricedCart,
  Section,
  Sort,
  StorePage,
  Stores,
  Tokens,
  Track,
  User,
  Wallet,
  WalletEntry,
} from './types';

/** أوّلُ إطلاقٍ في الأردن وحدَه (قرارُ المالك) — وما بعده من إعداد الخادم */
export const COUNTRY = 'JO';
const APP = 'market';

// ------------------------------------------------------------------ الدخول

export interface Session {
  user: User;
  tokens: Tokens;
}

const who = (phone: string) => ({ phone, country_code: COUNTRY, app: APP });

export const authMethod = () =>
  call<{ verification: string; otp_length: number | null }>('GET', `/auth/method${query({ country_code: COUNTRY })}`, { open: true });
export const phoneCheck = (phone: string, device: string) =>
  call<{ status: 'new' | 'other_role' | 'registered' }>('POST', '/auth/phone-check', { open: true, body: { ...who(phone), device_id: device } });
/** رمزُ حسابٍ جديد، ورمزُ الدخول — بابان عند الخادم بسقفَين */
export const askCode = (phone: string, isNew: boolean) =>
  call<Challenge>('POST', isNew ? '/auth/challenge' : '/auth/login/otp/challenge', { open: true, body: who(phone) });
export const signIn = (phone: string, code: string) =>
  call<Session>('POST', '/auth/login/otp', { open: true, body: { ...who(phone), verification_token: code } });
export const signUp = (phone: string, name: string, code: string | null) =>
  call<Session>('POST', '/auth/register', { open: true, body: { ...who(phone), name, role: 'customer', verification_token: code } });
export const signOut = (refresh: string) => call<null>('POST', '/auth/logout', { open: true, body: { refresh_token: refresh } });
export const me = () => call<User>('GET', '/auth/me');

// ------------------------------------------------------------------ التصفّح

export interface Spot {
  lat: number;
  lng: number;
}

export interface StoreQuery {
  section: Section | null;
  q: string;
  sort: Sort;
  open_now: boolean;
}

export const stores = (at: Spot, ask: StoreQuery, offset: number, signal?: AbortSignal) =>
  call<Stores>('GET', `/market/stores${query({ lat: at.lat, lng: at.lng, ...ask, offset, limit: 30 })}`, { signal });
export const featured = (at: Spot) => call<Featured>('GET', `/market/featured${query({ lat: at.lat, lng: at.lng })}`);
export const store = (id: string, branch: string | null, at: Spot) =>
  call<StorePage>('GET', `/market/stores/${id}${query({ lat: at.lat, lng: at.lng, branch_id: branch })}`);
export const priceCart = (cart: CartIn, signal?: AbortSignal) => call<PricedCart>('POST', '/market/cart', { body: cart, signal });

// ------------------------------------------------------------------ الطلب

export const placeOrder = (order: PlaceOrder) => call<Order>('POST', '/market/orders', { body: order });
export const orders = (scope: 'active' | 'past', offset = 0) => call<Order[]>('GET', `/market/orders${query({ scope, offset, limit: 20 })}`);
export const order = (id: string) => call<Order>('GET', `/market/orders/${id}`);
export const track = (id: string) => call<Track | null>('GET', `/market/orders/${id}/track`);
export const cancelOrder = (id: string) => call<Order>('POST', `/market/orders/${id}/cancel`);
export const confirmDelivery = (id: string) => call<Order>('POST', `/market/orders/${id}/confirm-delivery`);
export const rate = (id: string, target: 'store' | 'captain', stars: number, tags: string[]) =>
  call<Order>('POST', `/market/orders/${id}/rating`, { body: { target, stars, tags } });

// ------------------------------------------------------------------ المحفظة

export const wallet = () => call<Wallet>('GET', '/wallet/me?wallet=customer');
export const walletEntries = (offset = 0) => call<WalletEntry[]>('GET', `/wallet/me/transactions${query({ wallet: 'customer', limit: 30, offset })}`);

// ------------------------------------------------------------------ العناوين

export const addresses = () => call<Address[]>('GET', '/market/addresses');
export const addAddress = (body: Omit<Address, 'id'>) => call<Address>('POST', '/market/addresses', { body });
export const makeDefault = (id: string) => call<Address[]>('POST', `/market/addresses/${id}/default`);
export const removeAddress = (id: string) => call<null>('DELETE', `/market/addresses/${id}`);
