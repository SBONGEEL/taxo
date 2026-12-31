// **زمنُ البحث عن كابتن** — كم مضى وكم بقي، من لحظة إنشاء الطلب على الخادم.
//
// والمدّةُ من إعداد السوق في اللوحة (`countries[].search_seconds`)؛ ونسخةُ خادمٍ لا تنشرها ⇐ ثلاثُ دقائق، وهي المضبوطةُ في الدول الثلاث (أمرُ المالك ٣١/١٢).

import { useEffect, useState } from 'react';

import type { CountryConfig, Ride } from '@/api/types';

import { pick } from '../owner-texts';

const DEFAULT_SECONDS = 180;
/** «انتظري، نوسّع البحث» — زيادةُ الخادم نفسُها (`dispatch.WIDEN_EXTRA_SECONDS`) */
const WIDEN_EXTRA = 180;

export function searchSeconds(country: CountryConfig | null, widened: boolean): number {
  return (country?.search_seconds ?? DEFAULT_SECONDS) + (widened ? WIDEN_EXTRA : 0);
}

/** أوّلُ ما رأى هذا الهاتفُ الرحلة — لساعةٍ لا توافق ساعةَ الخادم */
const seen = new Map<string, number>();

export function elapsedOf(ride: Pick<Ride, 'id' | 'created_at'>, total: number, now: number = Date.now()): number {
  const first = seen.get(ride.id) ?? now;
  seen.set(ride.id, first);
  const byServer = (now - new Date(ride.created_at).getTime()) / 1000;
  const byPhone = (now - first) / 1000;
  // ساعةُ الهاتف مقدَّمةٌ أو مؤخَّرة ⇒ ما بعد النهاية أو قبل البداية: يُؤخذ ما عدّه الهاتفُ بنفسه
  const value = byServer >= byPhone - 2 && byServer <= total ? byServer : byPhone;
  return Math.min(total, Math.max(0, value));
}

export function useSearchElapsed(ride: Ride, on: boolean, total: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [on, ride.id]);
  return elapsedOf(ride, total, now);
}

/** «دقيقتين» · «دقيقة و20 ثانية» · «45 ثانية» */
export function searchLeft(seconds: number): string {
  const left = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(left / 60);
  const rest = left % 60;
  const s = rest === 0 ? '' : pick(rest === 1 ? 'ثانية' : rest === 2 ? 'ثانيتان' : rest <= 10 ? '{0} ثوانٍ' : '{0} ثانية', '{0} s', { 0: String(rest) });
  if (minutes === 0) return s || pick('لحظات', 'un instant');
  const m = pick(minutes === 1 ? 'دقيقة' : minutes === 2 ? 'دقيقتين' : '{0} دقائق', '{0} min', { 0: String(minutes) });
  return s ? pick('{0} و{1}', '{0} {1}', { 0: m, 1: s }) : m;
}
