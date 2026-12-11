/** **«ساعدنا نتحسّن» في «حسابي»** (لوحةُ W4M9 المعتمدة، SPEC §١٦٢/٦–٧) — مدخلان دائمان ما دام المفتاحُ مشتعلاً:
 *
 * - **«قيّم التطبيق»** — بطاقةُ Google نفسُها داخل التطبيق (لا صفحةَ متجر)، **والنقرُ يُعدّ تقييماً** فلا تعود البطاقةُ بعده.
 *   ولا يُرسم إلا حيث البطاقةُ ممكنة (غلافُ أندرويد بالملحق).
 * - **«شاركنا ملاحظاتك»** — النموذجُ الخاصُّ إلى الدعم، ومنه «ملاحظاتي» بحالها.
 */

import { useNavigate } from "react-router-dom";

import { tr } from "@/lib/i18n";
import { googleReviewAvailable, rateNow } from "@/lib/rate-prompt";
import { Icon } from "@/taxo2";

import "./rate-card.css";

export function HelpImproveSection() {
  const navigate = useNavigate();
  return (
    <section className="t2-acc-block">
      <h2 className="t2-acc-group">{tr("ساعدنا نتحسّن")}</h2>
      <div className="t2-list t2-arows">
        {googleReviewAvailable() ? (
          <button type="button" className="t2-arow t2-help-row" onClick={() => void rateNow("account")}>
            <span className="t2-help-ico" aria-hidden="true">
              <Icon name="star" />
            </span>
            <span className="t2-help-text">
              <span className="t2-arow-label">{tr("قيّم التطبيق")}</span>
              <span className="t2-help-sub">{tr("بطاقة Google داخل التطبيق، بدون ما تطلع منه")}</span>
            </span>
            <Icon name="chevron_left" className="t2-chev" />
          </button>
        ) : null}
        <button type="button" className="t2-arow t2-help-row" onClick={() => navigate("/account/feedback")}>
          <span className="t2-help-ico" aria-hidden="true">
            <Icon name="rate_review" />
          </span>
          <span className="t2-help-text">
            <span className="t2-arow-label">{tr("شاركنا ملاحظاتك")}</span>
            <span className="t2-help-sub">{tr("بتوصل للدعم مباشرة وبخصوصيّة")}</span>
          </span>
          <Icon name="chevron_left" className="t2-chev" />
        </button>
      </div>
    </section>
  );
}
