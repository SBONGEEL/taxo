// **التقديرُ بخانات العرض** — «2.41» لا «2.409» (أمرُ الجودة ٢٩/١٢: الراكبُ رأى 2.41 والكابتنُ 2.412 للرحلة نفسِها).
//
// `formatAmount` لا يُخفي خانةً غيرَ صفريّةٍ بقصد: المبلغُ الذي يُدفع يُعرض كما هو. **وهذا لما كُتب بجانبه «تقديرياً» أو «نحو» وحدَه** — والنهائيُّ
// من الخادم مقرَّباً كما هو، ولا يمرّ من هنا. نصّيٌّ بالكامل: لا عائمَ ولا حسابَ مال.

export function roundEstimate(amount: string, places: number): string {
  const parts = /^(-?)(\d+)(?:\.(\d+))?$/.exec(amount.trim());
  if (!parts) return amount;
  const [, sign = '', whole = '0', fraction = ''] = parts;
  if (fraction.length <= places) return amount;
  let units = BigInt(whole + fraction.slice(0, places));
  if (fraction.charAt(places) >= '5') units += BigInt(1);
  const text = units.toString().padStart(places + 1, '0');
  const cut = text.length - places;
  return places === 0 ? `${sign}${text}` : `${sign}${text.slice(0, cut)}.${text.slice(cut)}`;
}
