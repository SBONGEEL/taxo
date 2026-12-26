// السعرُ كما يُكتب ⇐ كما يقبله الخادم. ولا حسابَ هنا: نصٌّ يدخل ونصٌّ يخرج.
import { amount, isZero } from '@taxo/delivery/kit/format';

const EASTERN = '٠١٢٣٤٥٦٧٨٩';

/** أرقامٌ لاتينيّةٌ ونقطةٌ واحدة، مهما كانت لوحةُ المفاتيح */
export function typed(text: string): string {
  const latin = text.replace(/[٠-٩]/g, (digit) => String(EASTERN.indexOf(digit))).replace(/[٫,،]/g, '.');
  const [whole = '', ...rest] = latin.replace(/[^\d.]/g, '').split('.');
  return rest.length === 0 ? whole.slice(0, 6) : `${whole.slice(0, 6)}.${rest.join('').slice(0, 3)}`;
}

/** `null` = ليس سعراً بعد */
export function toMoney(text: string): string | null {
  const clean = typed(text).replace(/\.$/, '');
  return /^\d+(\.\d+)?$/.test(clean) ? clean : null;
}

export const shown = (money: string) => (isZero(money) ? '' : amount(money));
export const wholeNumber = (text: string) => typed(text).split('.')[0]?.slice(0, 3) ?? '';
