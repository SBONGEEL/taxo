// **عرضٌ لا حساب** — المبالغُ من الخادم نصّاً، وهنا تُكتب كما تُقرأ.
import type { Currency, Money } from '../api/types';

const SIGN: Record<Currency, string> = { JOD: 'د.أ', LYD: 'د.ل', DZD: 'د.ج' };

export function sign(currency: Currency): string {
  return SIGN[currency];
}

/** `3.500` ⇐ «3.50»، و`3.255` ⇐ «3.255»: منزلتان ما لم تحمل الثالثةُ مالاً — فلا يختفي فلسٌ من شاشة */
export function amount(value: Money): string {
  const [whole = '0', part = ''] = value.split('.');
  const digits = part.padEnd(3, '0').slice(0, 3);
  return `${whole}.${digits.endsWith('0') ? digits.slice(0, 2) : digits}`;
}

export function isZero(value: Money): boolean {
  return /^-?0*(\.0*)?$/.test(value);
}

/** رقمٌ أو مدىً داخل نصٍّ عربيّ يبقى على ترتيبه */
export function ltr(text: string): string {
  return `⁦${text}⁩`;
}

/** «25–35» — المدى نفسُه في كلِّ شاشة */
export function range(from: number, to: number): string {
  return ltr(from === to ? String(from) : `${from}–${to}`);
}

export function clock(iso: string): string {
  const at = new Date(iso);
  const hour = at.getHours() % 12 || 12;
  return `${hour}:${String(at.getMinutes()).padStart(2, '0')}`;
}

export function clocks(from: string, to: string): string {
  return ltr(`${clock(from)}–${clock(to)}`);
}

export function mmss(seconds: number): string {
  const left = Math.max(0, Math.floor(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** «صنفٌ واحد»، «صنفان»، «5 أصناف»، «12 صنفاً» */
export function items(count: number): string {
  if (count === 1) return 'صنف واحد';
  if (count === 2) return 'صنفان';
  return count <= 10 ? `${count} أصناف` : `${count} صنفاً`;
}

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** «اليوم»، «أمس»، اسمُ اليوم في الأسبوع، ثمّ التاريخ */
export function day(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const gone = Math.round((start(now) - start(at)) / 86_400_000);
  if (gone <= 0) return 'اليوم';
  if (gone === 1) return 'أمس';
  return gone < 7 ? (DAYS[at.getDay()] ?? '') : ltr(`${at.getDate()}/${at.getMonth() + 1}`);
}

/** مفتاحٌ لا يتكرّر — لا سرَّ فيه */
export function freshKey(): string {
  let tail = '';
  while (tail.length < 20) tail += Math.random().toString(36).slice(2);
  return `${Date.now().toString(36)}-${tail.slice(0, 20)}`;
}
