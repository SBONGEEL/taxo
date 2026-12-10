/** «المدن وقائمة السيارات» (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).
 *
 * - **المدن** لكلِّ دولةٍ (تتبع مبدّلَ الدولة): يختار الكابتنُ مدينتَه منها في التسجيل. تُضاف وتُعدَّل وتُخفى، **ولا تُحذف مدينةٌ عليها
 *   كباتن** (يقولها الخادم) — والعددُ جوارها عددٌ لا أسماء.
 * - **الشركاتُ والطُّرز**: اقتراحٌ في التسجيل. **ما أضافه الكباتنُ بعد فحص التكرار يُعلَّم «أضافه كابتن»** فيُراجَع ويُصحَّح أو يُحذف.
 *   وحذفُ اسمٍ من القائمة لا يمسّ مركبةً: المركبةُ تحفظ اسمَها نصّاً.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import {
  addAdminCity,
  addAdminMake,
  addAdminModel,
  deleteAdminCity,
  deleteAdminMake,
  deleteAdminModel,
  editAdminCity,
  editAdminMake,
  editAdminModel,
  adminCitiesSummary,
  listAdminCities,
  listAdminVehicles,
} from "@/api/endpoints";
import type { AdminCity, AdminCitySummary, AdminVehicleMake, AdminVehicleModel } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { Field, Select } from "@/components/ui/Field";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";

const SOURCE: Record<string, string> = { seed: "القائمة الأصلية", captain: "أضافه كابتن", admin: "أضافه مشرف" };

function message(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : "تعذّر الاتصال بالخادم";
}

export function CatalogScreen() {
  const [tab, setTab] = useState<"cities" | "vehicles">("cities");
  return (
    <Shell title="المدن وقائمة السيارات" subtitle="ما يختاره الكابتن في التسجيل — مدنُ كلِّ دولة، وشركاتُ السيارات وطُرزُها">
      <div className="mb-12 flex gap-8" role="tablist">
        <Button type="button" variant={tab === "cities" ? "primary" : "secondary"} onClick={() => setTab("cities")}>
          المدن
        </Button>
        <Button type="button" variant={tab === "vehicles" ? "primary" : "secondary"} onClick={() => setTab("vehicles")}>
          الشركات والطُّرز
        </Button>
      </div>
      {tab === "cities" ? <Cities /> : <Vehicles />}
    </Shell>
  );
}

function Cities() {
  const { country } = useCountry();
  const [rows, setRows] = useState<AdminCity[] | null>(null);
  // **المستخدمون حسب المدينة** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-د) — المدينةُ للإحصاء والحملات لا لنطاق العمل
  const [summary, setSummary] = useState<AdminCitySummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [gov, setGov] = useState("");
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await listAdminCities(country));
      adminCitiesSummary(country).then(setSummary).catch(() => setSummary(null));
    } catch (caught) {
      setError(message(caught));
      setRows([]);
    }
  }, [country]);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
      setDone(ok);
      await load();
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  }

  const governorates = useMemo(() => [...new Set((rows ?? []).map((r) => r.governorate))], [rows]);

  return (
    <section>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <form
        className="ad-card mb-12 flex flex-wrap items-end gap-12 p-12"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || !(gov.trim() || name.trim())) return;
          void run(
            () => addAdminCity({ country_code: country, governorate: gov.trim() || name.trim(), name_ar: name.trim(), name_en: nameEn.trim() || null }),
            `أُضيفت «${name.trim()}»`,
          ).then(() => {
            setName("");
            setNameEn("");
          });
        }}
      >
        <div className="w-full max-w-[220px]">
          <Field label="المحافظة" name="city_gov" list="city-govs" value={gov} onChange={(e) => setGov(e.target.value)} />
          <datalist id="city-govs">
            {governorates.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
        <div className="w-full max-w-[220px]">
          <Field label="المدينة بالعربيّة" name="city_name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="w-full max-w-[220px]">
          <Field label="بالفرنسيّة/الإنجليزيّة (اختياري)" name="city_name_en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy || !name.trim()}>
          إضافة مدينة
        </Button>
      </form>

      {summary ? (
        <dl className="ad-cap-reminder-stats mb-12" data-testid="city-summary">
          <div>
            <dt>ركّابٌ اختاروا مدينة</dt>
            <dd>{digits(String(summary.riders_with_city))}</dd>
          </div>
          <div>
            <dt>ركّابٌ بلا مدينة بعد</dt>
            <dd>{digits(String(summary.riders_without_city))}</dd>
          </div>
          <div>
            <dt>كباتنُ اختاروا مدينة</dt>
            <dd>{digits(String(summary.captains_with_city))}</dd>
          </div>
          <div>
            <dt>كباتنُ بلا مدينة بعد</dt>
            <dd>{digits(String(summary.captains_without_city))}</dd>
          </div>
        </dl>
      ) : null}
      <p className="ad-tone-muted mb-8">
        {rows === null
          ? "…"
          : `${digits(String(rows.length))} مدينة — للإحصاء واستهداف الإشعارات والحملات، لا لنطاق العمل. والمخفيّةُ لا تُعرض للاختيار ويبقى من اختارها عليها`}
      </p>
      <div className="ad-card divide-y">
        {(rows ?? []).map((city) => (
          <div key={city.id} className="ad-cat-city flex flex-wrap items-center gap-10 px-12 py-8">
            <span className="ad-cat-city-info">
              <span className="min-w-[140px] font-semibold">{city.name_ar}</span>
              <span className="ad-tone-muted min-w-[120px]">{city.governorate}</span>
              <span className="ad-tone-muted min-w-[90px]">{digits(String(city.drivers))} كابتن</span>
              <span className="ad-tone-muted min-w-[90px]">{digits(String(city.riders ?? 0))} راكب</span>
              {!city.active ? <span className="ad-tone-muted">مخفيّة</span> : null}
            </span>
            <span className="ad-cat-city-acts">
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                const next = window.prompt("الاسمُ الجديد بالعربيّة", city.name_ar);
                if (next && next.trim() && next.trim() !== city.name_ar)
                  void run(() => editAdminCity(city.id, { name_ar: next.trim() }), "عُدّل الاسم");
              }}
            >
              تعديل
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void run(() => editAdminCity(city.id, { active: !city.active }), city.active ? "أُخفيت" : "أُظهرت")}
            >
              {city.active ? "إخفاء" : "إظهار"}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={busy || city.drivers > 0 || (city.riders ?? 0) > 0}
              title={city.drivers > 0 || (city.riders ?? 0) > 0 ? "اختارها مستخدمون — أخفِها بدل حذفها" : undefined}
              onClick={() => void run(() => deleteAdminCity(city.id), `حُذفت «${city.name_ar}»`)}
            >
              حذف
            </Button>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Vehicles() {
  const [rows, setRows] = useState<AdminVehicleMake[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<"all" | "captain">("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [makeName, setMakeName] = useState("");
  const [makeEn, setMakeEn] = useState("");
  const [modelName, setModelName] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await listAdminVehicles());
    } catch (caught) {
      setError(message(caught));
      setRows([]);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
      setDone(ok);
      await load();
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  }

  const rename = (row: AdminVehicleModel, save: (body: { name_ar: string; name_en: string | null }) => Promise<unknown>) => {
    const ar = window.prompt("الاسمُ بالعربيّة", row.name_ar);
    if (ar === null || !ar.trim()) return;
    const en = window.prompt("الاسمُ اللاتينيّ (اختياري)", row.name_en ?? "");
    void run(() => save({ name_ar: ar.trim(), name_en: en && en.trim() ? en.trim() : null }), "عُدّل الاسم");
  };

  const needle = query.trim().toLowerCase();
  const shown = (rows ?? []).filter((make) => {
    const byCaptain = make.source === "captain" || make.models.some((m) => m.source === "captain");
    if (filter === "captain" && !byCaptain) return false;
    if (!needle) return true;
    return [make.name_ar, make.name_en ?? "", ...make.models.flatMap((m) => [m.name_ar, m.name_en ?? ""])]
      .some((text) => text.toLowerCase().includes(needle));
  });
  const captainCount = (rows ?? []).reduce(
    (sum, make) => sum + (make.source === "captain" ? 1 : 0) + make.models.filter((m) => m.source === "captain").length,
    0,
  );

  return (
    <section>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <form
        className="ad-card mb-12 flex flex-wrap items-end gap-12 p-12"
        onSubmit={(event) => {
          event.preventDefault();
          if (!makeName.trim()) return;
          void run(() => addAdminMake({ name_ar: makeName.trim(), name_en: makeEn.trim() || null }), `أُضيفت «${makeName.trim()}»`).then(() => {
            setMakeName("");
            setMakeEn("");
          });
        }}
      >
        <div className="w-full max-w-[220px]">
          <Field label="شركةٌ جديدة بالعربيّة" name="make_name" value={makeName} onChange={(e) => setMakeName(e.target.value)} />
        </div>
        <div className="w-full max-w-[220px]">
          <Field label="باللاتينيّة (اختياري)" name="make_name_en" dir="ltr" value={makeEn} onChange={(e) => setMakeEn(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy || !makeName.trim()}>
          إضافة شركة
        </Button>
      </form>

      <div className="mb-12 flex flex-wrap items-end gap-12">
        <div className="w-full max-w-[260px]">
          <Field label="ابحث" name="vehicle_search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="w-full max-w-[260px]">
          <Select label="العرض" name="vehicle_filter" value={filter} onChange={(e) => setFilter(e.target.value as "all" | "captain")}>
            <option value="all">الكلّ</option>
            <option value="captain">ما أضافه الكباتن ({digits(String(captainCount))})</option>
          </Select>
        </div>
      </div>

      <div className="ad-card divide-y">
        {shown.map((make) => (
          <div key={make.id} className="px-12 py-8">
            <div className="flex flex-wrap items-center gap-10">
              <button type="button" className="min-w-[180px] text-start font-semibold" onClick={() => setOpen(open === make.id ? null : make.id)}>
                {make.name_ar}
                {make.name_en ? <span className="ad-tone-muted"> · {make.name_en}</span> : null}
              </button>
              <span className="ad-tone-muted">{digits(String(make.models.length))} طراز</span>
              <span className="ad-tone-muted">{SOURCE[make.source] ?? make.source}</span>
              {!make.active ? <span className="ad-tone-muted">مخفيّة</span> : null}
              <span className="flex-1" />
              <Button type="button" variant="ghost" disabled={busy} onClick={() => rename(make, (body) => editAdminMake(make.id, body))}>
                تعديل
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void run(() => editAdminMake(make.id, { active: !make.active }), make.active ? "أُخفيت" : "أُظهرت")}
              >
                {make.active ? "إخفاء" : "إظهار"}
              </Button>
              <Button type="button" variant="danger" disabled={busy} onClick={() => void run(() => deleteAdminMake(make.id), `حُذفت «${make.name_ar}» وطُرزُها من القائمة`)}>
                حذف
              </Button>
            </div>
            {open === make.id ? (
              <div className="mt-8 ps-16">
                {make.models.map((model) => (
                  <div key={model.id} className="flex flex-wrap items-center gap-10 py-4">
                    <span className="min-w-[160px]">
                      {model.name_ar}
                      {model.name_en && model.name_en !== model.name_ar ? <span className="ad-tone-muted"> · {model.name_en}</span> : null}
                    </span>
                    <span className="ad-tone-muted">{SOURCE[model.source] ?? model.source}</span>
                    {!model.active ? <span className="ad-tone-muted">مخفيّ</span> : null}
                    <span className="flex-1" />
                    <Button type="button" variant="ghost" disabled={busy} onClick={() => rename(model, (body) => editAdminModel(model.id, body))}>
                      تعديل
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void run(() => editAdminModel(model.id, { active: !model.active }), model.active ? "أُخفي" : "أُظهر")}
                    >
                      {model.active ? "إخفاء" : "إظهار"}
                    </Button>
                    <Button type="button" variant="danger" disabled={busy} onClick={() => void run(() => deleteAdminModel(model.id), `حُذف «${model.name_ar}»`)}>
                      حذف
                    </Button>
                  </div>
                ))}
                <form
                  className="mt-6 flex flex-wrap items-end gap-10"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!modelName.trim()) return;
                    void run(() => addAdminModel(make.id, { name_ar: modelName.trim() }), `أُضيف «${modelName.trim()}»`).then(() => setModelName(""));
                  }}
                >
                  <div className="w-full max-w-[220px]">
                    <Field label="طرازٌ جديد" name="model_name" value={modelName} onChange={(e) => setModelName(e.target.value)} />
                  </div>
                  <Button type="submit" variant="secondary" disabled={busy || !modelName.trim()}>
                    إضافة طراز
                  </Button>
                </form>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
