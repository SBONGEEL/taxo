/** **المدينةُ في ملفِّ المستخدم** (أمرُ المالك ٢٠٢٦-١٢-٠٧، أعطالُ البند ١٩، ٦) — عرضٌ وتعديلٌ من قائمة دولته وحدَها، **مدقَّقٌ في الخادم**
 *  بالقديم والجديد. الراكبُ مدينةُ سكنه (`users.city_id`، §١٣١)، والكبتنُ مدينةُ عمله (`drivers.city_id`، §١٢٤) — بابان لأنهما حقلان. */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { listAdminCities, setDriverCity, setUserCity } from "@/api/endpoints";
import type { AdminCity, CountryCode } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";

export function CityEditor({
  scope,
  id,
  country,
  current,
  canEdit,
  onSaved,
}: {
  scope: "rider" | "driver";
  /** معرّفُ الحساب للراكب، ومعرّفُ الكبتن للكبتن */
  id: string;
  country: CountryCode;
  current: string | null | undefined;
  canEdit: boolean;
  onSaved?: (cityId: string) => void;
}) {
  const [cities, setCities] = useState<AdminCity[] | null>(null);
  const [value, setValue] = useState(current ?? "");
  const [saved, setSaved] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listAdminCities(country)
      .then((rows) => alive && setCities(rows.filter((row) => row.active)))
      .catch(() => alive && setError("تعذّر قراءة قائمة المدن"));
    return () => {
      alive = false;
    };
  }, [country]);

  const name = (cityId: string) => cities?.find((row) => row.id === cityId)?.name_ar ?? null;

  async function save() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      if (scope === "rider") await setUserCity(id, value);
      else await setDriverCity(id, value);
      setSaved(value);
      setDone(`حُفظت المدينة: ${name(value) ?? ""}`);
      onSaved?.(value);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-12">
      <h3 className="ad-dh">{scope === "rider" ? "مدينةُ السكن" : "مدينةُ العمل"}</h3>
      <p className="text-13">{saved ? (name(saved) ?? "…") : "لم تُحدَّد بعد"}</p>
      {canEdit && cities ? (
        <div className="mt-8 flex flex-wrap items-end gap-8">
          <Select label="غيّر المدينة" value={value} onChange={(event) => setValue(event.target.value)}>
            <option value="" disabled>
              اختر مدينة
            </option>
            {cities.map((row) => (
              <option key={row.id} value={row.id}>
                {row.governorate === row.name_ar ? row.name_ar : `${row.governorate} — ${row.name_ar}`}
              </option>
            ))}
          </Select>
          <Button variant="secondary" disabled={busy || !value || value === saved} onClick={() => void save()}>
            حفظ المدينة
          </Button>
        </div>
      ) : null}
      <ErrorNote message={error} />
      <SuccessNote message={done} />
    </section>
  );
}
