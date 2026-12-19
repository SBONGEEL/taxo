/** **الإحصاءات** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤) — لكلِّ دولة: أكثرُ المدن والمناطق طلباً، وساعاتُ الذروة مقابل ساعات
 *  اتصال الكباتن وأوقاتُ النقص، لليوم و٧ و٣٠ يوماً. **من ملخّصٍ ساعيٍّ في الخادم** (`demand_hourly` و`supply_hourly`) — فتحُ الصفحة لا
 *  يقرأ الرحلات. **وحساباتُ التجربة خارجها** إلا بمفتاح المالك. والحرارةُ طبقةٌ في «الخريطة» الواحدة لا خريطةٌ ثانية هنا. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getDemandStats } from "@/api/endpoints";
import type { DemandStats } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Pills } from "@/components/Table";
import { Checkbox } from "@/components/ui/Field";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { useActsAsOwner } from "@/lib/permissions";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

type Days = 1 | 7 | 30;

const PERIODS: { key: "1" | "7" | "30"; label: string }[] = [
  { key: "1", label: "اليوم" },
  { key: "7", label: "7 أيّام" },
  { key: "30", label: "30 يوماً" },
];

/** ثوانٍ ⇐ ساعاتٌ بمنزلةٍ عشريّة */
const hours = (seconds: number) => digits((seconds / 3600).toFixed(seconds >= 36_000 ? 0 : 1));
const n = (value: number) => digits(String(value));
const clock = (hour: number) => digits(`${String(hour).padStart(2, "0")}:00`);

export function DemandStatsScreen() {
  const { country } = useCountry();
  const owner = useActsAsOwner();
  const [days, setDays] = useState<Days>(7);
  const [withTest, setWithTest] = useState(false);
  const [data, setData] = useState<DemandStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    getDemandStats(country, days, owner && withTest)
      .then((found) => alive && setData(found))
      .catch((caught) => alive && setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الإحصاءات"));
    return () => {
      alive = false;
    };
  }, [country, days, owner, withTest]);

  const peakRequests = Math.max(1, ...(data?.hours ?? []).map((row) => row.requests));
  const peakSupply = Math.max(1, ...(data?.hours ?? []).map((row) => row.captain_seconds));
  const short = (data?.hours ?? []).filter((row) => row.shortage);

  return (
    <Shell title="الإحصاءات" subtitle="الطلبُ واتصالُ الكباتن لكلِّ دولة — من ملخّصٍ يُحدَّث كلَّ ساعة">
      <div className="ad-stats grid gap-12">
        <div className="ad-card flex flex-wrap items-center gap-10">
          <Pills value={String(days) as "1" | "7" | "30"} options={PERIODS} onPick={(key) => setDays(Number(key === "all" ? 7 : key) as Days)} label="الفترة" />
          {owner ? (
            <Checkbox checked={withTest} onChange={setWithTest}>
              اعرض حسابات التجربة
            </Checkbox>
          ) : null}
          <Link to="/live-map" className="ad-stats-link me-auto">
            <Icon name="map" />
            حرارةُ الطلب على الخريطة
          </Link>
        </div>

        <ErrorNote message={error} />
        {data === null ? (
          error ? null : (
            <div className="ad-sec-loading">
              <Spinner />
            </div>
          )
        ) : (
          <>
            <div className="ad-stats-kpis">
              <Kpi label="طلبات" value={n(data.requests)} />
              <Kpi label="اكتملت" value={n(data.completed)} />
              <Kpi label="بلا كابتن" value={n(data.unserved)} tone={data.unserved > 0 ? "warn" : undefined} />
              <Kpi label="ساعاتُ اتصال الكباتن" value={hours(data.captain_seconds)} />
              <Kpi label="ساعةُ الذروة" value={data.peak_hour === null ? "—" : clock(data.peak_hour)} />
            </div>

            <section className="ad-card grid gap-10" aria-label="الطلب والاتصال بالساعة">
              <div className="flex flex-wrap items-center gap-10">
                <h3 className="me-auto text-15 font-semibold">ساعاتُ الذروة مقابل اتصال الكباتن</h3>
                <span className="ad-stats-key"><i className="req" />طلبات</span>
                <span className="ad-stats-key"><i className="sup" />ساعاتُ اتصال</span>
                <span className="ad-stats-key"><i className="short" />نقص</span>
              </div>
              <div className="ad-stats-hours" role="list">
                {data.hours.map((row) => (
                  <div
                    key={row.hour}
                    role="listitem"
                    className={row.shortage ? "ad-stats-hour short" : "ad-stats-hour"}
                    title={`${clock(row.hour)} — ${n(row.requests)} طلب · ${n(row.unserved)} بلا كابتن · ${hours(row.captain_seconds)} ساعة اتصال`}
                  >
                    <span className="bars">
                      <span className="req" style={{ height: `${(row.requests / peakRequests) * 100}%` }} />
                      <span className="sup" style={{ height: `${(row.captain_seconds / peakSupply) * 100}%` }} />
                    </span>
                    <span className="lbl">{digits(String(row.hour))}</span>
                  </div>
                ))}
              </div>
              <p className="ad-tone-muted text-12">
                {short.length === 0
                  ? "لا ساعةَ نقصٍ في هذه الفترة."
                  : `أوقاتُ النقص: ${short.map((row) => clock(row.hour)).join("، ")} — ربعُ الطلبات فأكثر بلا كابتن، أو طلبٌ ولا كابتنَ متّصل.`}
                {" "}الساعاتُ بتوقيت الدولة.
                {data.since ? ` ساعاتُ الاتصال محفوظةٌ منذ ${digits(new Date(data.since).toLocaleDateString("ar-JO-u-nu-latn"))}.` : " ساعاتُ الاتصال تُحفظ من يوم التحديث."}
              </p>
            </section>

            <div className="grid gap-12 md:grid-cols-2">
              <section className="ad-card grid gap-8" aria-label="أكثر المدن طلباً">
                <h3 className="text-15 font-semibold">أكثرُ المدن طلباً</h3>
                {data.cities.length === 0 ? (
                  <p className="ad-mini-empty">لا طلبَ في هذه الفترة.</p>
                ) : (
                  <table className="w-full text-13">
                    <thead>
                      <tr>
                        <th className="py-4 text-start">المدينة</th>
                        <th className="py-4 text-start">طلبات</th>
                        <th className="py-4 text-start">اكتملت</th>
                        <th className="py-4 text-start">بلا كابتن</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.cities.map((city) => (
                        <tr key={city.city_id ?? "none"} className="border-t">
                          <td className="py-4">
                            {city.name}
                            {city.governorate && city.governorate !== city.name ? (
                              <span className="ad-tone-muted"> · {city.governorate}</span>
                            ) : null}
                          </td>
                          <td className="py-4">{n(city.requests)}</td>
                          <td className="py-4">{n(city.completed)}</td>
                          <td className="py-4">{n(city.unserved)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
              <section className="ad-card grid gap-8" aria-label="أكثر المناطق طلباً">
                <h3 className="text-15 font-semibold">أكثرُ المناطق طلباً</h3>
                {data.areas.length === 0 ? (
                  <p className="ad-mini-empty">لا طلبَ في هذه الفترة.</p>
                ) : (
                  <ol className="grid gap-6 text-13">
                    {data.areas.map((cell, index) => (
                      <li key={`${cell.lat},${cell.lng}`} className="flex flex-wrap items-center gap-8">
                        <b>{n(index + 1)}</b>
                        <span>{cell.city ?? "منطقة"}</span>
                        <span className="ad-ltr ad-tone-muted" dir="ltr">
                          {digits(`${cell.lat.toFixed(2)}, ${cell.lng.toFixed(2)}`)}
                        </span>
                        <span className="me-auto" />
                        <span>{n(cell.requests)} طلب</span>
                        {cell.unserved > 0 ? <span className="ad-tone-warn">{n(cell.unserved)} بلا كابتن</span> : null}
                      </li>
                    ))}
                  </ol>
                )}
                <p className="ad-tone-muted text-12">كلُّ منطقةٍ خليةٌ بنحو كيلومتر — مركزُها لا موضعُ راكب.</p>
              </section>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "warn" }) {
  return (
    <div className={tone ? `ad-card ad-stats-kpi ${tone}` : "ad-card ad-stats-kpi"}>
      <span className="ad-tone-muted text-12">{label}</span>
      <b>{value}</b>
    </div>
  );
}
