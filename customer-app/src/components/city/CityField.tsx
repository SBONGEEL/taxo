/** **مكوّنُ المدينة الواحد** (أمرُ المالك ٢٠٢٦-١٢-٠٧، أعطالُ البند ١٩ — `design/OWNER-2026-12-07-CITY-BUGS.md`).
 *
 * **ملفٌّ واحدٌ منسوخٌ بايتاً في التطبيقين** (`customer-app/tests/city-field.test.ts` يقيس التطابق): سؤالُ المرّة الواحدة، والتسجيل، وإعداداتُ الحساب — كلُّها
 * من هنا، فلا يفترق شكلٌ عن شكل.
 *
 * **ولمَ لا `<select>`**: القائمةُ الأصليّةُ في WebView ترسم نفسَها بألوان النظام لا بألوان التطبيق — فرآها المالكُ على هاتفه **صندوقاً
 * أبيضَ فارغاً بإطارٍ أصفر** لا اسمَ فيه ولا قائمة (نصٌّ فاتحٌ على أبيض). فالحقلُ زرٌّ برموز الهوية، والقائمةُ صفحةٌ كاملةٌ فوق كلِّ شيء
 * (فوق شريط التنقّل العائم) ببحثٍ ومحافظات.
 *
 * **ولا صندوقَ فارغاً أبداً**: قائمةٌ فارغةٌ من الخادم أو خطأُ تحميلٍ ⇐ رسالةٌ وزرُّ «أعد المحاولة»، **ويُسجَّل في «الأعطال»**. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { citiesOf, locateCity } from "@/api/endpoints";
import type { CatalogCity, CountryCode } from "@/api/types";
import { reportCitiesProblem } from "@/lib/crash-reports";
import { language, tr } from "@/lib/i18n";
import { Icon } from "@/taxo2";

import "./city-field.css";
import { useBackLayer } from "@/lib/back-layers";

export interface CitiesState {
  /** `null` ⇐ تُقرأ بعد */
  cities: CatalogCity[] | null;
  /** `empty` ⇐ الخادمُ أجاب بلا مدن · `error` ⇐ لم يُجب */
  failed: "empty" | "error" | null;
  retry: () => void;
}

export function useCities(country: CountryCode | null | undefined): CitiesState {
  const [cities, setCities] = useState<CatalogCity[] | null>(null);
  const [failed, setFailed] = useState<CitiesState["failed"]>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!country) return;
    let alive = true;
    let again = 0;
    setCities(null);
    setFailed(null);
    // **نداءٌ تعثّر على شبكةٍ ضعيفة يُعاد وحدَه مرّتين** قبل أن يُقال «تعذّر» ويُبلَّغ (أعطالُ ae9911c2، ١/١/٢٠٢٧)
    const load = (waits: number[]): void => {
      citiesOf(country)
        .then((found) => {
          if (!alive) return;
          setCities(found);
          if (found.length === 0) {
            setFailed("empty");
            reportCitiesProblem("empty", country);
          }
        })
        .catch(() => {
          if (!alive) return;
          const [wait, ...rest] = waits;
          if (wait !== undefined) {
            again = window.setTimeout(() => load(rest), wait);
            return;
          }
          setCities([]);
          setFailed("error");
          reportCitiesProblem("error", country);
        });
    };
    load([1500, 5000]);
    return () => {
      alive = false;
      window.clearTimeout(again);
    };
  }, [country, round]);
  const retry = useCallback(() => setRound((n) => n + 1), []);
  return { cities, failed, retry };
}

/** **المدينةُ من موقع الجهاز** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-ب): **بإذن الموقع الممنوح سلفاً وحدَه** — لا سؤالَ إذنٍ جديد (كـ`locatedCountry`)؛
 *  تُقرأ النقطةُ مرّةً وتُرسل لتُقابَل بمدن الدولة **ولا تُحفظ**، والمدينةُ المقترحةُ تملأ الحقلَ الفارغ وحدَه — **فما اختاره المستخدمُ أو حفظه
 *  من قبلُ لا يُمسّ** (أ/٢-هـ)، ويبقى يغيّرها بيده. إذنٌ مرفوضٌ أو موقعٌ لم يأتِ أو مدينةٌ لم تطابق ⇐ لا شيء: يختار بيده.
 *  ويعود `true` ما دام يبحث، فيقول الحقلُ «نحدّد مدينتك…». */
export function useDetectedCity(
  country: CountryCode | null | undefined,
  state: CitiesState,
  empty: boolean,
  fill: (cityId: string) => void,
): boolean {
  const [locating, setLocating] = useState(false);
  const fillRef = useRef(fill);
  fillRef.current = fill;
  const emptyRef = useRef(empty);
  emptyRef.current = empty;
  const tried = useRef(false);
  const ready = Boolean(country && state.cities && state.cities.length > 0);
  useEffect(() => {
    if (!ready || !emptyRef.current || tried.current || !country) return;
    tried.current = true;
    let alive = true;
    void (async () => {
      try {
        const permission = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
        if (permission?.state !== "granted" || !("geolocation" in navigator)) return;
        if (alive) setLocating(true);
        const position = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 }),
        );
        const found = await locateCity(country, position.coords.latitude, position.coords.longitude);
        // **الحقلُ ما زال فارغاً؟** — مستخدمٌ اختار أثناء البحث لا يُغلب
        if (alive && found && emptyRef.current && state.cities?.some((city) => city.id === found.city_id)) fillRef.current(found.city_id);
      } catch {
        // إذنٌ أو موقعٌ أو شبكة ⇐ اختيارٌ يدويّ كما كان
      } finally {
        if (alive) setLocating(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [ready, country, state.cities]);
  return locating;
}

export const cityName = (city: CatalogCity) => (language === "ar" ? city.name_ar : city.name_en || city.name_ar);

/** حرفٌ للبحث بلا تشكيلٍ ولا همزاتٍ ولا تاءٍ مربوطة — «الزرقاء» تُوجد بـ«زرقا» */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[éèêë]/g, "e")
    .trim();
}

/** **رسالةُ القائمة الغائبة** — بدلَ الصندوق الفارغ */
export function CitiesUnavailable({ state }: { state: CitiesState }) {
  return (
    <div className="t2-city-problem" role="alert">
      <p>
        {state.failed === "empty"
          ? tr("لا مدنَ متاحةً لدولتك الآن — أعد المحاولة بعد قليل.")
          : tr("تعذّر تحميل قائمة المدن — تحقّق من الاتصال.")}
      </p>
      <button type="button" className="t2-button secondary" onClick={state.retry}>
        <Icon name="refresh" />
        {tr("أعد المحاولة")}
      </button>
    </div>
  );
}

/** **الحقل**: زرٌّ يعرض المدينةَ المختارة أو «اختر مدينتك»، ويفتح القائمة. */
export function CityField({
  id,
  state,
  value,
  invalid,
  disabled,
  locating,
  onChange,
}: {
  id: string;
  state: CitiesState;
  value: string | null;
  invalid?: boolean;
  disabled?: boolean;
  /** **يبحث عن المدينة من الموقع** — الحقلُ يقول «نحدّد مدينتك…» ويبقى يُفتح باليد */
  locating?: boolean;
  onChange: (cityId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (state.failed) return <CitiesUnavailable state={state} />;
  const chosen = state.cities?.find((city) => city.id === value) ?? null;
  const loading = state.cities === null;
  return (
    <>
      <button
        id={id}
        type="button"
        className={`t2-city-field${invalid ? " error" : ""}`}
        aria-haspopup="dialog"
        aria-invalid={invalid || undefined}
        disabled={disabled || loading}
        onClick={() => setOpen(true)}
      >
        <Icon name="location_city" />
        <span className={chosen ? "t2-city-value" : "t2-city-value placeholder"}>
          {loading ? tr("جارٍ تحميل المدن…") : chosen ? cityName(chosen) : locating ? tr("نحدّد مدينتك من موقعك…") : tr("اختر مدينتك")}
        </span>
        <Icon name="expand_more" />
      </button>
      {open && state.cities ? (
        <CityList
          cities={state.cities}
          value={value}
          onClose={() => setOpen(false)}
          onPick={(cityId) => {
            setOpen(false);
            onChange(cityId);
          }}
        />
      ) : null}
    </>
  );
}

/** **القائمة**: صفحةٌ كاملةٌ فوق كلِّ شيء — بحثٌ ومحافظاتٌ والمختارةُ معلَّمة. **وبطراز اللوحة المعتمدة** (v43، البند ٥ من أمر المالك
 *  ٢٠٢٦-١٢-١٠): رأسٌ برتقاليٌّ بنصٍّ داكنٍ وإغلاقٍ في دائرةٍ فاتحة، وورقةٌ تحته بزاويتين ٣٤ فيها البحثُ حبّةً والمدن — أينما فُتحت. */
function CityList({
  cities,
  value,
  onClose,
  onPick,
}: {
  cities: CatalogCity[];
  value: string | null;
  onClose: () => void;
  onPick: (cityId: string) => void;
}) {
  useBackLayer(true, onClose);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const groups = useMemo(() => {
    const needle = fold(query);
    const found = needle
      ? cities.filter((city) => [city.name_ar, city.name_en ?? "", city.governorate].some((text) => fold(text).includes(needle)))
      : cities;
    const map = new Map<string, CatalogCity[]>();
    for (const city of found) map.set(city.governorate, [...(map.get(city.governorate) ?? []), city]);
    return [...map.entries()];
  }, [cities, query]);
  // **محافظةٌ مدينتُها واحدةٌ باسمها** (ليبيا والجزائر) ⇐ قائمةٌ بلا عناوينَ تكرّر الاسم
  const flat = groups.every(([gov, rows]) => rows.length === 1 && rows[0].name_ar === gov);
  return (
    <div className="t2 t2-city-sheet t2-city-v43" role="dialog" aria-modal="true" aria-label={tr("اختر مدينتك")}>
      <div className="t2-ico-head t2-city-headico" aria-hidden="true" />
      <div className="t2-city-head">
        <button type="button" className="t2-city-close" aria-label={tr("إغلاق")} onClick={onClose}>
          <Icon name="close" />
        </button>
        <h2>{tr("اختر مدينتك")}</h2>
      </div>
      <div className="t2-city-paper">
      <label className="t2-city-search">
        <Icon name="search" />
        <input
          type="search"
          value={query}
          placeholder={tr("ابحث عن مدينتك")}
          aria-label={tr("ابحث عن مدينتك")}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="t2-city-rows">
        {groups.length === 0 ? <p className="t2-city-none">{tr("لا مدينةَ بهذا الاسم")}</p> : null}
        {groups.map(([gov, rows]) => (
          <section key={gov}>
            {flat ? null : <h3>{gov}</h3>}
            {rows.map((city) => (
              <button
                key={city.id}
                type="button"
                className={city.id === value ? "t2-city-row on" : "t2-city-row"}
                aria-pressed={city.id === value}
                onClick={() => onPick(city.id)}
              >
                <span>{cityName(city)}</span>
                {city.id === value ? <Icon name="check" /> : null}
              </button>
            ))}
          </section>
        ))}
      </div>
      </div>
    </div>
  );
}

/** **المدينةُ في إعدادات الحساب** — تعرض الحاليّة، وتُغيَّر من قائمة دولته، وتُحفظ في الخادم وتقول «حُفظت». */
export function CitySetting({
  country,
  current,
  save,
}: {
  country: CountryCode;
  current: string | null | undefined;
  save: (cityId: string) => Promise<void>;
}) {
  const state = useCities(country);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function pick(cityId: string) {
    if (cityId === current) return;
    setBusy(true);
    setNote(null);
    try {
      await save(cityId);
      setNote({ ok: true, text: tr("حُفظت المدينة") });
    } catch {
      setNote({ ok: false, text: tr("تعذّر الحفظ — أعد المحاولة") });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="t2-city-setting">
      <label htmlFor="account-city">{tr("المدينة")}</label>
      <CityField id="account-city" state={state} value={current ?? null} disabled={busy} onChange={(cityId) => void pick(cityId)} />
      {note ? (
        <p className={note.ok ? "t2-city-note ok" : "t2-city-note"} role="status">
          {note.text}
        </p>
      ) : null}
    </div>
  );
}
