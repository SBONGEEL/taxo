// أيّامُ التقارير **بيوم بلد المتجر** كما يعدّها الخادم — لا بيوم الهاتف: قد يكون صاحبُه مسافراً، أو ساعةُ هاتفه على بلدٍ آخر.
import { ltr } from '@taxo/delivery/kit/format';

let zone: Intl.DateTimeFormat | null = null;
let zoneName: string | undefined;

/** منطقةُ المتجر المفتوح. ومنطقةٌ لا يعرفها الهاتفُ ⇐ ساعتُه هو */
export function setZone(name: string | undefined): void {
  if (name === zoneName) return;
  zoneName = name;
  try {
    zone = name
      ? new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      : null;
  } catch {
    zone = null;
  }
}

/** ساعةُ المتجر في تلك اللحظة: تُقرأ منها `getDate` و`getHours` وحدَها، ولا تُحسب منها مدّة */
export function wall(at: Date): Date {
  if (zone === null) return at;
  const part = Object.fromEntries(zone.formatToParts(at).map((it) => [it.type, Number(it.value)])) as Record<string, number>;
  return new Date(part.year ?? 0, (part.month ?? 1) - 1, part.day ?? 1, (part.hour ?? 0) % 24, part.minute ?? 0);
}

/** `2026-12-26` قبل `ago` يوماً */
export function dayKey(ago: number, from = new Date()): string {
  const day = wall(from);
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate() - ago);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}

const NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** «26/12» من وقتٍ أو من يوم */
export function short(value: string): string {
  const at = value.length === 10 ? new Date(`${value}T12:00:00`) : wall(new Date(value));
  return ltr(`${at.getDate()}/${at.getMonth() + 1}`);
}

export function named(value: string): string {
  const at = value.length === 10 ? new Date(`${value}T12:00:00`) : wall(new Date(value));
  return `${NAMES[at.getDay()] ?? ''} ${short(value)}`;
}

/** آخرُ يومٍ في فترةٍ تنتهي عند منتصف ليله */
export function lastDay(end: string): string {
  return new Date(new Date(end).getTime() - 1000).toISOString();
}
