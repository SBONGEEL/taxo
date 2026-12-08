/** **«التسعير الإضافيّ وجداول المدن»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الرابع — SPEC §١٤٥).
 *
 * ليليٌّ لكلِّ دولةٍ ومدينة، وذروةٌ آليّةٌ لكلِّ مدينة (من الطلب على الكباتن الأحرار، وساعاتٌ ثابتةٌ اختياريّة، بسقفٍ وخطوة)، وطقسٌ آليٌّ أو يدويٌّ
 * لكلِّ مدينة، وجدولُ أسعارٍ كاملٌ لكلِّ مدينةٍ يرجع إلى الدولة. **كلُّ مفتاحٍ مطفأٌ وكلُّ قيمةٍ فارغة حتى يضبطها المالك** — والقراءةُ والمعاينةُ
 * للموظّفين، **والكتابةُ للمالك وحده** ومدقَّقة. **ولا حسابَ هنا**: الأرقامُ من الخلفية، والمعاينةُ معادلةُ الطلب نفسُها هناك.
 */
import { useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import {
  getSurcharges,
  listPricing,
  previewSurcharge,
  saveCityGeo,
  saveCityPrices,
  saveCitySurcharge,
  saveCountrySurcharge,
  setCityWeather,
} from "@/api/endpoints";
import type { CitySurcharge, PricingRule, SurchargePreview, SurchargeRule, Surcharges } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Field, Select, Switch } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { day } from "@/lib/format";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";

const KIND_LABEL: Record<string, string> = {
  base: "الأجرة الأساسية",
  distance: "المسافة",
  time: "الوقت",
  stops: "المحطات",
  minimum: "تكملة الحدّ الأدنى",
  night: "تسعيرة ليلية",
  peak: "وقت ذروة",
  weather: "طقس",
  night_rate: "تسعيرة ليلية",
  peak_rate: "وقت ذروة",
  weather_rate: "طقس",
};

const num = (value: string) => value.replace(/[^0-9.]/g, "");
const opt = (value: string) => (value.trim() === "" ? null : value.trim());
const show = (value: string | null | undefined) => (value === null || value === undefined ? "" : String(value));
const pct = (value: string | null | undefined) => (value ? `${digits(value)}٪` : "—");
const hhmm = (value: string | null | undefined) => (value ? value.slice(0, 5) : "");

function useFail() {
  const [error, setError] = useState<string | null>(null);
  const fail = (caught: unknown) => setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
  return { error, setError, fail };
}

export function SurchargesScreen() {
  const { country } = useCountry();
  const { user } = useSession();
  const isOwner = Boolean(user?.roles?.includes("owner"));
  const [data, setData] = useState<Surcharges | null>(null);
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [cityId, setCityId] = useState<string>("");
  const [done, setDone] = useState<string | null>(null);
  const { error, setError, fail } = useFail();

  useEffect(() => {
    setData(null);
    getSurcharges(country).then(setData).catch(fail);
    listPricing(country).then(setRules).catch(() => setRules([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country]);

  const city = data?.cities.find((row) => row.city_id === cityId) ?? null;
  const saved = (next: Surcharges, message: string) => {
    setData(next);
    setError(null);
    setDone(message);
  };

  return (
    <Shell title="التسعير الإضافيّ وجداول المدن" subtitle="ليليّ · ذروة · طقس · أسعارُ كلِّ مدينة — كلُّها مطفأةٌ حتى يضبطها المالك ويشعلها">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {!isOwner ? <p className="ad-box-hint">القراءةُ والمعاينةُ لك، **والضبطُ والإشعالُ للمالك وحده**.</p> : null}
      {data === null ? (
        <Spinner />
      ) : (
        <>
          <CountryCard key={`c-${country}`} data={data} isOwner={isOwner} onSaved={saved} onError={fail} />
          <LiveCard data={data} />
          <section className="card mt-16 p-16">
            <h3 className="ad-dh">المدن</h3>
            <Select label="المدينة" value={cityId} onChange={(event) => setCityId(event.target.value)}>
              <option value="">اختر مدينة</option>
              {data.cities.map((row) => (
                <option key={row.city_id} value={row.city_id}>
                  {row.name_ar}
                  {row.center_lat === null ? " — بلا مركز" : ""}
                </option>
              ))}
            </Select>
            {city ? (
              <CityCard key={city.city_id} city={city} rules={rules} isOwner={isOwner} onSaved={saved} onError={fail} />
            ) : null}
          </section>
          <PreviewCard country={country} cities={data.cities} rules={rules} />
        </>
      )}
    </Shell>
  );
}

function CountryCard({
  data,
  isOwner,
  onSaved,
  onError,
}: {
  data: Surcharges;
  isOwner: boolean;
  onSaved: (next: Surcharges, message: string) => void;
  onError: (caught: unknown) => void;
}) {
  const row: SurchargeRule | null = data.country;
  const [night, setNight] = useState(row?.night_enabled ?? false);
  const [peak, setPeak] = useState(row?.peak_enabled ?? false);
  const [weather, setWeather] = useState(row?.weather_enabled ?? false);
  const [start, setStart] = useState(hhmm(row?.night_start));
  const [end, setEnd] = useState(hhmm(row?.night_end));
  const [percent, setPercent] = useState(show(row?.night_percent));
  const [mode, setMode] = useState(row?.combine_mode ?? "single");
  const [cap, setCap] = useState(show(row?.combined_cap_percent));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const next = await saveCountrySurcharge(data.country_code, {
        night_enabled: night,
        peak_enabled: peak,
        weather_enabled: weather,
        night_start: start ? `${start}:00` : null,
        night_end: end ? `${end}:00` : null,
        night_percent: opt(percent),
        combine_mode: mode,
        combined_cap_percent: opt(cap),
      });
      onSaved(next, "حُفظ إعدادُ الدولة.");
    } catch (caught) {
      onError(caught);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card mt-16 p-16" data-testid="surcharge-country">
      <h3 className="ad-dh">الدولة — المفاتيحُ الرئيسيّة</h3>
      <p className="ad-box-hint">لا يسري ليليٌّ أو ذروةٌ أو طقسٌ في أيِّ مدينةٍ ما لم يُشعَل مفتاحُه هنا. **للطلبات الجديدة وحدها**.</p>
      <div className="ad-sc-switches">
        <label className="ad-sc-switch">
          <Switch checked={night} onChange={setNight} label="التسعيرة الليلية" disabled={!isOwner} />
          <span>تسعيرة ليلية</span>
        </label>
        <label className="ad-sc-switch">
          <Switch checked={peak} onChange={setPeak} label="الذروة الآليّة" disabled={!isOwner} />
          <span>وقت ذروة</span>
        </label>
        <label className="ad-sc-switch">
          <Switch checked={weather} onChange={setWeather} label="تسعيرة الطقس" disabled={!isOwner} />
          <span>طقس</span>
        </label>
      </div>
      <h4 className="ad-sc-sub">الليليُّ الافتراضيُّ للدولة (وللمدينة أن تخالفه)</h4>
      <div className="ad-sc-grid">
        <Field label="من (ساعة)" type="time" value={start} dir="ltr" disabled={!isOwner} onChange={(event) => setStart(event.target.value)} />
        <Field label="إلى" type="time" value={end} dir="ltr" disabled={!isOwner} onChange={(event) => setEnd(event.target.value)} />
        <Field label="النسبة ٪" value={percent} inputMode="decimal" dir="ltr" disabled={!isOwner} onChange={(event) => setPercent(num(event.target.value))} />
      </div>
      <h4 className="ad-sc-sub">الجمعُ والسقف</h4>
      <div className="ad-sc-grid">
        <Select label="إن اجتمع أكثرُ من سبب" value={mode} disabled={!isOwner} onChange={(event) => setMode(event.target.value)}>
          <option value="single">واحدةٌ في كلِّ مرّة (الأعلى)</option>
          <option value="combined">مجمَّعةٌ بسقف</option>
        </Select>
        <Field label="السقفُ المجمَّع ٪ — لا تتجاوزه الأجرة" value={cap} inputMode="decimal" dir="ltr" disabled={!isOwner} onChange={(event) => setCap(num(event.target.value))} />
      </div>
      {isOwner ? (
        <Button className="mt-16" size="sm" disabled={busy} onClick={() => void save()}>
          احفظ إعداد الدولة
        </Button>
      ) : null}
    </section>
  );
}

function LiveCard({ data }: { data: Surcharges }) {
  const names = useMemo(() => new Map(data.cities.map((row) => [row.city_id, row.name_ar])), [data.cities]);
  const active = data.cities.filter((row) => row.live.night || row.live.peak || row.live.weather);
  return (
    <section className="card mt-16 p-16" data-testid="surcharge-live">
      <h3 className="ad-dh">يسري الآن</h3>
      {active.length === 0 ? (
        <p className="ad-box-hint">لا إضافةَ تسري الآن في أيِّ مدينة.</p>
      ) : (
        <ul className="ad-sc-live">
          {active.map((row) => (
            <li key={row.city_id}>
              <strong>{row.name_ar}</strong>
              {row.live.night ? <span>ليلية {pct(row.live.night)}</span> : null}
              {row.live.peak ? <span>ذروة {pct(row.live.peak)}</span> : null}
              {row.live.weather ? <span>طقس {pct(row.live.weather)}</span> : null}
            </li>
          ))}
        </ul>
      )}
      <h4 className="ad-sc-sub">متى وأين — آخرُ سبعة أيّام</h4>
      {data.events.length === 0 ? (
        <p className="ad-box-hint">لم تشتغل ذروةٌ ولا طقس.</p>
      ) : (
        <ul className="ad-sc-live">
          {data.events.map((event) => (
            <li key={`${event.city_id}-${event.kind}-${event.started_at}`}>
              <strong>{names.get(event.city_id) ?? "—"}</strong>
              <span>{KIND_LABEL[event.kind] ?? event.kind}</span>
              <span>حتى {pct(event.peak_percent)}</span>
              <span>
                {day(event.started_at)} {new Date(event.started_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                {event.ended_at ? ` ← ${new Date(event.ended_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : " — جارية"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Level = { ratio: string; percent: string };
type Hours = { from: string; to: string; percent: string };

function CityCard({
  city,
  rules,
  isOwner,
  onSaved,
  onError,
}: {
  city: CitySurcharge;
  rules: PricingRule[];
  isOwner: boolean;
  onSaved: (next: Surcharges, message: string) => void;
  onError: (caught: unknown) => void;
}) {
  const row = city.rule;
  const [lat, setLat] = useState(show(city.center_lat));
  const [lng, setLng] = useState(show(city.center_lng));
  const [radius, setRadius] = useState(show(city.radius_km));
  const [night, setNight] = useState(row?.night_enabled ?? false);
  const [start, setStart] = useState(hhmm(row?.night_start));
  const [end, setEnd] = useState(hhmm(row?.night_end));
  const [nightPct, setNightPct] = useState(show(row?.night_percent));
  const [peak, setPeak] = useState(row?.peak_enabled ?? false);
  const [levels, setLevels] = useState<Level[]>(
    (row?.peak_levels ?? []).map((item) => ({ ratio: String(item.ratio ?? ""), percent: String(item.percent ?? "") })),
  );
  const [hours, setHours] = useState<Hours[]>(
    (row?.peak_hours ?? []).map((item) => ({ from: String(item.from ?? ""), to: String(item.to ?? ""), percent: String(item.percent ?? "") })),
  );
  const [peakCap, setPeakCap] = useState(show(row?.peak_cap_percent));
  const [peakStep, setPeakStep] = useState(show(row?.peak_step_percent));
  const [weather, setWeather] = useState(row?.weather_enabled ?? false);
  const [auto, setAuto] = useState(row?.weather_auto ?? false);
  const [rain, setRain] = useState(show(row?.weather_rain_mm));
  const [wind, setWind] = useState(show(row?.weather_wind_kmh));
  const [hot, setHot] = useState(show(row?.weather_temp_high));
  const [cold, setCold] = useState(show(row?.weather_temp_low));
  const [weatherPct, setWeatherPct] = useState(show(row?.weather_percent));
  const [weatherCap, setWeatherCap] = useState(show(row?.weather_cap_percent));
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<Surcharges>, message: string) => {
    setBusy(true);
    try {
      onSaved(await work(), message);
    } catch (caught) {
      onError(caught);
    } finally {
      setBusy(false);
    }
  };

  const saveRules = () =>
    run(
      () =>
        saveCitySurcharge(city.city_id, {
          night_enabled: night,
          night_start: start ? `${start}:00` : null,
          night_end: end ? `${end}:00` : null,
          night_percent: opt(nightPct),
          peak_enabled: peak,
          peak_levels: levels.filter((item) => item.ratio && item.percent).length
            ? levels.filter((item) => item.ratio && item.percent)
            : null,
          peak_hours: hours.filter((item) => item.from && item.to && item.percent).length
            ? hours.filter((item) => item.from && item.to && item.percent)
            : null,
          peak_cap_percent: opt(peakCap),
          peak_step_percent: opt(peakStep),
          weather_enabled: weather,
          weather_auto: auto,
          weather_rain_mm: opt(rain),
          weather_wind_kmh: opt(wind),
          weather_temp_high: opt(hot),
          weather_temp_low: opt(cold),
          weather_percent: opt(weatherPct),
          weather_cap_percent: opt(weatherCap),
        }),
      `حُفظ تسعيرُ ${city.name_ar} الإضافيّ.`,
    );

  return (
    <div className="ad-sc-city" data-testid="surcharge-city">
      <h4 className="ad-sc-sub">مركزُ المدينة ونصفُ قطرها — بهما تُعرف مدينةُ الانطلاق ويُسأل عن طقسها</h4>
      <div className="ad-sc-grid">
        <Field label="خطّ العرض" value={lat} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setLat(event.target.value.replace(/[^0-9.-]/g, ""))} />
        <Field label="خطّ الطول" value={lng} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setLng(event.target.value.replace(/[^0-9.-]/g, ""))} />
        <Field label="نصفُ القطر (كم)" value={radius} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setRadius(num(event.target.value))} />
      </div>
      {isOwner ? (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() =>
            void run(
              () => saveCityGeo(city.city_id, { center_lat: opt(lat), center_lng: opt(lng), radius_km: opt(radius) }),
              `حُفظ مركزُ ${city.name_ar}.`,
            )
          }
        >
          احفظ المركز
        </Button>
      ) : null}

      <h4 className="ad-sc-sub">ليليُّ المدينة (يخالف الدولة)</h4>
      <div className="ad-sc-grid">
        <label className="ad-sc-switch">
          <Switch checked={night} onChange={setNight} label="ليليُّ المدينة" disabled={!isOwner} />
          <span>خاصٌّ بالمدينة</span>
        </label>
        <Field label="من" type="time" value={start} dir="ltr" disabled={!isOwner} onChange={(event) => setStart(event.target.value)} />
        <Field label="إلى" type="time" value={end} dir="ltr" disabled={!isOwner} onChange={(event) => setEnd(event.target.value)} />
        <Field label="النسبة ٪" value={nightPct} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setNightPct(num(event.target.value))} />
      </div>

      <h4 className="ad-sc-sub">الذروةُ الآليّة</h4>
      <label className="ad-sc-switch">
        <Switch checked={peak} onChange={setPeak} label="ذروةُ المدينة" disabled={!isOwner} />
        <span>مشتعلةٌ في المدينة</span>
      </label>
      <p className="ad-box-hint">المستوى: الطلباتُ في ربع ساعةٍ على الكباتن الأحرار في الدائرة. يُؤخذ أعلى مستوىً بلغته، أو ساعةُ ذروةٍ ثابتة — أيُّهما أعلى، ثمّ السقف.</p>
      {levels.map((item, index) => (
        <div className="ad-sc-grid" key={`l-${index}`}>
          <Field label="من نسبة طلبٍ (مثلاً 1.5)" value={item.ratio} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setLevels(levels.map((row2, i) => (i === index ? { ...row2, ratio: num(event.target.value) } : row2)))} />
          <Field label="الزيادة ٪" value={item.percent} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setLevels(levels.map((row2, i) => (i === index ? { ...row2, percent: num(event.target.value) } : row2)))} />
          {isOwner ? (
            <Button size="sm" variant="ghost" onClick={() => setLevels(levels.filter((_, i) => i !== index))}>
              احذف المستوى
            </Button>
          ) : null}
        </div>
      ))}
      {hours.map((item, index) => (
        <div className="ad-sc-grid" key={`h-${index}`}>
          <Field label="ساعة ذروة من" type="time" value={item.from} dir="ltr" disabled={!isOwner} onChange={(event) => setHours(hours.map((row2, i) => (i === index ? { ...row2, from: event.target.value } : row2)))} />
          <Field label="إلى" type="time" value={item.to} dir="ltr" disabled={!isOwner} onChange={(event) => setHours(hours.map((row2, i) => (i === index ? { ...row2, to: event.target.value } : row2)))} />
          <Field label="الزيادة ٪" value={item.percent} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setHours(hours.map((row2, i) => (i === index ? { ...row2, percent: num(event.target.value) } : row2)))} />
          {isOwner ? (
            <Button size="sm" variant="ghost" onClick={() => setHours(hours.filter((_, i) => i !== index))}>
              احذف الساعة
            </Button>
          ) : null}
        </div>
      ))}
      {isOwner ? (
        <div className="ad-sc-row">
          <Button size="sm" variant="ghost" onClick={() => setLevels([...levels, { ratio: "", percent: "" }])}>
            + مستوى
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setHours([...hours, { from: "", to: "", percent: "" }])}>
            + ساعة ذروة ثابتة
          </Button>
        </div>
      ) : null}
      <div className="ad-sc-grid">
        <Field label="السقفُ الصلب ٪" value={peakCap} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setPeakCap(num(event.target.value))} />
        <Field label="أقصى تغيّرٍ في الدقيقة ٪ (صعوداً ونزولاً)" value={peakStep} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setPeakStep(num(event.target.value))} />
      </div>

      <h4 className="ad-sc-sub">الطقس</h4>
      <div className="ad-sc-switches">
        <label className="ad-sc-switch">
          <Switch checked={weather} onChange={setWeather} label="طقسُ المدينة" disabled={!isOwner} />
          <span>مشتعلٌ في المدينة</span>
        </label>
        <label className="ad-sc-switch">
          <Switch checked={auto} onChange={setAuto} label="الطقسُ الآليّ" disabled={!isOwner} />
          <span>آليٌّ من Open-Meteo كلَّ ربع ساعة</span>
        </label>
      </div>
      <div className="ad-sc-grid">
        <Field label="مطرٌ من (مم)" value={rain} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setRain(num(event.target.value))} />
        <Field label="ريحٌ من (كم/س)" value={wind} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setWind(num(event.target.value))} />
        <Field label="حرارةٌ من (°م)" value={hot} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setHot(event.target.value.replace(/[^0-9.-]/g, ""))} />
        <Field label="بردٌ حتى (°م)" value={cold} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setCold(event.target.value.replace(/[^0-9.-]/g, ""))} />
        <Field label="النسبة ٪" value={weatherPct} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setWeatherPct(num(event.target.value))} />
        <Field label="سقفُ الطقس ٪" value={weatherCap} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setWeatherCap(num(event.target.value))} />
      </div>
      {isOwner ? (
        <div className="ad-sc-row">
          <Button size="sm" disabled={busy} onClick={() => void saveRules()}>
            احفظ تسعيرَ المدينة الإضافيّ
          </Button>
          <Button
            size="sm"
            variant={row?.weather_manual ? "danger" : "secondary"}
            disabled={busy}
            onClick={() =>
              void run(
                () => setCityWeather(city.city_id, !(row?.weather_manual ?? false)),
                row?.weather_manual ? "أُطفئ الطقسُ اليدويّ." : "أُشعل الطقسُ اليدويّ.",
              )
            }
          >
            {row?.weather_manual ? "أطفئ الطقس اليدويّ" : "أشعل الطقس يدويّاً الآن"}
          </Button>
        </div>
      ) : null}

      <h4 className="ad-sc-sub">جدولُ أسعار المدينة — وما لم يُفعَّل يرجع إلى تسعيرة الدولة</h4>
      {rules.map((rule) => (
        <CityPriceRow
          key={rule.vehicle_category}
          cityId={city.city_id}
          rule={rule}
          row={city.prices.find((price) => price.vehicle_category === rule.vehicle_category) ?? null}
          isOwner={isOwner}
          onSaved={onSaved}
          onError={onError}
        />
      ))}
    </div>
  );
}

function CityPriceRow({
  cityId,
  rule,
  row,
  isOwner,
  onSaved,
  onError,
}: {
  cityId: string;
  rule: PricingRule;
  row: CitySurcharge["prices"][number] | null;
  isOwner: boolean;
  onSaved: (next: Surcharges, message: string) => void;
  onError: (caught: unknown) => void;
}) {
  const [base, setBase] = useState(row?.base_fare ?? "");
  const [km, setKm] = useState(row?.price_per_km ?? "");
  const [min, setMin] = useState(row?.price_per_min ?? "");
  const [minimum, setMinimum] = useState(row?.minimum_fare ?? "");
  const [enabled, setEnabled] = useState(row?.enabled ?? false);
  const [busy, setBusy] = useState(false);
  const ready = Boolean(base && km && min && minimum);
  const save = async () => {
    setBusy(true);
    try {
      const next = await saveCityPrices(cityId, rule.vehicle_category, {
        base_fare: base,
        price_per_km: km,
        price_per_min: min,
        minimum_fare: minimum,
        enabled,
      });
      onSaved(next, "حُفظ جدولُ المدينة.");
    } catch (caught) {
      onError(caught);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ad-sc-price" data-testid="city-price-row">
      <strong>{rule.vehicle_category}</strong>
      <span className="ad-mk-sub">
        الدولة: {digits(rule.base_fare)} · {digits(rule.price_per_km)}/كم · {digits(rule.price_per_min)}/د · أدنى {digits(rule.minimum_fare)}
      </span>
      <div className="ad-sc-grid">
        <Field label="الأساسيّة" value={base} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setBase(num(event.target.value))} />
        <Field label="لكلِّ كم" value={km} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setKm(num(event.target.value))} />
        <Field label="لكلِّ دقيقة" value={min} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setMin(num(event.target.value))} />
        <Field label="الحدُّ الأدنى" value={minimum} dir="ltr" inputMode="decimal" disabled={!isOwner} onChange={(event) => setMinimum(num(event.target.value))} />
      </div>
      <div className="ad-sc-row">
        <label className="ad-sc-switch">
          <Switch checked={enabled} onChange={setEnabled} label="تفعيل جدول المدينة" disabled={!isOwner} />
          <span>{enabled ? "يحكم المدينة" : "مطفأ — الدولةُ تحكم"}</span>
        </label>
        {isOwner ? (
          <Button size="sm" variant="secondary" disabled={busy || !ready} onClick={() => void save()}>
            احفظ
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function PreviewCard({ country, cities, rules }: { country: Surcharges["country_code"]; cities: CitySurcharge[]; rules: PricingRule[] }) {
  const [cityId, setCityId] = useState("");
  const [category, setCategory] = useState("");
  const [km, setKm] = useState("10");
  const [minutes, setMinutes] = useState("20");
  const [night, setNight] = useState("");
  const [peak, setPeak] = useState("");
  const [weather, setWeather] = useState("");
  const [result, setResult] = useState<SurchargePreview | null>(null);
  const { error, fail, setError } = useFail();
  const chosen = category || rules[0]?.vehicle_category || "";
  const run = async () => {
    setError(null);
    try {
      setResult(
        await previewSurcharge({
          country_code: country,
          city_id: cityId || null,
          vehicle_category: chosen,
          distance_km: km,
          duration_min: minutes,
          night_percent: opt(night),
          peak_percent: opt(peak),
          weather_percent: opt(weather),
        }),
      );
    } catch (caught) {
      fail(caught);
    }
  };
  return (
    <section className="card mt-16 p-16" data-testid="surcharge-preview">
      <h3 className="ad-dh">حاسبةُ المعاينة</h3>
      <p className="ad-box-hint">المعادلةُ نفسُها التي يُسعَّر بها الطلب. النسبُ هنا تجربةٌ لا تُحفظ — وفارغةً تأخذ ما يسري الآن.</p>
      <div className="ad-sc-grid">
        <Select label="المدينة" value={cityId} onChange={(event) => setCityId(event.target.value)}>
          <option value="">بلا مدينة (الدولة)</option>
          {cities.map((row) => (
            <option key={row.city_id} value={row.city_id}>
              {row.name_ar}
            </option>
          ))}
        </Select>
        <Select label="الفئة" value={chosen} onChange={(event) => setCategory(event.target.value)}>
          {rules.map((rule) => (
            <option key={rule.vehicle_category} value={rule.vehicle_category}>
              {rule.vehicle_category}
            </option>
          ))}
        </Select>
        <Field label="المسافة (كم)" value={km} dir="ltr" inputMode="decimal" onChange={(event) => setKm(num(event.target.value))} />
        <Field label="الزمن (د)" value={minutes} dir="ltr" inputMode="decimal" onChange={(event) => setMinutes(num(event.target.value))} />
        <Field label="ليلية ٪ (تجربة)" value={night} dir="ltr" inputMode="decimal" onChange={(event) => setNight(num(event.target.value))} />
        <Field label="ذروة ٪ (تجربة)" value={peak} dir="ltr" inputMode="decimal" onChange={(event) => setPeak(num(event.target.value))} />
        <Field label="طقس ٪ (تجربة)" value={weather} dir="ltr" inputMode="decimal" onChange={(event) => setWeather(num(event.target.value))} />
      </div>
      <Button className="mt-16" size="sm" disabled={!chosen || !km || !minutes} onClick={() => void run()}>
        احسب
      </Button>
      <ErrorNote message={error} />
      {result ? (
        <div className="ad-sc-result" data-testid="surcharge-preview-result">
          <ul>
            {result.lines.map((line, index) => (
              <li key={`${line.kind}-${index}`}>
                <span>{KIND_LABEL[line.kind] ?? line.kind}</span>
                <span dir="ltr">{digits(line.amount)}</span>
              </li>
            ))}
          </ul>
          <p>
            <strong>الأجرة: {digits(result.fare)}</strong> · ما يدفعه الراكبُ مقرَّباً: {digits(result.rounded_fare)}
          </p>
          <p>
            صافي الكبتن التقديريّ: {digits(result.captain_net)} (عمولةُ السوق {digits(result.commission_percent)}٪)
            {result.city_table ? " · بجدول المدينة" : " · بتسعيرة الدولة"}
          </p>
        </div>
      ) : null}
    </section>
  );
}
