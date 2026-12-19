/** **«حدود المدن»** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣) — حدودُ المدن والمحافظات **للإحصاءات والعرض وحدَهما**.
 *
 * طلبٌ انطلق من داخل حدٍّ يُعدّ لمدينته في «الإحصاءات»، **لا مدينةُ الراكب في ملفّه**؛ **ولا أثرَ له في الأسعار ولا توزيع الطلبات
 * ولا نطاق عمل الكبتن**. والبذرةُ محافظاتُ الأردن الاثنتا عشرة من OpenStreetMap.
 *
 * **ما يُعدَّل هنا**: الاسمان، والمدينةُ التي تُعدّ لها طلباتُ الحدّ، والإخفاء، **والمضلّعُ بلصق GeoJSON** (من geojson.io أو أيِّ محرّر)،
 * وإضافةُ حدِّ مدينةٍ داخل محافظتها — **والأصغرُ يغلب** فالمدينةُ تأخذ طلباتها من محافظتها. **ولا حذف**: الإخفاءُ هو الإيقاف.
 * **والخادمُ يحكم**: مضلّعٌ متقاطعٌ يُردّ بنصّه. **وأيُّ تعديلٍ يعيد توزيعَ الطلبات السابقة في الدورة الساعيّة التالية**.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { createCityBoundary, getCityBoundaryMap, listCityBoundaries, updateCityBoundary } from "@/api/endpoints";
import type { CityBoundaries, CityBoundary } from "@/api/types";
import { Shell } from "@/components/Shell";
import { ZonesCanvas } from "@/components/ZonesCanvas";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Field, Select, Switch } from "@/components/ui/Field";
import { useConfig } from "@/lib/config";
import { useCountry } from "@/lib/country";
import { useSession } from "@/lib/session";

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof Error && caught.message ? caught.message : fallback;
}

/** **GeoJSON ملصوقاً** — Feature أو FeatureCollection بعنصرٍ واحد أو هندسةٌ عارية؛ وما سواها يُقال قبل الإرسال */
function parseGeometry(text: string): { geometry?: Record<string, unknown>; error?: string } {
  const raw = text.trim();
  if (!raw) return {};
  try {
    let value = JSON.parse(raw) as Record<string, unknown>;
    if (value.type === "FeatureCollection") {
      const features = (value.features as Record<string, unknown>[] | undefined) ?? [];
      if (features.length !== 1) return { error: "الملفُّ فيه أكثرُ من مضلّع — الصق واحداً" };
      value = features[0];
    }
    if (value.type === "Feature") value = (value.geometry as Record<string, unknown>) ?? {};
    if (value.type !== "Polygon" && value.type !== "MultiPolygon") return { error: "المضلّعُ Polygon أو MultiPolygon" };
    return { geometry: value };
  } catch {
    return { error: "النصُّ ليس GeoJSON صالحاً" };
  }
}

function GeometryBox({ value, onChange, name }: { value: string; onChange: (next: string) => void; name: string }) {
  const parsed = parseGeometry(value);
  return (
    <div className="flex flex-col gap-4">
      <label className="label" htmlFor={name}>
        المضلّع (GeoJSON) — يُترك فارغاً ليبقى كما هو
      </label>
      <textarea
        id={name}
        name={name}
        dir="ltr"
        className="block h-82 w-full rounded-input border border-line bg-surface p-8 text-11"
        placeholder='{"type":"Polygon","coordinates":[[[35.80,31.85],…]]}'
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {parsed.error ? <span className="text-11.5 text-danger">{parsed.error}</span> : null}
    </div>
  );
}

function BoundaryEditor({
  row,
  cities,
  disabled,
  onSaved,
  onError,
}: {
  row: CityBoundary;
  cities: CityBoundaries["cities"];
  disabled: boolean;
  onSaved: (next: CityBoundaries, message: string) => void;
  onError: (message: string) => void;
}) {
  const [nameAr, setNameAr] = useState(row.name_ar);
  const [nameEn, setNameEn] = useState(row.name_en ?? "");
  const [cityId, setCityId] = useState(row.city_id ?? "");
  const [shape, setShape] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = parseGeometry(shape);

  async function save(body: Parameters<typeof updateCityBoundary>[1], message: string) {
    setBusy(true);
    try {
      onSaved(await updateCityBoundary(row.id, body), message);
      setShape("");
    } catch (caught) {
      onError(messageOf(caught, "تعذّر الحفظ"));
    } finally {
      setBusy(false);
    }
  }

  const changed = nameAr.trim() !== row.name_ar || nameEn.trim() !== (row.name_en ?? "") || cityId !== (row.city_id ?? "") || Boolean(parsed.geometry);

  return (
    <section className="flex flex-col gap-14 rounded-20 border border-line bg-surface p-18" aria-label={`حدّ ${row.name_ar}`}>
      <div className="flex items-center gap-12">
        <div className="flex flex-1 flex-col">
          <h2 className="text-17 font-bold text-ink">
            <span className="num">{row.code}</span> · {row.name_ar}
          </h2>
          <span className="text-11.5 text-muted">
            {row.kind === "city" ? "مدينة" : "محافظة"} · {row.source === "osm" ? "OpenStreetMap" : "أضافه المشرف"}
          </span>
        </div>
        <Badge tone={row.is_hidden ? "muted" : row.city_id ? "ok" : "warn"}>
          {row.is_hidden ? "مخفيّ" : row.city_id ? `يُعدّ لـ${row.city_name ?? "مدينة"}` : "بلا مدينة — لا يُعدّ"}
        </Badge>
      </div>

      <div className="flex items-center gap-12 rounded-16 bg-surface-2 px-14 py-12">
        <span className="flex flex-1 flex-col">
          <span className="text-13.5 font-semibold text-ink">ظاهرٌ في الإحصاءات</span>
          <span className="text-11.5 text-muted">المخفيُّ لا تُعدّ له طلبات، ويبقى هنا</span>
        </span>
        <Switch
          checked={!row.is_hidden}
          label={`${row.name_ar} ظاهرٌ في الإحصاءات`}
          disabled={disabled || busy}
          onChange={(next) => void save({ is_hidden: !next }, next ? "ظهر الحدّ" : "أُخفي الحدّ")}
        />
      </div>

      <div className="grid gap-8 sm:grid-cols-2">
        <Field label="الاسم بالعربية" name="boundary-name-ar" value={nameAr} disabled={disabled} onChange={(event) => setNameAr(event.target.value)} />
        <Field label="الاسم بالإنجليزية" name="boundary-name-en" dir="ltr" value={nameEn} disabled={disabled} onChange={(event) => setNameEn(event.target.value)} />
      </div>
      <Select label="تُعدّ طلباتُه لمدينة" name="boundary-city" value={cityId} disabled={disabled} onChange={(event) => setCityId(event.target.value)}>
        <option value="">— بلا مدينة (لا يُعدّ) —</option>
        {cities.map((city) => (
          <option key={city.id} value={city.id}>
            {city.name_ar} · {city.governorate}
          </option>
        ))}
      </Select>
      <GeometryBox name="boundary-shape" value={shape} onChange={setShape} />
      <div>
        <Button
          size="md"
          disabled={disabled || busy || !changed || Boolean(parsed.error) || nameAr.trim().length < 2}
          onClick={() =>
            void save(
              {
                name_ar: nameAr.trim(),
                name_en: nameEn.trim() || null,
                city_id: cityId || null,
                ...(parsed.geometry ? { geometry: parsed.geometry } : {}),
              },
              "حُفظ الحدّ — تُعاد الإحصاءاتُ في الدورة الساعيّة التالية",
            )
          }
        >
          حفظ
        </Button>
      </div>
    </section>
  );
}

function NewBoundary({
  country,
  cities,
  disabled,
  onSaved,
  onError,
}: {
  country: string;
  cities: CityBoundaries["cities"];
  disabled: boolean;
  onSaved: (next: CityBoundaries, message: string) => void;
  onError: (message: string) => void;
}) {
  const [code, setCode] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [cityId, setCityId] = useState("");
  const [kind, setKind] = useState<"governorate" | "city">("city");
  const [shape, setShape] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = parseGeometry(shape);
  const ready = code.trim().length >= 2 && nameAr.trim().length >= 2 && Boolean(parsed.geometry);

  return (
    <section className="flex flex-col gap-12 rounded-20 border border-line bg-surface p-18" aria-label="إضافة حدّ مدينة">
      <h2 className="text-15 font-bold text-ink">إضافةُ حدِّ مدينة</h2>
      <p className="text-11.5 text-muted">مدينةٌ داخل محافظتها تأخذ طلباتِها منها — الأصغرُ يغلب.</p>
      <div className="grid gap-8 sm:grid-cols-2">
        <Field label="الرمز" name="new-boundary-code" dir="ltr" placeholder="JO-AM-MRJ" value={code} disabled={disabled} onChange={(event) => setCode(event.target.value)} />
        <Field label="الاسم بالعربية" name="new-boundary-name" value={nameAr} disabled={disabled} onChange={(event) => setNameAr(event.target.value)} />
      </div>
      <Select
        label="نوعُ الحدّ"
        name="new-boundary-kind"
        value={kind}
        disabled={disabled}
        onChange={(event) => setKind(event.target.value === "governorate" ? "governorate" : "city")}
      >
        <option value="city">مدينة</option>
        <option value="governorate">محافظة</option>
      </Select>
      <Select label="تُعدّ طلباتُه لمدينة" name="new-boundary-city" value={cityId} disabled={disabled} onChange={(event) => setCityId(event.target.value)}>
        <option value="">— بلا مدينة (لا يُعدّ) —</option>
        {cities.map((city) => (
          <option key={city.id} value={city.id}>
            {city.name_ar} · {city.governorate}
          </option>
        ))}
      </Select>
      <GeometryBox name="new-boundary-shape" value={shape} onChange={setShape} />
      <div>
        <Button
          size="md"
          disabled={disabled || busy || !ready}
          onClick={async () => {
            if (!parsed.geometry) return;
            setBusy(true);
            try {
              const next = await createCityBoundary({
                country_code: country,
                code: code.trim(),
                name_ar: nameAr.trim(),
                kind,
                city_id: cityId || null,
                geometry: parsed.geometry,
              });
              onSaved(next, `أُضيف حدُّ ${nameAr.trim()}`);
              setCode("");
              setNameAr("");
              setCityId("");
              setShape("");
            } catch (caught) {
              onError(messageOf(caught, "تعذّرت الإضافة"));
            } finally {
              setBusy(false);
            }
          }}
        >
          إضافة
        </Button>
      </div>
    </section>
  );
}

export function CityBoundariesScreen() {
  const { country } = useCountry();
  const { isAdmin } = useSession();
  const { config } = useConfig();
  const token = config?.providers.mapbox?.public_token ?? null;
  const [data, setData] = useState<CityBoundaries | null>(null);
  const [map, setMap] = useState<GeoJSON.FeatureCollection | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(() => {
    setData(null);
    setMap(null);
    setError(null);
    setPicked(null);
    listCityBoundaries(country)
      .then(setData)
      .catch((caught) => setError(messageOf(caught, "تعذّر قراءة الحدود")));
    getCityBoundaryMap(country)
      .then(setMap)
      .catch(() => setMap(null));
  }, [country]);
  useEffect(load, [load]);

  const row = data?.boundaries.find((item) => item.id === picked) ?? null;
  const counted = useMemo(() => data?.boundaries.filter((item) => !item.is_hidden && item.city_id).length ?? 0, [data]);

  const saved = (next: CityBoundaries, message: string) => {
    setData(next);
    setDone(message);
    setError(null);
    getCityBoundaryMap(country).then(setMap).catch(() => undefined);
  };

  return (
    <Shell title="حدود المدن" subtitle="للإحصاءات والعرض وحدَهما — لا أثرَ لها في الأسعار ولا توزيع الطلبات ولا نطاق الكبتن">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {data === null ? (
        <Spinner className="mx-auto" />
      ) : (
        <div className="mt-12 grid gap-16 lg:grid-cols-2">
          <div className="flex flex-col gap-12">
            {token && data.boundaries.length ? <ZonesCanvas token={token} data={map} picked={picked} onPick={setPicked} /> : null}
            {data.attribution ? <p className="text-10.5 text-muted">{data.attribution}</p> : null}
            <span className="text-12 text-muted">
              <span className="num">{data.boundaries.length}</span> حدّاً · <span className="num">{counted}</span> يُعدّ في الإحصاءات
            </span>
            {data.boundaries.length === 0 ? <p className="text-13 text-muted">لا حدودَ لهذا السوق بعد — الطلباتُ تُعدّ لمدينة الراكب.</p> : null}
            <ul className="flex max-h-[420px] flex-col gap-6 overflow-y-auto">
              {data.boundaries.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(item.id)}
                    aria-pressed={item.id === picked}
                    className={`flex w-full items-center gap-10 rounded-12 border px-12 py-10 text-start text-13 ${item.id === picked ? "border-ink bg-surface-2" : "border-line bg-surface"}`}
                  >
                    <span className="num w-[56px] text-muted">{item.code}</span>
                    <span className="flex-1 text-ink">{item.name_ar}</span>
                    <span className="text-11.5 text-muted">{item.city_name ?? "—"}</span>
                    {item.is_hidden ? <Badge tone="muted">مخفيّ</Badge> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-16">
            {row ? (
              <BoundaryEditor key={row.id} row={row} cities={data.cities} disabled={!isAdmin} onSaved={saved} onError={setError} />
            ) : (
              <p className="text-13 text-muted">اختر حدّاً من الخريطة أو القائمة.</p>
            )}
            <NewBoundary country={country} cities={data.cities} disabled={!isAdmin} onSaved={saved} onError={setError} />
          </div>
        </div>
      )}
    </Shell>
  );
}
