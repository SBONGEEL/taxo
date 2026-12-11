/** **بطاقةُ «تقييمك يهمّنا» للكبتن** (لوحةُ W4M9 المعتمدة، SPEC §١٦٢/٢) — ورقةٌ سفليّةٌ بمقبضٍ فوق ظلّ: نجمةٌ زخرفيّةٌ واحدة، وعنوان،
 * ورسالةٌ دافئةٌ قصيرة، و«قيّم الآن» (برتقاليٌّ ونصُّه داكن) و«لاحقاً» — **و«لا تُظهرها مجدداً» بعد «لاحقاً» مرّتين**.
 *
 * **ولا نجومَ للاختيار ولا سؤالَ عن الرأي** (سياسةُ Google Play): النجمةُ زينة، والتقييمُ في بطاقة Google وحدَها.
 *
 * **لا تظهر إلا والكبتنُ في الرئيسيّة بلا رحلةٍ ولا عرض** (`calm`) — **وإن وصل عرضٌ وهي مفتوحة تُغلق فوراً بلا عدّ**:
 * طلبُ راكبٍ أهمُّ من أيِّ بطاقة.
 */

import { useEffect, useState } from "react";

import { getRatePrompt } from "@/api/endpoints";
import { useBackLayer } from "@/lib/back-layers";
import { useFeature } from "@/lib/config";
import { useDriver } from "@/lib/driver";
import { tr } from "@/lib/i18n";
import { RATE_APP, RATE_FLAG, googleReviewAvailable, rateNow, reportRateEvent, takeLaunchAsk } from "@/lib/rate-prompt";
import { WELCOME_SEEN_KEY } from "@/lib/welcome";

import "./rate-card.css";

/** ثانيتان ونصفٌ بعد أن تهدأ الرئيسيّة */
const SETTLE_MS = 2500;

export function RateCard({
  offerNever,
  onRate,
  onLater,
  onNever,
}: {
  offerNever: boolean;
  onRate: () => void;
  onLater: () => void;
  onNever: () => void;
}) {
  useBackLayer(true, onLater);
  return (
    <div className="t2 t2-rate-sheet" role="dialog" aria-modal="true" aria-labelledby="t2-rate-title">
      <button type="button" className="t2-rate-scrim" aria-label={tr("إغلاق")} onClick={onLater} />
      <div className="t2-rate-panel">
        <div className="t2-rate-grab" aria-hidden="true" />
        <div className="t2-rate-card">
          <span className="t2-rate-badge" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
              <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
            </svg>
          </span>
          <h2 id="t2-rate-title" className="t2-rate-title">
            {tr("تقييمك يهمّنا")}
          </h2>
          <p className="t2-rate-body">
            {tr("يا كابتن، رأيك بـ TAXO بفرق معنا وبساعدنا نتحسّن. قيّمنا على Google Play من هون، بثواني وبدون ما تطلع من التطبيق.")}
          </p>
          <button type="button" className="t2-button action t2-rate-btn" onClick={onRate}>
            {tr("قيّم الآن")}
          </button>
          <button type="button" className="t2-button t2-rate-btn t2-rate-later" onClick={onLater}>
            {tr("لاحقاً")}
          </button>
          {offerNever ? (
            <button type="button" className="t2-rate-never" onClick={onNever}>
              {tr("لا تُظهرها مجدداً")}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** ورقةُ الترحيب أُغلقت على هذا الجهاز؟ — والتخزينُ الممنوعُ يُقرأ «لا» فلا بطاقة (الأسلمُ ألّا تُعرض) */
function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_SEEN_KEY) !== null;
  } catch {
    return false;
  }
}

export function RateCardHost({ calm }: { calm: boolean }) {
  const { profile } = useDriver();
  const country = profile?.user.country_code;
  const on = useFeature(country, RATE_FLAG);
  const [card, setCard] = useState<{ offerNever: boolean } | null>(null);

  useEffect(() => {
    if (!on || !calm || !country || !googleReviewAvailable()) return;
    const timer = window.setTimeout(() => {
      // **ولا فوق ورقة الترحيب** (§١٦٢/٢ «لا فوق شاشةٍ مهمّة»): أوّلُ فتحٍ بعد الاعتماد لها وحدَها — قِيس على S21 ١١/١٢ أن البطاقةَ
      // سبقتها فتتابعت ورقتان. **ولا تُستهلك فرصةُ هذا الإقلاع**: تُسأل في إقلاعٍ لاحقٍ بعد أن تُغلق الترحيب
      if (!welcomeSeen()) return;
      if (!takeLaunchAsk()) return;
      getRatePrompt(RATE_APP)
        .then((status) => {
          if (!status.due) return;
          setCard({ offerNever: status.offer_never });
          reportRateEvent("shown");
        })
        .catch(() => undefined);
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [on, calm, country]);

  // **وصل عرضٌ أو بدأت رحلة** — تُغلق فوراً بلا عدّ
  useEffect(() => {
    if (!calm) setCard(null);
  }, [calm]);

  if (!card || !calm) return null;
  return (
    <RateCard
      offerNever={card.offerNever}
      onRate={() => {
        setCard(null);
        void rateNow("card");
      }}
      onLater={() => {
        setCard(null);
        reportRateEvent("later");
      }}
      onNever={() => {
        setCard(null);
        reportRateEvent("never");
      }}
    />
  );
}
