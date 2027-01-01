/** **أللخريطة حجمٌ يُرسم فيه؟** — تأطيرُها وحاويتُها بعرضٍ أو ارتفاعٍ صفر يحسب `NaN` ويرمي `Invalid LngLat object` فتسقط الشاشة
 *  (أعطالُ 34187147، ٢٢/١٢: الورقةُ تُقاس قبل أن تُفتح الخريطة). ومن لم يُؤطَّر الآن يُؤطَّر حين يتغيّر الحجم. */
export function hasRoom(map: { getContainer: () => { clientWidth: number; clientHeight: number } } | null | undefined): boolean {
  if (!map) return false;
  const box = map.getContainer();
  return box.clientWidth > 0 && box.clientHeight > 0;
}
