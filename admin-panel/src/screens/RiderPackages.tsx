/** **باقاتُ الركّاب** (أمرُ المالك ٢٠٢٦-١٢-١٣، ٤ب — SPEC §١٦٧، لوحةُ التصميم المعتمدة 7nQtGephB7z4yH8vzYUXbv «PanelPackages»).
 *
 * المسمّياتُ الثلاث كما قرّرها المالك (لا «النشطون»): **بيعت في هذه الفترة · مشتركون بباقةٍ ساريةٍ الآن · جدّدوا**. وكلُّ رقمِ كيلومتراتٍ تحته
 * قيمتُه بسعر يوم الشراء، **و«باقية علينا» = بندُها في «الحسابات» حرفاً** (الخادمُ يحسبهما من دالّةٍ واحدة). والباقةُ الخاسرةُ تُعلَّم.
 * **والمبالغُ بقاعدة تقريب الدولة** (`money`: الأردن خانتان). ولا حذفَ لباقة: ما لا يُباع يُطفأ.
 */
import { useCallback, useEffect, useState } from "react";

import {
  activateRiderPackageCash,
  adjustRiderPackage,
  createRiderPackagePlan,
  findRiderPackageSubscriber,
  refundRiderPackage,
  riderPackageStats,
  saveRiderPackageSettings,
  updateRiderPackagePlan,
  type KmMoney,
  type RiderPackagePlanInput,
  type RiderPackagePlanRow,
  type RiderPackageSettings,
  type RiderPackageStats,
  type RiderPackageSubscriber,
} from "@/api/endpoints";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { day, money } from "@/lib/format";
import { FormErrors, useFormError } from "@/lib/form-errors";
import { digits } from "@/lib/utils";

const SURGE: { value: RiderPackageSettings["surge_mode"]; label: string }[] = [
  { value: "exempt", label: "مستثنى: الكيلومتراتُ العاديّة، والكابتنُ بالأجرة العاديّة (الافتراضيّ)" },
  { value: "scaled", label: "خصمٌ أكثرُ بنسبة الزيادة، والكابتنُ بالأجرة المرتفعة" },
  { value: "disabled", label: "الباقةُ لا تعمل في الليل والذروة" },
  { value: "taxo_pays", label: "TAXO تدفع الزيادةَ للكابتن" },
];
const PRICE_CHANGE: { value: RiderPackageSettings["price_change_mode"]; label: string; off?: boolean }[] = [
  { value: "scale", label: "الخصمُ يتعدّل بنسبة السعر الحاليّ إلى سعر يوم الشراء (الافتراضيّ)" },
  { value: "taxo_absorbs", label: "الخصمُ كما هو، وTAXO تتحمّل الفرق" },
  { value: "purchase_price", label: "الكابتنُ يأخذ سعرَ يوم الشراء — لم يُبنَ بعد", off: true },
];
const ENTRY_LABEL: Record<string, string> = {
  purchase: "شراء",
  ride: "رحلة",
  ride_refund: "إرجاعُ رحلة",
  rollover_out: "نُقل للباقة الجديدة",
  rollover_in: "نُقل من الباقة السابقة",
  expire: "انتهى",
  adjust: "تعديلٌ يدويّ",
  refund: "إرجاعُ الباقي",
};
const EMPTY_PLAN: RiderPackagePlanInput = {
  name: "",
  name_fr: null,
  km: "",
  price: "",
  days: 30,
  vehicle_category: "economy",
  is_active: false,
  sort_order: 0,
  discount_percent: null,
  discount_ends_at: null,
};

function km(value: string): string {
  const trimmed = value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
  return `${digits(trimmed)} كم`;
}

function Tile({ title, hint, value, sub, bad }: { title: string; hint: string; value: string; sub?: string; bad?: boolean }) {
  return (
    <div
      className={`flex flex-col gap-2 rounded-16 border p-12 ${bad ? "border-danger bg-surface" : "border-line bg-surface"}`}
    >
      <span className={`text-13 font-semibold ${bad ? "text-danger" : ""}`}>{title}</span>
      <span className="text-11 text-muted">{hint}</span>
      <span className={`mt-4 text-20 font-bold ${bad ? "text-danger" : ""}`}>{value}</span>
      {sub ? <span className="text-12 text-muted">{sub}</span> : null}
    </div>
  );
}

function KmCell({ data, currency }: { data: KmMoney; currency: string }) {
  return (
    <td className="p-8 align-top">
      {km(data.km)}
      <small className="block text-11 text-muted">{money(data.value, currency)}</small>
    </td>
  );
}

export function RiderPackagesScreen() {
  const { country } = useCountry();
  const form = useFormError();
  const [stats, setStats] = useState<RiderPackageStats | null>(null);
  const [settings, setSettings] = useState<RiderPackageSettings | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string | null; plan: RiderPackagePlanInput } | null>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<RiderPackageSubscriber | null>(null);
  const [action, setAction] = useState<{ kind: "cash" | "adjust" | "refund"; km: string; note: string; planId: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    const got = await riderPackageStats(country);
    setStats(got);
    setSettings(got.settings);
  }, [country]);

  useEffect(() => {
    setStats(null);
    setFound(null);
    load().catch((caught) => form.capture(caught, "تعذّر قراءة الباقات"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const run = async (work: () => Promise<void>, message: string, failure: string) => {
    setBusy(true);
    try {
      await work();
      setDone(message);
      form.clear();
    } catch (caught) {
      form.capture(caught, failure);
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = () =>
    settings &&
    run(
      async () => {
        setSettings(await saveRiderPackageSettings(country, settings));
        await load();
      },
      settings.enabled ? "حُفظ — الباقاتُ تعمل في هذه الدولة." : "حُفظ — الباقاتُ مطفأة في هذه الدولة.",
      "تعذّر حفظ الإعداد",
    );

  const savePlan = () =>
    editing &&
    run(
      async () => {
        if (editing.id) await updateRiderPackagePlan(editing.id, editing.plan);
        else await createRiderPackagePlan(country, editing.plan);
        setEditing(null);
        await load();
      },
      "حُفظت الباقة — تحكم ما يُباع بعد الآن، والمشتراةُ قبلها بثمنها.",
      "تعذّر حفظ الباقة",
    );

  const search = () =>
    run(
      async () => setFound(await findRiderPackageSubscriber(country, query.trim())),
      "",
      "لا راكبَ بهذا الرقم",
    );

  const openPackage = found?.packages.find((row) => !row.closed);

  const applyAction = () =>
    action &&
    found &&
    run(
      async () => {
        if (action.kind === "cash") setFound(await activateRiderPackageCash(found.rider_id, action.planId, action.note));
        else if (action.kind === "adjust" && openPackage) setFound(await adjustRiderPackage(openPackage.id, action.km, action.note));
        else if (action.kind === "refund" && openPackage) setFound(await refundRiderPackage(openPackage.id, action.note));
        setAction(null);
        await load();
      },
      "سُجّل — قيدٌ مقابلٌ باسمك ووقته وسببه.",
      "تعذّر التنفيذ",
    );

  const currency = stats?.currency ?? "";
  const editPlan = (row: RiderPackagePlanRow) =>
    setEditing({
      id: row.id,
      plan: {
        name: row.name,
        name_fr: row.name_fr,
        km: row.km,
        price: row.price,
        days: row.days,
        vehicle_category: row.vehicle_category,
        is_active: row.is_active,
        sort_order: row.sort_order,
        discount_percent: row.discount_percent,
        discount_ends_at: row.discount_ends_at,
      },
    });

  return (
    <FormErrors value={form.field}>
      <Shell
        title="باقات الركّاب"
        subtitle="كيلومتراتٌ يشتريها الراكبُ مسبقاً — مطفأةٌ حتى تشغّلها. آخرُ ثلاثين يوماً، وكلُّ كيلومترٍ بقيمته بسعر يوم الشراء."
        actions={
          <Button size="sm" onClick={() => setEditing({ id: null, plan: { ...EMPTY_PLAN } })} disabled={!stats}>
            + باقةٌ جديدة
          </Button>
        }
      >
        <ErrorNote message={form.message} />
        <SuccessNote message={done} />
        {stats === null || settings === null ? (
          <Spinner />
        ) : (
          <div className="flex flex-col gap-12" data-testid="rider-packages">
            <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
              <Tile
                title="بيعت في هذه الفترة"
                hint="باقاتٌ اشتُريت في الفترة المختارة"
                value={digits(stats.sold)}
                sub={`قيمتها ${money(stats.sold_value, currency)}`}
              />
              <Tile
                title="مشتركون بباقةٍ ساريةٍ الآن"
                hint="ركّابٌ عندهم باقةٌ لم تنتهِ اليوم — وقد يكونون اشتروا قبل الفترة"
                value={digits(stats.subscribers_now)}
              />
              <Tile title="جدّدوا" hint="من اشترى باقةً جديدةً بعد انتهاء القديمة، في الفترة" value={digits(stats.renewed)} />
              <Tile
                title="باقةٌ خاسرة"
                hint="التكلفةُ المتوقّعة للكيلو أعلى من سعره"
                value={digits(stats.losing_plans)}
                bad={stats.losing_plans > 0}
              />
            </div>
            <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
              <Tile
                title="كيلومتراتٌ مباعة"
                hint="باقاتُ الفترة × كيلومتراتُ كلِّ باقة"
                value={km(stats.km_sold.km)}
                sub={`= ${money(stats.km_sold.value, currency)} بسعر يوم الشراء`}
              />
              <Tile
                title="مستعملة"
                hint="خُصمت في رحلاتٍ مكتملة — صارت دخلاً"
                value={km(stats.km_used.km)}
                sub={`= ${money(stats.km_used.value, currency)}`}
              />
              <Tile
                title="باقية «علينا»"
                hint="لم تُستعمل ولم تنتهِ — مالُ الركّاب عندنا"
                value={km(stats.km_remaining.km)}
                sub={`= ${money(stats.km_remaining.value, currency)} (= بندُها في «الحسابات»)`}
              />
              <Tile
                title="منتهية «صارت دخلاً»"
                hint="انتهت مدّتُها بلا استعمال"
                value={km(stats.km_expired.km)}
                sub={`= ${money(stats.km_expired.value, currency)}`}
              />
            </div>

            <div className="overflow-x-auto rounded-16 border border-line bg-surface">
              <table className="w-full text-12">
                <thead className="text-muted">
                  <tr className="border-b border-line text-start">
                    <th scope="col" className="p-8 text-start">الباقة · السعر</th>
                    <th scope="col" className="p-8 text-start">بيعت في الفترة</th>
                    <th scope="col" className="p-8 text-start">مشتركون بباقةٍ ساريةٍ الآن</th>
                    <th scope="col" className="p-8 text-start">جدّدوا</th>
                    <th scope="col" className="p-8 text-start">كم مباعة</th>
                    <th scope="col" className="p-8 text-start">مستعملة</th>
                    <th scope="col" className="p-8 text-start">باقية «علينا»</th>
                    <th scope="col" className="p-8 text-start">منتهية</th>
                    <th scope="col" className="p-8 text-start">المدفوعُ للكباتن</th>
                    <th scope="col" className="p-8 text-start">
                      الربحُ حتى الآن
                      <small className="block text-11">المستعملة + المنتهية − المدفوع</small>
                    </th>
                    <th scope="col" className="p-8 text-start">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.plans.map((row) => (
                    <tr key={row.id} className="border-b border-line">
                      <th scope="row" className={`p-8 text-start align-top font-bold ${row.losing ? "text-danger" : ""}`}>
                        <button type="button" className="text-start underline-offset-2 hover:underline" onClick={() => editPlan(row)}>
                          {row.name} · {digits(row.days)} يوماً
                        </button>
                        <small className="block text-11 font-normal text-muted">
                          {money(row.price, currency)} · {digits(row.price_per_km)} للكيلو
                          {row.discount_percent ? ` · خصم ${digits(row.discount_percent)}٪ ⇐ ${money(row.price_to_pay, currency)}` : ""}
                        </small>
                      </th>
                      <td className="p-8 align-top">{digits(row.sold)}</td>
                      <td className="p-8 align-top">{digits(row.subscribers_now)}</td>
                      <td className="p-8 align-top">{digits(row.renewed)}</td>
                      <KmCell data={row.km_sold} currency={currency} />
                      <KmCell data={row.km_used} currency={currency} />
                      <KmCell data={row.km_remaining} currency={currency} />
                      <KmCell data={row.km_expired} currency={currency} />
                      <td className="p-8 align-top">{money(row.paid_to_captains, currency)}</td>
                      <td className="p-8 align-top font-semibold">{money(row.profit, currency)}</td>
                      <td className="p-8 align-top">
                        {!row.is_active ? (
                          <span className="rounded-full bg-surface-2 px-8 py-2 text-11 text-muted">مطفأة</span>
                        ) : row.losing ? (
                          <span className="rounded-full border border-danger px-8 py-2 text-11 font-semibold text-danger">
                            خاسرة: التكلفةُ {digits(row.worst_cost_per_km)} للكيلو
                          </span>
                        ) : (
                          <span className="rounded-full border border-ok px-8 py-2 text-11 text-ok">رابحة</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="font-bold">
                  <tr>
                    <th scope="row" className="p-8 text-start">المجموع</th>
                    <td className="p-8">{digits(stats.sold)}</td>
                    <td className="p-8">{digits(stats.subscribers_now)}</td>
                    <td className="p-8">{digits(stats.renewed)}</td>
                    <KmCell data={stats.km_sold} currency={currency} />
                    <KmCell data={stats.km_used} currency={currency} />
                    <KmCell data={stats.km_remaining} currency={currency} />
                    <KmCell data={stats.km_expired} currency={currency} />
                    <td className="p-8">{money(stats.paid_to_captains, currency)}</td>
                    <td className="p-8">{money(stats.profit, currency)}</td>
                    <td className="p-8 font-normal text-muted">{currency}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {editing ? (
              <section className="flex flex-wrap items-end gap-12 rounded-16 border border-dashed border-line p-12" aria-label="الباقة">
                <Field label="الاسم" value={editing.plan.name} maxLength={60} onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, name: e.target.value } })} />
                <Field
                  label="بالفرنسيّة"
                  dir="ltr"
                  value={editing.plan.name_fr ?? ""}
                  maxLength={60}
                  onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, name_fr: e.target.value || null } })}
                />
                <Field label="الكيلومترات" dir="ltr" inputMode="decimal" value={editing.plan.km} onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, km: e.target.value } })} />
                <Field label={`السعر (${currency})`} dir="ltr" inputMode="decimal" value={editing.plan.price} onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, price: e.target.value } })} />
                <Field
                  label="المدّة (أيام)"
                  dir="ltr"
                  inputMode="numeric"
                  value={String(editing.plan.days)}
                  onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, days: Number(e.target.value) || 0 } })}
                />
                <Field
                  label="الترتيب"
                  dir="ltr"
                  inputMode="numeric"
                  value={String(editing.plan.sort_order)}
                  onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, sort_order: Number(e.target.value) || 0 } })}
                />
                <Field
                  label="خصم ٪ (اختياريّ)"
                  dir="ltr"
                  inputMode="decimal"
                  placeholder="فارغ = بلا خصم"
                  value={editing.plan.discount_percent ?? ""}
                  onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, discount_percent: e.target.value.trim() || null } })}
                />
                <Field
                  label="ينتهي الخصم (اختياريّ)"
                  type="date"
                  dir="ltr"
                  value={(editing.plan.discount_ends_at ?? "").slice(0, 10)}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      // **نهايةُ اليوم المختار بتوقيت المتصفّح** — فـ«حتى ٣١ ديسمبر» يشمل ٣١ ديسمبر كلَّه
                      plan: { ...editing.plan, discount_ends_at: e.target.value ? new Date(`${e.target.value}T23:59:59`).toISOString() : null },
                    })
                  }
                />
                <Checkbox checked={editing.plan.is_active} onChange={(next) => setEditing({ ...editing, plan: { ...editing.plan, is_active: next } })}>
                  {editing.plan.is_active ? "تُباع" : "مطفأة"}
                </Checkbox>
                <Button size="sm" onClick={() => void savePlan()} disabled={busy || !editing.plan.name.trim() || !editing.plan.km || !editing.plan.price}>
                  حفظ الباقة
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
                  إلغاء
                </Button>
              </section>
            ) : null}

            <div className="grid gap-12 lg:grid-cols-2">
              <section className="flex flex-col gap-10 rounded-16 border border-line bg-surface p-16">
                <div className="flex items-center justify-between gap-8">
                  <h2 className="text-16 font-bold">إعداداتُ الدولة</h2>
                  <Checkbox checked={settings.enabled} onChange={(next) => setSettings({ ...settings, enabled: next })}>
                    {settings.enabled ? "الباقاتُ تعمل" : "الباقاتُ مطفأة"}
                  </Checkbox>
                </div>
                <div className="grid grid-cols-3 gap-8">
                  <Field label="فتحُ العدّاد (كم)" dir="ltr" inputMode="decimal" value={settings.opening_km} onChange={(e) => setSettings({ ...settings, opening_km: e.target.value })} />
                  <Field label="أقلُّ خصمٍ للرحلة (كم)" dir="ltr" inputMode="decimal" value={settings.min_trip_km} onChange={(e) => setSettings({ ...settings, min_trip_km: e.target.value })} />
                  <Field label="حدُّ الرحلة (كم)" dir="ltr" inputMode="decimal" value={settings.max_trip_km} onChange={(e) => setSettings({ ...settings, max_trip_km: e.target.value })} />
                  <Field
                    label="النقلُ للشهر القادم (كم)"
                    dir="ltr"
                    inputMode="decimal"
                    value={settings.rollover_cap_km}
                    onChange={(e) => setSettings({ ...settings, rollover_cap_km: e.target.value })}
                  />
                </div>
                <fieldset className="flex flex-col gap-6">
                  <legend className="mb-4 text-13 font-semibold">الليلُ والذروة</legend>
                  {SURGE.map((option) => (
                    <label key={option.value} className={`flex min-h-40 items-start gap-8 rounded-12 p-8 text-12 ${settings.surge_mode === option.value ? "bg-[var(--t2-accent-soft)]" : "bg-surface-2"}`}>
                      <input type="radio" name="surge" checked={settings.surge_mode === option.value} onChange={() => setSettings({ ...settings, surge_mode: option.value })} />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </fieldset>
                <fieldset className="flex flex-col gap-6">
                  <legend className="mb-4 text-13 font-semibold">إن تغيّر سعرُ الكيلو (كالشتاء)</legend>
                  {PRICE_CHANGE.map((option) => (
                    <label key={option.value} className={`flex min-h-40 items-start gap-8 rounded-12 p-8 text-12 ${settings.price_change_mode === option.value ? "bg-[var(--t2-accent-soft)]" : "bg-surface-2"} ${option.off ? "opacity-60" : ""}`}>
                      <input
                        type="radio"
                        name="price-change"
                        disabled={option.off}
                        checked={settings.price_change_mode === option.value}
                        onChange={() => setSettings({ ...settings, price_change_mode: option.value })}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </fieldset>
                <Button size="sm" onClick={() => void saveSettings()} disabled={busy}>
                  حفظ الإعداد
                </Button>
              </section>

              <section className="flex flex-col gap-10 rounded-16 border border-line bg-surface p-16">
                <h2 className="text-16 font-bold">البحثُ عن مشترك</h2>
                <div className="flex items-end gap-8">
                  <Field label="رقمُ الهاتف أو معرّفُ الراكب" dir="ltr" value={query} onChange={(e) => setQuery(e.target.value)} />
                  <Button size="sm" variant="secondary" onClick={() => void search()} disabled={busy || query.trim().length < 3}>
                    بحث
                  </Button>
                </div>
                {found ? (
                  <div className="flex flex-col gap-10 rounded-14 border border-line p-12">
                    <div className="flex items-center justify-between gap-8">
                      <span className="text-15 font-bold">{found.name}</span>
                      {openPackage ? (
                        <span className="rounded-full bg-[var(--t2-accent-soft)] px-10 py-4 text-12">
                          {km(openPackage.km_bought)} · تنتهي {day(openPackage.expires_at)}
                        </span>
                      ) : (
                        <span className="text-12 text-muted">لا باقةَ سارية</span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-8 text-12 text-muted">
                      <div className="flex flex-col">
                        <span>الرصيد</span>
                        <b className="text-16 text-ink">{km(found.km)}</b>
                        <span>= {money(found.value, currency)}</span>
                      </div>
                      <div className="flex flex-col">
                        <span>رحلاتٌ بالباقة</span>
                        <b className="text-16 text-ink">{digits(found.entries.filter((e) => e.kind === "ride").length)}</b>
                      </div>
                      <div className="flex flex-col">
                        <span>التجديدُ التلقائيّ</span>
                        <b className="text-16 text-ink">{openPackage?.auto_renew ? "مشغَّل" : "مطفأ"}</b>
                      </div>
                    </div>
                    <ul className="flex max-h-[180px] flex-col gap-6 overflow-y-auto text-12">
                      {found.entries.map((entry) => (
                        <li key={entry.id} className="flex justify-between gap-8">
                          <span>
                            {ENTRY_LABEL[entry.kind] ?? entry.kind}
                            {entry.created_at ? ` · ${day(entry.created_at)}` : ""}
                            {entry.reason ? ` · ${entry.reason}` : ""}
                          </span>
                          <span className="text-muted" dir="ltr">
                            {digits(entry.km)} km
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-8">
                      <Button size="sm" variant="secondary" onClick={() => setAction({ kind: "cash", km: "", note: "", planId: stats.plans.find((p) => p.is_active)?.id ?? "" })}>
                        تفعيلٌ نقديّ
                      </Button>
                      <Button size="sm" variant="secondary" disabled={!openPackage} onClick={() => setAction({ kind: "adjust", km: "", note: "", planId: "" })}>
                        تعديلُ الرصيد
                      </Button>
                      <Button size="sm" variant="secondary" disabled={!openPackage} onClick={() => setAction({ kind: "refund", km: "", note: "", planId: "" })}>
                        إرجاع
                      </Button>
                    </div>
                    {action ? (
                      <div className="flex flex-wrap items-end gap-8 rounded-12 bg-surface-2 p-8">
                        {action.kind === "cash" ? (
                          <Select label="الباقة" value={action.planId} onChange={(e) => setAction({ ...action, planId: e.target.value })}>
                            {stats.plans
                              .filter((p) => p.is_active)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} · {money(p.price, currency)}
                                </option>
                              ))}
                          </Select>
                        ) : null}
                        {action.kind === "adjust" ? (
                          <Field label="كيلومترات (+ أو −)" dir="ltr" inputMode="decimal" value={action.km} onChange={(e) => setAction({ ...action, km: e.target.value })} />
                        ) : null}
                        <Field
                          label={action.kind === "cash" ? "أين قُبض المال (المكتب أو الوكيل)" : "السبب"}
                          value={action.note}
                          maxLength={200}
                          onChange={(e) => setAction({ ...action, note: e.target.value })}
                        />
                        <Button
                          size="sm"
                          onClick={() => void applyAction()}
                          disabled={busy || action.note.trim().length < 2 || (action.kind === "adjust" && !action.km) || (action.kind === "cash" && !action.planId)}
                        >
                          تأكيد
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <p className="text-12 text-muted">
                  التعديلُ والإرجاعُ بصلاحيّة المال وسببٍ مكتوب، ويُسجَّلان قيداً مقابلاً — لا يُحذف شيءٌ ولا يُحرَّر. والمبالغُ بقاعدة تقريب الدولة.
                </p>
              </section>
            </div>
          </div>
        )}
      </Shell>
    </FormErrors>
  );
}
