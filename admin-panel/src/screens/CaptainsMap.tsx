/** «خريطةُ الكباتن والطلب» (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٣، SPEC §١٢٩) — أين الكباتنُ المتّصلون الآن، وأين الطلبُ وما لم يُخدم، وكم
 *  كابتناً في كلِّ مدينة. **أعدادٌ مجمَّعةٌ وحدَها** (خلايا بنحو كيلومتر ومدن)، لا موضعَ كبتنٍ ولا اسم، **والتصديرُ CSV مدقَّقٌ في الخادم**. */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { exportCaptainMap, getCaptainMap, getCaptainMapAreas } from "@/api/endpoints";
import type { CaptainMap, CaptainMapArea, CaptainMapAreas, CountryCode } from "@/api/types";
import { LiveCanvas } from "@/components/LiveCanvas";
import { LiveMapScreen } from "@/screens/LiveMap";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useConfig, useCountryConfig } from "@/lib/config";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";

const CENTER: Record<CountryCode, { lat: number; lng: number }> = {
  JO: { lat: 31.9539, lng: 35.9106 },
  LY: { lat: 32.8872, lng: 13.1913 },
  DZ: { lat: 36.7538, lng: 3.0588 },
};

type Layer = "requests" | "online" | "unserved";
type Approval = "" | "approved" | "pending";

const AREA_COLUMNS: [keyof CaptainMapArea, string][] = [
  ["registered", "كباتن"],
  ["approved", "معتمدون"],
  ["active", "نشِطون في المدّة"],
  ["online_now", "متّصلون الآن"],
  ["trips", "رحلات"],
  ["requests", "طلبات"],
  ["unserved", "بلا كابتن"],
];

/** **جدولُ المحافظات أو المناطق** (البند ١٨-ب) — أعدادٌ مجمَّعةٌ في الخادم، والمحافظةُ مجموعُ مناطقها هناك لا هنا. */
function AreaTable({ rows, byGovernorate }: { rows: CaptainMapArea[]; byGovernorate: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-13">
        <thead>
          <tr>
            {byGovernorate ? null : <th className="py-4 text-start">المحافظة</th>}
            <th className="py-4 text-start">{byGovernorate ? "المحافظة" : "المنطقة"}</th>
            {AREA_COLUMNS.map(([, label]) => (
              <th key={label} className="py-4 text-start">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.governorate}|${row.city_id ?? row.name}`} className="border-t">
              {byGovernorate ? null : <td className="py-4">{row.governorate}</td>}
              <td className="py-4">{row.name}</td>
              {AREA_COLUMNS.map(([key]) => (
                <td key={key} className="py-4">
                  {digits(String(row[key] ?? 0))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** **صارت جزءاً من «الخريطة الواحدة»** (أمرُ المالك ١٩/١٢ §٢) — بابُها القديم يفتح الخريطةَ الواحدة نفسَها */
export function CaptainsMapScreen() {
  return <LiveMapScreen />;
}

/** **أعدادُ الكباتن والطلب مجمَّعةً** — تحت الخريطة الواحدة: المدن والفجوات والمحافظات وتصديرُها؛ **وخريطتُها المجمَّعة لمن لا يملك
 *  «الخريطة الحيّة»** (`showMap`) — فلا يضيع عن المشرف شيءٌ كان يراه. */
export function CaptainsMapBody({ showMap }: { showMap: boolean }) {
  const { country } = useCountry();
  const { config } = useConfig();
  const token = config?.providers.mapbox?.public_token ?? null;
  const [days, setDays] = useState(7);
  const [layer, setLayer] = useState<Layer>("requests");
  const [data, setData] = useState<CaptainMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const categories = useCountryConfig(country)?.vehicle_categories ?? [];
  const [approval, setApproval] = useState<Approval>("");
  const [category, setCategory] = useState("");
  const [areas, setAreas] = useState<CaptainMapAreas | null>(null);
  const [byGovernorate, setByGovernorate] = useState(true);
  const filters = { approval: approval || undefined, category: category || undefined };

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

  // **المحافظاتُ والمناطق** (البند ١٨-ب) — بمرشِّحاتها
  useEffect(() => {
    let alive = true;
    getCaptainMapAreas(country, days, { approval: approval || undefined, category: category || undefined })
      .then((row) => alive && setAreas(row))
      .catch((caught) => alive && setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة المناطق"));
    return () => {
      alive = false;
    };
  }, [country, days, approval, category]);

  async function download(kind: "cells" | "cities" | "areas") {
    setError(null);
    try {
      const file = await exportCaptainMap(country, kind, days, kind === "areas" ? filters : {});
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
    <section className="grid gap-12" aria-label="الكباتن والطلب مجمَّعين">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <div className="ad-card flex flex-wrap items-end gap-10">
        <Select label="الطلب خلال" value={String(days)} onChange={(event) => setDays(Number(event.target.value))}>
          <option value="1">يوم</option>
          <option value="7">أسبوع</option>
          <option value="30">شهر</option>
          <option value="90">ثلاثة أشهر</option>
        </Select>
        {showMap ? (
          <Select label="الطبقة" value={layer} onChange={(event) => setLayer(event.target.value as Layer)}>
            <option value="requests">الطلب</option>
            <option value="online">الكباتن المتّصلون الآن</option>
            <option value="unserved">طلبٌ لم يجد كبتناً</option>
          </Select>
        ) : null}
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
        <div className={showMap ? "ad-live" : "ad-card grid gap-12 md:grid-cols-2"}>
          {showMap ? (
            <div className="ad-live-map">
              <LiveCanvas
                token={token}
                center={CENTER[country]}
                drivers={[]}
                rides={[]}
                selected={null}
                onSelect={() => undefined}
                heat={heat}
              />
            </div>
          ) : null}
          <aside className={showMap ? "ad-live-side grid content-start gap-12" : "contents"} aria-label="المدن والفجوات">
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

      <section className="ad-card mt-12 grid gap-10" aria-label="المحافظات والمناطق">
        <div className="flex flex-wrap items-end gap-10">
          <h3 className="me-auto text-15 font-semibold">المحافظاتُ والمناطق</h3>
          <Select label="الاعتماد" value={approval} onChange={(event) => setApproval(event.target.value as Approval)}>
            <option value="">الكلّ</option>
            <option value="approved">معتمدون</option>
            <option value="pending">قيد المراجعة</option>
          </Select>
          <Select label="فئة المركبة" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">كلُّ الفئات</option>
            {categories.map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </Select>
          <Select label="العرض" value={byGovernorate ? "gov" : "area"} onChange={(event) => setByGovernorate(event.target.value === "gov")}>
            <option value="gov">بالمحافظة</option>
            <option value="area">بالمنطقة</option>
          </Select>
          <Button variant="secondary" onClick={() => void download("areas")}>
            صدّر المناطق CSV
          </Button>
        </div>
        {areas === null ? (
          <Spinner />
        ) : (
          <AreaTable rows={byGovernorate ? areas.governorates : areas.areas} byGovernorate={byGovernorate} />
        )}
        <p className="ad-tone-muted text-12">
          المنطقةُ مدينةُ الكتالوج: الكابتنُ بمدينته، والطلبُ بمدينة الراكب. «نشِطون» = أبلغ تطبيقُهم عن أنفسهم خلال المدّة. أعدادٌ وحدَها — لا أسماءَ ولا
          عناوين، وحساباتُ التجربة خارجها.
        </p>
      </section>
    </section>
  );
}
