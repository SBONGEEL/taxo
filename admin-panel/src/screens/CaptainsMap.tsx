/** «خريطةُ الكباتن والطلب» (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٣، SPEC §١٢٩) — أين الكباتنُ المتّصلون الآن، وأين الطلبُ وما لم يُخدم، وكم
 *  كابتناً في كلِّ مدينة. **أعدادٌ مجمَّعةٌ وحدَها** (خلايا بنحو كيلومتر ومدن)، لا موضعَ كبتنٍ ولا اسم، **والتصديرُ CSV مدقَّقٌ في الخادم**. */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { exportCaptainMap, getCaptainMap } from "@/api/endpoints";
import type { CaptainMap, CountryCode } from "@/api/types";
import { LiveCanvas } from "@/components/LiveCanvas";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useConfig } from "@/lib/config";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";

const CENTER: Record<CountryCode, { lat: number; lng: number }> = {
  JO: { lat: 31.9539, lng: 35.9106 },
  LY: { lat: 32.8872, lng: 13.1913 },
  DZ: { lat: 36.7538, lng: 3.0588 },
};

type Layer = "requests" | "online" | "unserved";

export function CaptainsMapScreen() {
  const { country } = useCountry();
  const { config } = useConfig();
  const token = config?.providers.mapbox?.public_token ?? null;
  const [days, setDays] = useState(7);
  const [layer, setLayer] = useState<Layer>("requests");
  const [data, setData] = useState<CaptainMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getCaptainMap(country, days));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الخريطة");
    }
  }, [country, days]);

  useEffect(() => {
    void load();
  }, [load]);

  async function download(kind: "cells" | "cities") {
    setError(null);
    try {
      const file = await exportCaptainMap(country, kind, days);
      const url = URL.createObjectURL(new Blob([file.csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      link.click();
      URL.revokeObjectURL(url);
      setDone(`نُزّل ${file.filename} (${digits(String(file.rows))} سطراً)`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر التصدير");
    }
  }

  const cells = data?.cells ?? [];
  const value = (cell: CaptainMap["cells"][number]) =>
    layer === "online" ? cell.online : layer === "unserved" ? cell.unserved : cell.requests;
  const peak = Math.max(1, ...cells.map(value));
  const heat = cells.filter((cell) => value(cell) > 0).map((cell) => ({ lat: cell.lat, lng: cell.lng, weight: value(cell) / peak }));
  const gaps = cells
    .filter((cell) => cell.unserved > 0 || (cell.requests > 0 && cell.online === 0))
    .sort((a, b) => b.unserved - a.unserved || b.requests - a.requests)
    .slice(0, 10);

  return (
    <Shell title="خريطة الكباتن والطلب" subtitle="أعدادٌ مجمَّعةٌ وحدَها — خلايا بنحو كيلومتر ومدن، لا موضعَ كبتنٍ ولا اسم">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <div className="ad-card flex flex-wrap items-end gap-10">
        <Select label="الطلب خلال" value={String(days)} onChange={(event) => setDays(Number(event.target.value))}>
          <option value="1">يوم</option>
          <option value="7">أسبوع</option>
          <option value="30">شهر</option>
          <option value="90">ثلاثة أشهر</option>
        </Select>
        <Select label="الطبقة" value={layer} onChange={(event) => setLayer(event.target.value as Layer)}>
          <option value="requests">الطلب</option>
          <option value="online">الكباتن المتّصلون الآن</option>
          <option value="unserved">طلبٌ لم يجد كبتناً</option>
        </Select>
        <Button variant="secondary" onClick={() => void download("cells")}>
          صدّر الخلايا CSV
        </Button>
        <Button variant="secondary" onClick={() => void download("cities")}>
          صدّر المدن CSV
        </Button>
        {data ? (
          <span className="text-13">
            متّصلون الآن: <b>{digits(String(data.online_total))}</b> · طلباتٌ خلال المدّة: <b>{digits(String(data.requests_total))}</b>
          </span>
        ) : null}
      </div>

      {data === null && error === null ? (
        <Spinner />
      ) : (
        <div className="ad-live mt-12">
          <div className="ad-live-map">
            <LiveCanvas
              token={token}
              center={CENTER[country]}
              drivers={[]}
              pendingRides={[]}
              selected={null}
              onSelect={() => undefined}
              heat={heat}
            />
          </div>
          <aside className="ad-live-side grid content-start gap-12" aria-label="المدن والفجوات">
            <div>
              <h3 className="mb-6 text-14 font-semibold">الكباتن في كلِّ مدينة</h3>
              <table className="w-full text-13">
                <thead>
                  <tr>
                    <th className="py-4 text-start">المدينة</th>
                    <th className="py-4 text-start">مسجَّل</th>
                    <th className="py-4 text-start">معتمد</th>
                    <th className="py-4 text-start">قيد المراجعة</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.cities ?? []).map((city) => (
                    <tr key={city.city_id ?? "none"} className="border-t">
                      <td className="py-4">{city.name}</td>
                      <td className="py-4">{digits(String(city.registered))}</td>
                      <td className="py-4">{digits(String(city.approved))}</td>
                      <td className="py-4">{digits(String(city.pending))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="mb-6 text-14 font-semibold">مناطقُ الطلب بلا تغطية</h3>
              {gaps.length === 0 ? (
                <p className="ad-tone-muted text-12">لا فجوةَ في هذه المدّة.</p>
              ) : (
                <ul className="grid gap-4 text-13">
                  {gaps.map((cell) => (
                    <li key={`${cell.lat},${cell.lng}`} dir="ltr" className="text-start">
                      {digits(cell.lat.toFixed(2))}, {digits(cell.lng.toFixed(2))} — {digits(String(cell.requests))} طلب ·{" "}
                      {digits(String(cell.unserved))} بلا كبتن · {digits(String(cell.online))} متّصل
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </Shell>
  );
}
