/** **«فاتك طلب»** (أمرُ المالك ٢٠٢٦-١٢-٢٦ السابع/٢ والثامن ٢/٣) — طلبٌ انقضى وقتُه ولم يبلغ شاشةَ الكابتن لأن الاتصالَ كان مقطوعاً.
 *
 * **والخادمُ يقول «فات»** (`services/missed_offers.py`): التطبيقُ يُقرّ بكلِّ بطاقةٍ وصلته (`offer_seen`)، وما انقضى بلا إقرارٍ ولا رفضٍ ولا
 * إلغاءٍ من الراكب يُحفظ له حتى يعود — فيصل مع `connected`، أو مع `offer_expired` إن كان المقبسُ قائماً ووصل متأخّراً.
 *
 * **وما هنا قرارُ العرض وحدَه، صِرفٌ ليُختبر** (`tests/missed-offer.test.ts`): مرّةً لكلِّ طلب، ولا يُقال لمن رأى البطاقةَ فعلاً.
 */

/** بطاقةٌ بقيت أمامه أقلَّ من هذا وصلت مع انقضائها — **لم يرها** (شبكةٌ خنقت الإطارين فوصلا معاً) */
export const GLIMPSE_MS = 3_000;

export class MissedOffers {
  /** متى ظهرت بطاقةُ كلِّ طلبٍ على هذه الشاشة */
  private readonly appeared = new Map<string, number>();
  private readonly told = new Set<string>();

  /** ظهرت بطاقةُ الطلب — **وأوّلُ ظهورٍ هو المحسوب**: عرضٌ يُعاد إرسالُه بعد وصلٍ ليس ظهوراً جديداً */
  shown(rideId: string, now: number): void {
    if (!this.appeared.has(rideId)) this.appeared.set(rideId, now);
  }

  /** ما يُقال له الآن من هذه الطلبات — **وما قيل لا يُقال ثانية** */
  toTell(rideIds: readonly string[], now: number): string[] {
    const fresh = rideIds.filter((id) => {
      if (this.told.has(id)) return false;
      const at = this.appeared.get(id);
      return at === undefined || now - at < GLIMPSE_MS;
    });
    for (const id of rideIds) this.told.add(id);
    return fresh;
  }
}
