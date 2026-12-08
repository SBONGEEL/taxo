/** **قسمُ «التسويق»** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١٢) — صفحتان جديدتان في مجموعته، وبقيّةُ ألسنته صفحاتٌ قائمةٌ نُقلت إليه:
 *  الحملاتُ والإشعاراتُ الجماعيّة (`/campaigns`)، والجمهور (`/audience`)، والكوبوناتُ والعروض (`/promo-codes`)، والإحالات (`/referrals`).
 *
 *  * `/marketing/banners` — **اللافتاتُ داخل التطبيقات** (`Storefront` بجزئها، وكانت في الإعدادات).
 *  * `/marketing/results` — **النتائج**: ما أُرسل وما فُتح لكلِّ حملة، وما استُعمل من كلِّ كوبون، والإحالات. **قراءةٌ من الخادم** لا حسابٌ هنا. */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getCampaignStats, getReferralSummary, listCampaigns, listPromoCodes } from "@/api/endpoints";
import type { Campaign, CampaignStats, PromoCode, ReferralSummary } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Storefront } from "@/components/Storefront";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { exactMoment } from "@/lib/format";
import { digits } from "@/lib/utils";

export function MarketingBannersScreen() {
  const { country } = useCountry();
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell title="اللافتات داخل التطبيقات" subtitle="بطاقاتٌ في رئيسيّة الراكب والكابتن بنافذةِ عرض — تظهر وتختفي بلا نشر">
      <ErrorNote message={error} />
      {country ? <Storefront country={country} onError={setError} part="banners" /> : <p className="ad-box-hint">اختر دولةً من الرأس.</p>}
    </Shell>
  );
}

const STATUS: Record<string, string> = {
  draft: "مسوّدة",
  scheduled: "مجدولة",
  sending: "تُرسل",
  sent: "أُرسلت",
  cancelled: "أُلغيت",
  failed: "فشلت",
};

export function MarketingResultsScreen() {
  const { country } = useCountry();
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [stats, setStats] = useState<Record<string, CampaignStats>>({});
  const [promos, setPromos] = useState<PromoCode[] | null>(null);
  const [referrals, setReferrals] = useState<ReferralSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const fail = (caught: unknown) => alive && setError(caught instanceof ApiError ? caught.message : "تعذّر التحميل");
    listCampaigns()
      .then((rows) => {
        if (!alive) return;
        const mine = rows.filter((row) => !country || row.country_code === null || row.country_code === country).slice(0, 20);
        setCampaigns(mine);
        // **ما أُرسل منها وحدَه** — والإحصاءُ لكلِّ حملةٍ من بابها، عشرون على الأكثر
        for (const row of mine.filter((r) => r.status === "sent")) {
          getCampaignStats(row.id)
            .then((value) => alive && setStats((current) => ({ ...current, [row.id]: value })))
            .catch(() => undefined);
        }
      })
      .catch(fail);
    listPromoCodes(country ?? undefined)
      .then((rows) => alive && setPromos(rows))
      .catch(fail);
    if (country) getReferralSummary(country).then((value) => alive && setReferrals(value)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [country]);

  return (
    <Shell title="نتائج التسويق" subtitle="ما أُرسل وما فُتح لكلِّ حملة، وما استُعمل من كلِّ كوبون، والإحالات — من الخادم">
      <ErrorNote message={error} />

      <section className="card mt-16 p-16">
        <h3 className="ad-dh">الحملات والإشعارات</h3>
        {campaigns === null ? (
          <Spinner />
        ) : campaigns.length === 0 ? (
          <p className="ad-box-hint">لا حملاتٍ بعد.</p>
        ) : (
          <table className="ad-mk-table">
            <thead>
              <tr>
                <th>الحملة</th>
                <th>الحال</th>
                <th>التاريخ</th>
                <th>أُرسل</th>
                <th>فُتح</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((row) => {
                const s = stats[row.id];
                const when = row.sent_at ?? row.scheduled_at ?? row.created_at;
                return (
                  <tr key={row.id}>
                    <td>{row.title}</td>
                    <td>{STATUS[row.status] ?? row.status}</td>
                    <td>{exactMoment(when)}</td>
                    <td>{digits(String(s ? s.sent : row.sent_count))}</td>
                    <td>
                      {s
                        ? `${digits(String(s.opened))}${s.sent ? ` (${digits(String(Math.round((s.opened / s.sent) * 100)))}٪)` : ""}`
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="card mt-16 p-16">
        <h3 className="ad-dh">الكوبونات والعروض</h3>
        {promos === null ? (
          <Spinner />
        ) : promos.length === 0 ? (
          <p className="ad-box-hint">لا كوبوناتٍ في هذه الدولة.</p>
        ) : (
          <table className="ad-mk-table">
            <thead>
              <tr>
                <th>الرمز</th>
                <th>الحال</th>
                <th>استُعمل</th>
                <th>صُرف من الميزانيّة</th>
              </tr>
            </thead>
            <tbody>
              {promos.map((row) => (
                <tr key={row.id}>
                  <td dir="ltr" className="ad-ltr">
                    {row.code}
                  </td>
                  <td>{row.is_active ? "مشتعل" : "مطفأ"}</td>
                  <td>{digits(String(row.used_count))}</td>
                  <td>{digits(`${row.spent} / ${row.budget_total}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {referrals ? (
        <section className="card mt-16 p-16">
          <h3 className="ad-dh">الإحالات</h3>
          <dl className="ad-cap-reminder-stats">
            <div>
              <dt>كوفئت</dt>
              <dd>{digits(String(referrals.rewarded_count))}</dd>
            </div>
            <div>
              <dt>تنتظر شرطها</dt>
              <dd>{digits(String(referrals.pending_count))}</dd>
            </div>
          </dl>
        </section>
      ) : null}
    </Shell>
  );
}
