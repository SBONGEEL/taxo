// **فتحُ صفحة المزوّد والعودةُ منها** — بمنطق `lib/pay-return.tsx` في الحاليّ:
// صفحةُ البطاقة صفحةُ الشريك، تُفتح في متصفّح الهاتف (لا تمرّ بياناتُ البطاقة بالتطبيق ولا بخوادم TAXO)، والطلبُ يُحفظ قبل فتحها؛
// وحين يعود صاحبُها إلى التطبيق بأيِّ طريقٍ يُؤخذ إلى «نتيجة الدفع» — **وهي تسأل الخادمَ عن الحال الحقيقيّة**، فالعودةُ ليست تأكيداً.
//
// **ما لم يُبنَ هنا**: رابطُ التطبيق `…://pay?r=` من زرّ صفحة العودة في المتصفّح — بناءُ التجربة لا يسجّل مخطَّطَ التطبيق الحقيقيّ
// كي لا ينازعه عليه؛ والعودةُ باليد (أو بزرّ الرجوع) تؤدّي الغرضَ نفسَه.

import { Linking } from 'react-native';

const KEY = 'taxo.pay.open';

/** **صفحةُ البطاقة تعيش نحو خمسِ دقائقَ من فتح الدفعة** — كما قِيس في الحاليّ */
export const CARD_PAGE_MINUTES = 5;
/** **أقلُّ من هذا ليس عودة** — الصفحةُ لم تُفتح بعدُ والتطبيقُ ما زال ظاهراً */
const MIN_AWAY_MS = 2000;
/** **وأقدمُ من هذا لا يُعاد إليه** — فتحةٌ بعد أيّامٍ لا تُستقبل بنتيجة دفعةٍ نُسيت */
const MAX_AWAY_MS = 60 * 60 * 1000;

interface Open {
  id: string;
  at: number;
}

function read(): Open | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Open | null;
    return value && typeof value.id === 'string' && typeof value.at === 'number' ? value : null;
  } catch {
    return null;
  }
}

function forget(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // تخزينٌ محجوب — لا شيءَ يُنسى
  }
}

/** **يحفظ الطلبَ ثمّ يفتح صفحةَ الوسيط** في متصفّح الهاتف. يرمي إن تعذّر فتحُها — فيقول المنادي ذلك ولا يبقى الزرُّ مشغولاً. */
export async function goToCheckout(requestId: string, url: string): Promise<void> {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id: requestId, at: Date.now() } satisfies Open));
  } catch {
    // تخزينٌ محجوب — تبقى «نتيجة الدفع» تُفتح باليد من المحفظة
  }
  await Linking.openURL(url);
}

/** **طلبٌ فُتحت صفحتُه قبل قليلٍ ولم تُعرض نتيجتُه** — معرّفُه، أو `null` */
export function openedRequest(): string | null {
  const open = read();
  if (!open) return null;
  const away = Date.now() - open.at;
  return away >= 0 && away <= MAX_AWAY_MS ? open.id : null;
}

/** «نتيجة الدفع» تنادي هذا حين تُفتح — **وصلها صاحبُها فلا يُعاد إليها ثانية** */
export function settledReturn(): void {
  forget();
}

/** **عاد التطبيقُ ظاهراً**: الطلبُ الذي تُعرض نتيجتُه الآن (ويُنسى)، أو `null` إن لم يُفتح شيءٌ أو لم يغب صاحبُه بعد */
export function takeReturn(): string | null {
  const open = read();
  if (!open) return null;
  const away = Date.now() - open.at;
  if (away > MAX_AWAY_MS) {
    forget();
    return null;
  }
  if (away < MIN_AWAY_MS) return null;
  forget();
  return open.id;
}
