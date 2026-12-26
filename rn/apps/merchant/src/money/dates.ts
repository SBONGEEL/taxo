// أيّامُ التقارير بيوم الهاتف — والمتجرُ وصاحبُه في بلدٍ واحد.
import { ltr } from '@taxo/delivery/kit/format';

/** `2026-12-26` قبل `ago` يوماً */
export function dayKey(ago: number, from = new Date()): string {
  const at = new Date(from.getFullYear(), from.getMonth(), from.getDate() - ago);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}

const NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** «26/12» من وقتٍ أو من يوم */
export function short(value: string): string {
  const at = value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value);
  return ltr(`${at.getDate()}/${at.getMonth() + 1}`);
}

export function named(value: string): string {
  const at = value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value);
  return `${NAMES[at.getDay()] ?? ''} ${short(value)}`;
}

/** آخرُ يومٍ في فترةٍ تنتهي عند منتصف ليله */
export function lastDay(end: string): string {
  return new Date(new Date(end).getTime() - 1000).toISOString();
}
