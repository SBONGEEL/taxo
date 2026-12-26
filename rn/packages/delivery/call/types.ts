// **عقدُ مكالمة الطلب** (`/delivery/calls` في الخادم) — والأبوابُ تُعطى من كلِّ تطبيقٍ بعميله هو: الكابتنُ له عميلُه.
export type Party = 'customer' | 'store' | 'captain';
export type EndReason = 'completed' | 'declined' | 'busy' | 'no_answer' | 'cancelled' | 'failed' | 'order_ended';
export type SignalKind = 'offer' | 'answer' | 'ice';

export interface IceServer {
  urls: string[];
  username: string;
  credential: string;
}

export interface OrderCall {
  id: string;
  order_id: string;
  order_no: number;
  status: 'ringing' | 'active' | 'ended';
  mine: boolean;
  other: Party;
  other_name: string;
  ring_seconds_left: number;
  end_reason: EndReason | null;
}

export interface JoinedCall extends OrderCall {
  ice_servers: IceServer[];
}

export interface FollowedCall extends OrderCall {
  signals: { kind: SignalKind; payload: Record<string, unknown> }[];
}

type Send = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => Promise<T>;

export function callDoor(send: Send) {
  const at = (id: string, verb = '') => `/delivery/calls/${id}${verb}`;
  return {
    start: (orderId: string, to: Party) => send<JoinedCall>('POST', `/delivery/orders/${orderId}/calls`, { to }),
    ringing: () => send<OrderCall | null>('GET', '/delivery/calls/ringing'),
    /** `after`: كم إشارةً قرأ هذا الهاتفُ من قبل */
    follow: (id: string, after: number) => send<FollowedCall>('GET', `${at(id)}?after=${after}`),
    answer: (id: string) => send<JoinedCall>('POST', at(id, '/answer')),
    decline: (id: string, busy = false) => send<OrderCall>('POST', at(id, '/decline'), { busy }),
    end: (id: string) => send<OrderCall>('POST', at(id, '/end')),
    signal: (id: string, kind: SignalKind, payload: Record<string, unknown>) => send<unknown>('POST', at(id, '/signal'), { kind, payload }),
  };
}
export type CallDoor = ReturnType<typeof callDoor>;

/** **أفي هذا البناء مكالمة؟** — تحتاج إذنَ الميكروفون، ولا يُضاف قبل موافقة المالك. وبدونه لا زرَّ لها */
export const CALLS = process.env.EXPO_PUBLIC_DELIVERY_CALLS === '1';

/** **القناةُ الحيّةُ تنبّه ولا تحمل**: `new` = قد يكون الهاتفُ يرنّ، و`moved` = تغيّر شيءٌ في المكالمة القائمة. والحالُ تُقرأ من بابها */
export type CallNews = 'new' | 'moved';
const listeners = new Set<(news: CallNews) => void>();

export function onCallNews(handler: (news: CallNews) => void): () => void {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

export function callNews(news: CallNews): void {
  for (const tell of listeners) tell(news);
}
