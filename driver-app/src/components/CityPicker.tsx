/** **مدينةُ الكابتن** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤) — قائمةٌ منسدلةٌ بمدن دولته، **مجمَّعةً بمحافظاتها** حيث للدولة
 *  محافظات (الأردن). والقائمةُ من الخلفية يديرها المشرف. وتُستعمل في التسجيل، وفي سؤال المرّة الواحدة لمن سُجّل قبلها. */
import { useEffect, useState } from "react";

import { citiesOf } from "@/api/endpoints";
import type { CatalogCity, CountryCode } from "@/api/types";
import { language, tr } from "@/lib/i18n";

/** `null` ⇐ تُقرأ بعد؛ `[]` ⇐ لا قائمةَ (خادمٌ أقدمُ أو شبكة) — **فلا يُشترط ما لا يُعرض**. */
export function useCities(country: CountryCode | null | undefined): CatalogCity[] | null {
  const [rows, setRows] = useState<CatalogCity[] | null>(null);
  useEffect(() => {
    if (!country) return;
    let alive = true;
    setRows(null);
    citiesOf(country)
      .then((found) => alive && setRows(found))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [country]);
  return rows;
}

const nameOf = (city: CatalogCity) => (language === "fr" ? city.name_en ?? city.name_ar : city.name_ar);

export function CityPicker({
  id,
  cities,
  value,
  invalid,
  onChange,
}: {
  id: string;
  cities: CatalogCity[];
  value: string;
  invalid?: boolean;
  onChange: (cityId: string) => void;
}) {
  const groups = new Map<string, CatalogCity[]>();
  for (const city of cities) groups.set(city.governorate, [...(groups.get(city.governorate) ?? []), city]);
  // **محافظةٌ مدينتُها واحدةٌ باسمها** (ليبيا والجزائر) ⇐ قائمةٌ مسطّحةٌ بلا عناوينَ تكرّر الاسم
  const flat = [...groups.entries()].every(([gov, rows]) => rows.length === 1 && rows[0].name_ar === gov);
  return (
    <div className={invalid ? "t2-auth-field error" : "t2-auth-field"}>
      <select
        id={id}
        name="city"
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" disabled>
          {tr("اختر مدينتك")}
        </option>
        {flat
          ? cities.map((city) => (
              <option key={city.id} value={city.id}>
                {nameOf(city)}
              </option>
            ))
          : [...groups.entries()].map(([gov, rows]) => (
              <optgroup key={gov} label={gov}>
                {rows.map((city) => (
                  <option key={city.id} value={city.id}>
                    {nameOf(city)}
                  </option>
                ))}
              </optgroup>
            ))}
      </select>
    </div>
  );
}
