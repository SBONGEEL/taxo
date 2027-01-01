// **سجلُّ العروض** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، SPEC §١٩٣) — أبوابُ `/drivers/me/offers`. زيادةٌ لا شرط: سقوطُها لا يُقال للكابتن ولا يوقف شيئاً.

import { useEffect } from 'react';
import { onRing } from '@taxo/core';

import { api } from '@/api/client';

export type OfferWhy = 'far' | 'low_fare' | 'destination' | 'busy' | 'other';

export interface OfferQuestionData {
  kind: 'reason' | 'heard';
  rideId: string;
  cancelled: boolean;
}

export async function readQuestion(): Promise<OfferQuestionData | null> {
  const answer = await api.get<{ kind: 'reason' | 'heard' | null; ride_id: string | null; cancelled: boolean }>('/drivers/me/offers/question');
  return answer.kind && answer.ride_id ? { kind: answer.kind, rideId: answer.ride_id, cancelled: answer.cancelled } : null;
}

/** جوابُه — وفارغٌ: تخطّى. ولا يُسأل بعدها عن هذا الطلب */
export function answerOffer(rideId: string, answer: { reason?: OfferWhy; heard?: boolean }): Promise<void> {
  return api.post<void>(`/drivers/me/offers/${rideId}/answer`, answer).catch(() => undefined);
}

// ——— **من قال السببَ وهو يلغي لا يُسأل عنه ثانيةً**: خبرُ الإلغاء يصل من المقبس قبل جواب طلبه بثوانٍ، فيُقرأ السؤالُ والسببُ لم يُكتب بعد (S21، ١/١/٢٠٢٧)
const said = new Set<string>();
export const noteSaid = (rideId: string): void => void said.add(rideId);
export const alreadySaid = (rideId: string): boolean => said.has(rideId);

// ——— «لماذا رفضت؟» تُسأل لحظةَ الرفض — من حيث وقع إلى الورقة في الغلاف
type Asked = (question: OfferQuestionData) => void;
let ask: Asked | null = null;
export const askWhy: Asked = (question) => ask?.(question);
export function listenWhy(listener: Asked): () => void {
  ask = listener;
  return () => {
    if (ask === listener) ask = null;
  };
}

/** كم يُنتظر خبرُ الرنين قبل أن يُقال «لم يرنّ» — الحزمةُ تجيب في أجزاءٍ من الثانية */
const PROOF_MS = 4_000;

/** **أرنّ الهاتفُ لهذا العرض؟** — مرّةً لكلِّ عرض */
export function useRingProof(rideId: string | null): void {
  useEffect(() => {
    if (!rideId) return undefined;
    let told = false;
    const tell = (rang: boolean) => {
      if (told) return;
      told = true;
      void api.post<void>(`/drivers/me/offers/${rideId}/rang`, { rang }).catch(() => undefined);
    };
    const stop = onRing(tell);
    const timer = setTimeout(() => tell(false), PROOF_MS);
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [rideId]);
}
