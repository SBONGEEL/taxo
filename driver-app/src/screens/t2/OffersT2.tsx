/** **«المهامُّ والمكافآت»** — عروضُ الكابتن من لوحة العروض (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث)، مطابقةٌ للوحة «Missions» المعتمدة.
 *
 *  رصيدُ الأيّام المجّانيّة (تُضاف إلى الاشتراك بعد ٣١/١/٢٠٢٧)، وبطاقةٌ لكلِّ عرضٍ فعّالٍ أو مجدولٍ بتقدّمه، **وموافقةُ الظهور «كابتنَ الأسبوع»**.
 *  **الأرقامُ من الخادم** (`GET /drivers/me/offers`) — ولا وعدَ بما لم يُشعله المالك: العرضُ المطفأُ لا يصل.
 */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getMyCaptainOffers, setSpotlightConsent } from "@/api/endpoints";
import type { CaptainOffers } from "@/api/types";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useGoBack } from "@/lib/back";
import { countOf, DAYS } from "@/lib/arabic-count";
import { tr } from "@/lib/i18n";
import { digits } from "@/lib/utils";

import "@/taxo2";
import { Icon } from "@/taxo2";
import "./t2.css";

export function OffersT2Screen() {
  const goBack = useGoBack();
  const [data, setData] = useState<CaptainOffers | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyCaptainOffers()
      .then(setData)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr("تعذّر قراءة العروض")));
  }, []);

  const consent = (next: boolean) => {
    setSpotlightConsent(next)
      .then(() => setData((d) => (d ? { ...d, spotlight_consent: next } : d)))
      .catch(() => setError(tr("تعذّر الحفظ")));
  };

  return (
    <div className="t2 t2-missions scr">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("المهامُّ والمكافآت")}</h1>
      </div>
      <ErrorNote message={error} />
      {data === null ? (
        <Spinner />
      ) : (
        <>
          <section className="t2-offers-days">
            <div>
              <div className="t2-offers-k">{tr("رصيدُ أيّامك المجّانيّة")}</div>
              <div className="t2-offers-v">{data.pending_days > 0 ? countOf(data.pending_days, DAYS, true) : tr("لا أيّامَ بعد")}</div>
              <div className="t2-offers-k">{tr("تُضاف إلى اشتراكك بعد {0}", { 0: digits("31/1/2027") })}</div>
            </div>
            <Icon name="calendar_month" />
          </section>

          {data.offers.length === 0 ? <p className="t2-empty">{tr("لا عروضَ الآن.")}</p> : null}
          <div className="t2-missions-list">
            {data.offers.map((offer) => {
              const target = offer.progress?.target ?? null;
              const done = offer.progress?.done ?? null;
              const ratio = target && done !== null ? Math.min(1, done / Math.max(1, target)) : null;
              return (
                <div key={offer.key} className="t2-mission">
                  <div className="t2-mission-top">
                    <Icon name={offer.key === "captain_of_week" ? "star" : "flag"} />
                    <div className="t2-mission-main">
                      <div className="t2-mission-title">
                        {offer.title}
                        {offer.status !== "active" ? <span className="t2-chip t2-offers-chip">{offer.status_label}</span> : null}
                      </div>
                      {offer.rules ? <div className="t2-mission-desc">{offer.rules}</div> : null}
                    </div>
                  </div>
                  {ratio !== null ? (
                    <div className="t2-mission-bar">
                      <div className="t2-mission-track">
                        <div className="t2-mission-fill" style={{ width: `${Math.round(ratio * 100)}%` }} />
                      </div>
                      <span dir="ltr" className="t2-mission-count">
                        {digits(String(done))}/{digits(String(target))}
                      </span>
                    </div>
                  ) : null}
                  {offer.earned.days > 0 ? (
                    <div className="t2-mission-desc t2-offers-earned">
                      {tr("نلتَ من هذا العرض: {0}", { 0: countOf(offer.earned.days, DAYS, true) })}
                    </div>
                  ) : null}
                  {offer.key === "captain_of_week" ? (
                    <div className="t2-offers-consent">
                      <span>{tr("أوافق أن أُعرض في «لك اليوم» إن اختِرت")}</span>
                      {/* **مفتاحُ اللوحة** (`t2-switch` كإعدادات الكابتن) — لا مربّعُ اختيار */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={data.spotlight_consent}
                        aria-label={tr("أوافق على الظهور في لك اليوم")}
                        className={data.spotlight_consent ? "t2-switch on" : "t2-switch"}
                        onClick={() => consent(!data.spotlight_consent)}
                      >
                        <span className="t2-switch-knob" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
