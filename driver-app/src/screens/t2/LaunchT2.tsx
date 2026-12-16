/** **حملةُ الإطلاق** (أمرُ المالك ٢٠٢٦-١١-٢٤ السادس، SPEC §١١٤-ج/د) — **إقرارُ «شريك الإطلاق» مرّةً واحدة**.
 *
 * **ولافتتُها أُزيلت من الرئيسيّة** (أمرُ المالك ٢٠٢٦-١٢-١٦، ٢): «سجّل قبل الإطلاق: اشتراكٌ مجانيٌّ بدون عمولة حتى…» بعدّادها التنازليّ
 * و«الباقي على نهاية الحملة» و«فترتك المجّانية» — **ومكانُها بطاقةُ الاشتراك** (`SubscriptionCardT2`)، وموعدُ الفترة المجّانيّة يبقى ظاهراً
 * في صفحة الاشتراك (`useFreeUntil`). والنصُّ في الخلفيّة باقٍ كما هو (`banner`) — لا يُحذف شيءٌ من الحملة ولا من اللوحة.
 *
 * والإقرارُ شرطُ أن يعرف الكبتنُ قبل أوّل رحلةٍ أنه يتحمّل خصومَ عروض الركّاب في فترته المجّانية — **ولا يُطلب إلا ومفتاحُ قاعدته
 * مشتعل** (الخلفيّة). **وزرُّ إغلاقٍ ظاهرٌ فيه** يخفيه في هذه الجلسة ويعود في التالية ما دام لم يُوافَق (أمرُ المالك ٢٠٢٦-١١-٢٥:
 * كلُّ نافذةٍ فيها إغلاقٌ واضح).
 *
 * **والنافذةُ في `body` لا في الرئيسيّة** (`t2-hm-modal`): كانت داخل ستارٍ `absolute` بطبقة ١٩ **فغطّاها شريطُ التبويب (٣٠)**
 * ولم يقرأها الكبتن (قِيس على هاتفٍ حقيقيّ ٢٠٢٦-١١-٢٥). فهي فوق الشريط، وداخل حوافّ الأمان، **وتُمرَّر إن طالت**.
 */

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { acknowledgeLaunchPartner, getMyLaunchCampaign, type MyLaunchCampaign } from "@/api/endpoints";
import { tr } from "@/lib/i18n";
import { useBackLayer } from "@/lib/back-layers";
import { Icon } from "@/taxo2";

export function LaunchCampaignT2() {
  const [data, setData] = useState<MyLaunchCampaign | null>(null);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const asking = data !== null && data.enabled && data.ack_required && !dismissed;
  useBackLayer(asking, () => setDismissed(true));

  const load = useCallback(() => {
    getMyLaunchCampaign()
      .then(setData)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (data === null || !data.enabled) return null;

  const ack = async () => {
    setBusy(true);
    try {
      await acknowledgeLaunchPartner();
      load();
    } finally {
      setBusy(false);
    }
  };

  return asking
    ? createPortal(
        <div className="t2 t2-hm-modal" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="launch-ack-title" className="t2-hm-modal-card" data-testid="launch-ack">
            <button type="button" className="t2-hm-modal-x" aria-label={tr("إغلاق")} onClick={() => setDismissed(true)}>
              <Icon name="close" />
            </button>
            <h2 id="launch-ack-title" className="t2-hm-modal-title">
              {tr("شريك TAXO للإطلاق")}
            </h2>
            <div className="t2-hm-modal-body">
              <p className="t2-wal-hint">{data.partner_notice}</p>
            </div>
            <button type="button" className="t2-hm-row" disabled={busy} onClick={() => void ack()}>
              <span className="t2-hm-row-main">
                <span className="t2-hm-row-title">{tr("قرأتُ وأوافق")}</span>
              </span>
            </button>
          </div>
        </div>,
        document.body,
      )
    : null;
}
