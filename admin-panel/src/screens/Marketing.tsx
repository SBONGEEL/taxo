/** **قسمُ «التسويق»** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١٢) — صفحتان جديدتان في مجموعته، وبقيّةُ ألسنته صفحاتٌ قائمةٌ نُقلت إليه:
 *  الحملاتُ والإشعاراتُ الجماعيّة (`/campaigns`)، والجمهور (`/audience`)، والكوبوناتُ والعروض (`/promo-codes`)، والإحالات (`/referrals`).
 *
 *  * `/marketing/banners` — **اللافتاتُ داخل التطبيقات** (`Storefront` بجزئها، وكانت في الإعدادات).
 *  * `/marketing/results` — **النتائج**: لكلِّ حملةٍ وكوبونٍ وإحالةٍ ورابطٍ كم تسجيلاً وكابتناً معتمداً ورحلة (§١٤١، أمرُ ٠٨/١٢ الثاني)،
 *    وروابطُ التتبّع نفسُها. **قراءةٌ من الخادم** لا حسابٌ هنا. */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { createTrackingLink, getAttribution } from "@/api/endpoints";
import type { Attribution } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Storefront } from "@/components/Storefront";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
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

const APP_LABEL: Record<string, string> = { rider: "الراكب", captain: "الكابتن" };

function n(value: number): string {
  return digits(String(value));
}

/** **زرُّ النسخ** — الرابطُ يُلصق في منشورٍ أو رسالة */
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() =>
        void navigator.clipboard
          ?.writeText(url)
          .then(() => setCopied(true))
          .catch(() => undefined)
      }
    >
      {copied ? "نُسخ" : "انسخ الرابط"}
    </Button>
  );
}

export function MarketingResultsScreen() {
  const { country } = useCountry();
  const [data, setData] = useState<Attribution | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [app, setApp] = useState<"rider" | "captain">("rider");
  const [busy, setBusy] = useState(false);

  const load = () =>
    getAttribution(country)
      .then(setData)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر التحميل"));

  useEffect(() => {
    setData(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country]);

  const linkFor = async (body: Parameters<typeof createTrackingLink>[0]) => {
    setBusy(true);
    setError(null);
    try {
      await createTrackingLink(body);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر إنشاءُ الرابط");
    } finally {
      setBusy(false);
    }
  };
  const byCode = new Map((data?.links ?? []).map((link) => [link.code, link]));

  return (
    <Shell
      title="نتائج التسويق"
      subtitle="من أين جاء كلُّ تسجيلٍ وكابتنٍ معتمدٍ ورحلة — لكلِّ حملةٍ وكوبونٍ وإحالةٍ ورابط. أعدادٌ من الخادم، ولا تُعدّ حساباتُ التجربة"
    >
      <ErrorNote message={error} />
      {data === null ? (
        <Spinner />
      ) : (
        <>
          <section className="card mt-16 p-16">
            <h3 className="ad-dh">الحملاتُ والإشعارات</h3>
            <p className="ad-box-hint">
              «بعد الفتح» = رحلاتُ من فتح الإشعارَ في الأيّام السبعة بعد فتحه. والتسجيلاتُ من رابط الحملة.
            </p>
            {data.campaigns.length === 0 ? (
              <p className="ad-box-hint">لا حملاتٍ بعد.</p>
            ) : (
              <div className="ad-mk-scroll">
                <table className="ad-mk-table">
                  <thead>
                    <tr>
                      <th>الحملة</th>
                      <th>أُرسل</th>
                      <th>فُتح</th>
                      <th>رحلات بعد الفتح</th>
                      <th>تسجيلات</th>
                      <th>كباتن معتمدون</th>
                      <th>رحلاتُ المسجّلين</th>
                      <th>الرابط</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.campaigns.map((row) => {
                      const link = row.links.length ? byCode.get(row.links[0]) : undefined;
                      return (
                        <tr key={row.id}>
                          <td>
                            {row.title}
                            <span className="ad-mk-sub">{STATUS[row.status] ?? row.status}</span>
                          </td>
                          <td>{n(row.sent_count)}</td>
                          <td>
                            {n(row.opened)}
                            {row.sent_count ? ` (${n(Math.round((row.opened / row.sent_count) * 100))}٪)` : ""}
                          </td>
                          <td>{n(row.rides_after_open)}</td>
                          <td>{n(row.signups)}</td>
                          <td>{n(row.verified_captains)}</td>
                          <td>{n(row.rides)}</td>
                          <td>
                            {link ? (
                              <CopyLink url={link.url} />
                            ) : (
                              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void linkFor({ campaign_id: row.id, country_code: country })}>
                                أنشئ رابطاً
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card mt-16 p-16">
            <h3 className="ad-dh">الكوبونات والعروض</h3>
            {data.promos.length === 0 ? (
              <p className="ad-box-hint">لا كوبوناتٍ في هذه الدولة.</p>
            ) : (
              <div className="ad-mk-scroll">
                <table className="ad-mk-table">
                  <thead>
                    <tr>
                      <th>الرمز</th>
                      <th>رحلاتٌ استعملته</th>
                      <th>ركّابٌ استعملوه</th>
                      <th>تسجيلات</th>
                      <th>الرابط</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.promos.map((row) => {
                      const link = data.links.find((item) => item.promo_code_id === row.id);
                      return (
                        <tr key={row.id}>
                          <td dir="ltr" className="ad-ltr">
                            {row.code}
                            <span className="ad-mk-sub">{row.is_active ? "مشتعل" : "مطفأ"}</span>
                          </td>
                          <td>{n(row.rides)}</td>
                          <td>{n(row.riders)}</td>
                          <td>{n(row.signups)}</td>
                          <td>
                            {link ? (
                              <CopyLink url={link.url} />
                            ) : (
                              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void linkFor({ promo_code_id: row.id, country_code: country })}>
                                أنشئ رابطاً
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card mt-16 p-16">
            <h3 className="ad-dh">الإحالات</h3>
            <dl className="ad-cap-reminder-stats">
              <div>
                <dt>تسجيلاتٌ برمز إحالة</dt>
                <dd>{n(data.referrals.signups)}</dd>
              </div>
              <div>
                <dt>كباتنُ معتمدون منهم</dt>
                <dd>{n(data.referrals.verified_captains)}</dd>
              </div>
              <div>
                <dt>رحلاتُهم المكتملة</dt>
                <dd>{n(data.referrals.rides)}</dd>
              </div>
            </dl>
          </section>

          <section className="card mt-16 p-16">
            <h3 className="ad-dh">روابطُ التتبّع</h3>
            <p className="ad-box-hint">
              رابطٌ لكلِّ منشورٍ أو مجموعةٍ أو إعلان: يفتح متجرَ التطبيق، ومن سجّل منه يُحسب له.
            </p>
            <div className="ad-mk-new">
              <Field label="اسمُ الرابط" value={label} maxLength={120} onChange={(event) => setLabel(event.target.value)} />
              <Select label="التطبيق" value={app} onChange={(event) => setApp(event.target.value as "rider" | "captain")}>
                <option value="rider">الراكب</option>
                <option value="captain">الكابتن</option>
              </Select>
              <Button
                size="sm"
                disabled={busy || !label.trim()}
                onClick={() => void linkFor({ label: label.trim(), app, country_code: country }).then(() => setLabel(""))}
              >
                أنشئ الرابط
              </Button>
            </div>
            {data.links.length === 0 ? (
              <p className="ad-box-hint">لا روابطَ بعد.</p>
            ) : (
              <div className="ad-mk-scroll">
                <table className="ad-mk-table">
                  <thead>
                    <tr>
                      <th>الرابط</th>
                      <th>التطبيق</th>
                      <th>تسجيلات</th>
                      <th>كباتن معتمدون</th>
                      <th>رحلات</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.links.map((link) => (
                      <tr key={link.id}>
                        <td>
                          {link.label}
                          <span className="ad-mk-sub ad-ltr" dir="ltr">
                            {link.code}
                          </span>
                        </td>
                        <td>{APP_LABEL[link.app] ?? link.app}</td>
                        <td>{n(link.signups)}</td>
                        <td>{n(link.verified_captains)}</td>
                        <td>{n(link.rides)}</td>
                        <td>
                          <CopyLink url={link.url} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </Shell>
  );
}
