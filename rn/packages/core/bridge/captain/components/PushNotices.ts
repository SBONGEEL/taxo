// **بديلُ `components/PushNotices` لتطبيق الكابتن** — الأصلُ مكوّنُ ويب يرسم البلاغَ داخل التطبيق؛ هنا **بابُه ومخزنُه**
// بالاسم نفسِه (`presentNotice` يناديه `lib/ride` المنقول لبلاغ المقبس)، والرسمُ لمكوّنٍ أصليٍّ يقرأ المخزن (`useNotices`).
// **القواعدُ قواعدُ الأصل حرفاً**: الغائبُ لا يُرسم له شيء، والطلبُ الوارد لا بلاغَ له، وإشعارُ المحادثة والمكالمة يذهب
// إلى طبقتهما، والمكرَّرُ في نافذته لا يُرسم ثانية، والبلاغُ يبقى ستَّ ثوانٍ.

import { useSyncExternalStore } from 'react';

import { firstSighting } from '@/lib/notice';
import { play } from '@/lib/sound';
import { routeCommsPush } from '@/lib/trip-comms';

export interface Notice {
  id: number;
  title: string;
  body?: string;
  /** صورةُ الحملة — النظامُ لا يرسم إشعاراً والتطبيقُ مفتوح (أمرُ المالك ٣٠/١٢) */
  image?: string;
}

let notices: Notice[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

function emit(next: Notice[]): void {
  notices = next;
  for (const listener of listeners) listener();
}

function showPushNotice(title: string, body?: string, image?: string): void {
  const id = ++nextId;
  emit([...notices, { id, title, body, image }]);
  setTimeout(() => emit(notices.filter((notice) => notice.id !== id)), 6_000);
}

export function presentNotice(notice: { title?: string; body?: string; data?: Record<string, string> }): void {
  const { title, body, data } = notice;
  if (!title || document.hidden || data?.type === 'ride_offer') return;
  if (routeCommsPush(data, 'received')) return;
  if (!firstSighting(title, body)) return;
  showPushNotice(title, body, data?.image?.startsWith('https://') ? data.image : undefined);
  play(data?.type === 'tip_received' ? 'credited' : 'notify');
}

export function dismissNotice(id: number): void {
  emit(notices.filter((item) => item.id !== id));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** البلاغاتُ الظاهرة الآن — يرسمها مكوّنُ البلاغ في غلاف التطبيق. */
export function useNotices(): readonly Notice[] {
  return useSyncExternalStore(subscribe, () => notices);
}
