/** **حملاتُ الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب، SPEC §١٤٨) — في قسم التسويق.
 *
 *  * **حملةُ الإطلاق مثبّتةٌ أعلى الصفحة** وتُحرَّر كلُّها: الاسم، أقدمُ بداية، أيّامُ ما بعد الإطلاق، حدُّ التراكب، ونصوصُ الشريط والعدّاد
 *    والإشعار بلغتين — **والتعديلُ يسري على المنح القادمة وحدَها**.
 *  * **«إنشاء حملة جديدة» و«نسخ»** — تُنشأ مسوّدة. **القيمُ** (التواريخ، الأيّام، العمولة، طريقةُ المنح) **والتفعيلُ لـ«مال الحملات»**؛
 *    والتسويقُ وحدَه يكتب الاسمَ والنصوصَ والجمهورَ في المسوّدة. **والخلفيّةُ ترفض على كلِّ حال** — التعطيلُ هنا إرشادٌ لا حراسة.
 *  * **المعاينةُ أعدادٌ لا أسماء**، والنتائجُ من الخادم ورمزُ التتبّع في «النتائج».
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  captainCampaignResults,
  copyCaptainCampaign,
  createCaptainCampaign,
  getCampaignAccess,
  getLaunchCampaign,
  grantCaptainCampaign,
  listAdminCities,
  listCaptainCampaigns,
  listRideCategories,
  previewCaptainCampaign,
  setCaptainCampaignStatus,
  updateCaptainCampaign,
  updateLaunchCampaign,
} from "@/api/endpoints";
import type {
  AdminCity,
  CaptainCampaign,
  CaptainCampaignPreview,
  CaptainCampaignResults,
  LaunchCampaignAdmin,
} from "@/api/types";
import { CampaignControl } from "@/components/CaptainOperations";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DateInput, Field, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";

const TEXT_KEYS = ["banner", "countdown", "notification"] as const;
const TEXT_LABEL: Record<(typeof TEXT_KEYS)[number], string> = {
  banner: "نصُّ الشريط",
  countdown: "نصُّ العدّاد — {days} يُستبدل بالأيّام الباقية",
  notification: "نصُّ الإشعار",
};
const STATUS_LABEL: Record<string, string> = { draft: "مسوّدة", active: "نشطة", paused: "موقوفة", ended: "منتهية" };
const STATUS_TONE: Record<string, "ok" | "muted" | "warn"> = { draft: "muted", active: "ok", paused: "warn", ended: "muted" };
const AUDIENCE_LABEL: Record<string, string> = {
  approved_between: "معتمدون بين تاريخين",
  all_approved: "كلُّ المعتمدين",
  founders: "المؤسّسون وحدَهم",
  inactive: "غيرُ نشطين منذ عدد أيّام",
  selected: "قائمةٌ مختارة",
};
const DELIVERY_LABEL: Record<string, string> = {
  on_approval: "آليّاً عند اعتماد الكابتن",
  at_start: "لكلِّ مستحقٍّ عند البدء",
  manual: "يدويّاً",
};
const NEXT: Record<string, { to: string; label: string }[]> = {
  draft: [{ to: "active", label: "تفعيل" }, { to: "ended", label: "إنهاء" }],
  active: [{ to: "paused", label: "إيقاف" }, { to: "ended", label: "إنهاء" }],
  paused: [{ to: "active", label: "استئناف" }, { to: "ended", label: "إنهاء" }],
  ended: [],
};
const CATEGORIES = [
  { key: "economy", label: "اقتصادي" },
  { key: "comfort", label: "مريح" },
];

const message = (caught: unknown, fallback: string) => (caught instanceof ApiError ? caught.message : fallback);
const today = () => new Date().toISOString().slice(0, 10);

/** **معاينةُ الهاتف** — الشريطُ والعدّادُ والإشعارُ كما تصل الكابتن، بالعربيّة أو الفرنسيّة. */
function PhonePreview({ texts, days }: { texts: Record<string, string>; days: number }) {
  const [lang, setLang] = useState<"ar" | "fr">("ar");
  const pick = (key: string) => texts[`${key}_${lang}`]?.trim() || "";
  const countdown = pick("countdown").replace("{days}", digits(String(days)));
  return (
    <div className="mt-12" data-testid="campaign-phone-preview">
      <div className="flex items-center gap-8">
        <span className="text-12 font-bold text-ink">المعاينة على الهاتف</span>
        <Button size="sm" variant={lang === "ar" ? undefined : "secondary"} onClick={() => setLang("ar")}>العربيّة</Button>
        <Button size="sm" variant={lang === "fr" ? undefined : "secondary"} onClick={() => setLang("fr")}>Français</Button>
      </div>
      <div
        dir={lang === "ar" ? "rtl" : "ltr"}
        className="mt-8 w-full max-w-[300px] overflow-hidden rounded-[28px] border-[6px] border-ink bg-bg p-12"
      >
        <div className="rounded-card bg-surface p-10 text-11 text-ink shadow-sm">
          <b className="block text-10 text-muted">TAXO</b>
          {pick("notification") || <span className="text-muted">— بلا نصِّ إشعار —</span>}
        </div>
        <div className="mt-10 rounded-card bg-accent p-12 text-12 font-bold text-accent-ink">
          {pick("banner") || <span className="opacity-70">— بلا نصِّ شريط —</span>}
        </div>
        <div className="mt-8 rounded-card border border-line bg-surface p-10 text-12 text-ink">
          {countdown || <span className="text-muted">— بلا نصِّ عدّاد —</span>}
        </div>
      </div>
    </div>
  );
}

function TextsFields({ texts, onChange }: { texts: Record<string, string>; onChange: (next: Record<string, string>) => void }) {
  return (
    <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-2">
      {TEXT_KEYS.flatMap((key) =>
        (["ar", "fr"] as const).map((lang) => (
          <Field
            key={`${key}_${lang}`}
            name={`${key}_${lang}`}
            label={`${TEXT_LABEL[key]} (${lang === "ar" ? "عربي" : "فرنسي"})`}
            dir={lang === "ar" ? "rtl" : "ltr"}
            maxLength={300}
            value={texts[`${key}_${lang}`] ?? ""}
            onChange={(event) => onChange({ ...texts, [`${key}_${lang}`]: event.target.value })}
          />
        )),
      )}
    </div>
  );
}

const compact = (texts: Record<string, string>) =>
  Object.fromEntries(Object.entries(texts).filter(([, value]) => value.trim() !== ""));

/** **حملةُ الإطلاق — مثبّتة** */
function LaunchEditor({ money, onError }: { money: boolean; onError: (text: string | null) => void }) {
  const { country } = useCountry();
  const [row, setRow] = useState<LaunchCampaignAdmin | null>(null);
  const [form, setForm] = useState({ name: "", grantsFrom: "", post: "", stacked: "1" });
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const fill = (next: LaunchCampaignAdmin) => {
    setRow(next);
    setForm({
      name: next.name ?? "حملة الإطلاق",
      grantsFrom: next.grants_from ?? "",
      post: String(next.post_launch_free_days),
      stacked: String(next.max_stacked ?? 1),
    });
    setTexts(next.texts ?? {});
  };
  useEffect(() => {
    setRow(null);
    getLaunchCampaign(country).then(fill).catch((caught) => onError(message(caught, "تعذّر التحميل")));
  }, [country, onError]);

  const save = () => {
    if (!row) return;
    setBusy(true);
    onError(null);
    const body: Record<string, unknown> = { name: form.name, texts: compact(texts) };
    if (money) {
      if (form.grantsFrom) body.grants_from = form.grantsFrom;
      body.post_launch_free_days = Number(form.post);
      body.max_stacked = Number(form.stacked);
    }
    updateLaunchCampaign(country, body)
      .then(fill)
      .catch((caught) => onError(message(caught, "تعذّر الحفظ")))
      .finally(() => setBusy(false));
  };

  if (!row) return <Spinner />;
  return (
    <section className="rounded-card border border-line bg-surface p-16" data-testid="launch-editor">
      <h2 className="text-15 font-bold text-ink">
        {row.name ?? "حملة الإطلاق"} <Badge tone={row.enabled ? "ok" : "muted"}>{row.enabled ? "نشطة" : "مطفأة"}</Badge>{" "}
        <Badge tone="muted">مثبّتة</Badge>
      </h2>
      <p className="mt-4 text-11 leading-snug text-muted">
        من اعتُمد قبل الإطلاق: اشتراكٌ مجّانيٌّ{row.zero_commission ? " بعمولةٍ صفر ما دامت الحملةُ مشتعلة" : ""} يبدأ يومَ اعتماده (ولا أقدمَ من «أقدم بداية») وينتهي بنهاية الحملة
        {row.ends_on ? ` ${digits(row.ends_on)}` : ""}. وبعد الإطلاق: أيّامٌ مجّانيّة من يوم الاعتماد. التعديلُ يسري على المنح القادمة
        وحدَها، ولا يُقصَّر اشتراكُ أحد.
      </p>
      <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-4">
        <Field name="lc_name" label="اسم الحملة" value={form.name} maxLength={120}
          onChange={(event) => setForm({ ...form, name: event.target.value })} />
        {money ? (
          <DateInput label="أقدم بدايةٍ للمنحة" value={form.grantsFrom} onChange={(value) => setForm({ ...form, grantsFrom: value })} />
        ) : (
          <Field name="lc_from" label="أقدم بدايةٍ للمنحة" dir="ltr" value={form.grantsFrom || "—"} disabled />
        )}
        <Field name="lc_post" label="أيّامٌ مجّانيّة بعد الإطلاق" dir="ltr" inputMode="numeric" value={form.post} disabled={!money}
          onChange={(event) => setForm({ ...form, post: event.target.value.replace(/[^0-9]/g, "") })} />
        <Field name="lc_stack" label="أقصى حملاتٍ متراكبة للكابتن" dir="ltr" inputMode="numeric" value={form.stacked} disabled={!money}
          onChange={(event) => setForm({ ...form, stacked: event.target.value.replace(/[^0-9]/g, "") })} />
      </div>
      <p className="mt-8 text-11 text-muted">
        يوم الإطلاق: {digits(row.launch_date)} · الأيّام الباقية الآن: {digits(String(row.days_left ?? 0))} · العمولة في المجّانيّة:{" "}
        {row.zero_commission ? "صفر" : "عاديّة"}
        {money ? "" : " · القيمُ لصلاحيّة «مال الحملات»"}
      </p>
      <TextsFields texts={texts} onChange={setTexts} />
      <PhonePreview texts={{ banner_ar: row.banner, countdown_ar: row.countdown ?? "", ...compact(texts) }}
        days={row.days_left ?? 0} />
      <Button className="mt-12" size="sm" loading={busy} onClick={save}>حفظ حملة الإطلاق</Button>
    </section>
  );
}

type Draft = {
  name: string;
  audience: string;
  approved_from: string;
  approved_to: string;
  inactive_days: string;
  selected: string;
  city_ids: string[];
  vehicle_categories: string[];
  starts_on: string;
  ends_on: string;
  benefit: "days" | "until" | "none";
  free_days: string;
  free_until: string;
  commission_mode: string;
  commission_percent: string;
  delivery: string;
  texts: Record<string, string>;
};

const EMPTY: Draft = {
  name: "",
  audience: "all_approved",
  approved_from: "",
  approved_to: "",
  inactive_days: "",
  selected: "",
  city_ids: [],
  vehicle_categories: [],
  starts_on: today(),
  ends_on: today(),
  benefit: "days",
  free_days: "7",
  free_until: "",
  commission_mode: "zero",
  commission_percent: "",
  delivery: "manual",
  texts: {},
};

function toDraft(row: CaptainCampaign): Draft {
  return {
    name: row.name,
    audience: row.audience,
    approved_from: row.approved_from ?? "",
    approved_to: row.approved_to ?? "",
    inactive_days: row.inactive_days ? String(row.inactive_days) : "",
    selected: row.selected_driver_ids.join("\n"),
    city_ids: row.city_ids,
    vehicle_categories: row.vehicle_categories,
    starts_on: row.starts_on,
    ends_on: row.ends_on,
    benefit: row.free_days ? "days" : row.free_until ? "until" : "none",
    free_days: row.free_days ? String(row.free_days) : "",
    free_until: row.free_until ?? "",
    commission_mode: row.commission_mode,
    commission_percent: row.commission_percent ?? "",
    delivery: row.delivery,
    texts: row.texts,
  };
}

function toBody(draft: Draft, money: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: draft.name,
    audience: draft.audience,
    city_ids: draft.city_ids,
    vehicle_categories: draft.vehicle_categories,
    selected_driver_ids: draft.selected.split(/[\s,]+/).filter(Boolean),
    texts: compact(draft.texts),
    clear: [] as string[],
  };
  const clear = body.clear as string[];
  if (draft.approved_from) body.approved_from = draft.approved_from;
  if (draft.approved_to) body.approved_to = draft.approved_to;
  if (draft.inactive_days) body.inactive_days = Number(draft.inactive_days);
  if (money) {
    body.starts_on = draft.starts_on;
    body.ends_on = draft.ends_on;
    body.delivery = draft.delivery;
    body.commission_mode = draft.commission_mode;
    if (draft.commission_mode === "reduced" && draft.commission_percent) body.commission_percent = draft.commission_percent;
    else clear.push("commission_percent");
    if (draft.benefit === "days" && draft.free_days) {
      body.free_days = Number(draft.free_days);
      clear.push("free_until");
    } else if (draft.benefit === "until" && draft.free_until) {
      body.free_until = draft.free_until;
      clear.push("free_days");
    } else clear.push("free_days", "free_until");
  }
  return body;
}

function CampaignEditor({
  initial,
  money,
  cities,
  retired,
  onSave,
  onCancel,
  busy,
}: {
  initial: Draft;
  money: boolean;
  cities: AdminCity[];
  retired: string[];
  onSave: (draft: Draft) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const toggle = (key: "city_ids" | "vehicle_categories", value: string) =>
    set(key, draft[key].includes(value) ? draft[key].filter((v) => v !== value) : [...draft[key], value]);
  const lockedDate = (label: string, value: string) => <Field name={label} label={label} dir="ltr" value={value || "—"} disabled />;
  return (
    <div className="mt-12 rounded-card border border-line bg-surface p-16" data-testid="campaign-editor">
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <Field name="cc_name" label="اسم الحملة" value={draft.name} maxLength={120} onChange={(e) => set("name", e.target.value)} />
        <Select name="cc_audience" label="من يستحقّ" value={draft.audience} onChange={(e) => set("audience", e.target.value)}>
          {Object.entries(AUDIENCE_LABEL).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </Select>
        <Select name="cc_delivery" label="طريقة المنح" value={draft.delivery} disabled={!money} onChange={(e) => set("delivery", e.target.value)}>
          {Object.entries(DELIVERY_LABEL).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </Select>
        {draft.audience === "approved_between" ? (
          <>
            <DateInput label="معتمدٌ من" value={draft.approved_from} onChange={(v) => set("approved_from", v)} />
            <DateInput label="معتمدٌ حتى" value={draft.approved_to} onChange={(v) => set("approved_to", v)} />
          </>
        ) : null}
        {draft.audience === "inactive" ? (
          <Field name="cc_inactive" label="بلا رحلةٍ منذ (أيّام)" dir="ltr" inputMode="numeric" value={draft.inactive_days}
            onChange={(e) => set("inactive_days", e.target.value.replace(/[^0-9]/g, ""))} />
        ) : null}
        {money ? (
          <>
            <DateInput label="تبدأ" value={draft.starts_on} onChange={(v) => set("starts_on", v)} />
            <DateInput label="تنتهي" value={draft.ends_on} onChange={(v) => set("ends_on", v)} />
          </>
        ) : (
          <>
            {lockedDate("تبدأ", draft.starts_on)}
            {lockedDate("تنتهي", draft.ends_on)}
          </>
        )}
      </div>
      {draft.audience === "selected" ? (
        <label className="mt-10 block text-12 text-ink">
          معرّفاتُ الكباتن (واحدٌ في كلِّ سطر)
          <textarea dir="ltr" className="mt-4 block h-82 w-full rounded-input border border-line bg-surface p-8 text-11"
            value={draft.selected} onChange={(e) => set("selected", e.target.value)} />
        </label>
      ) : null}
      <div className="mt-12 flex flex-wrap gap-6 text-12">
        <span className="font-bold text-ink">المدن (اختياري):</span>
        {cities.map((city) => (
          <label key={city.id} className="inline-flex items-center gap-4">
            <input type="checkbox" checked={draft.city_ids.includes(city.id)} onChange={() => toggle("city_ids", city.id)} />
            {city.name_ar}
          </label>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-6 text-12">
        <span className="font-bold text-ink">الفئات (اختياري):</span>
        {CATEGORIES.filter((category) => !retired.includes(category.key)).map((category) => (
          <label key={category.key} className="inline-flex items-center gap-4">
            <input type="checkbox" checked={draft.vehicle_categories.includes(category.key)}
              onChange={() => toggle("vehicle_categories", category.key)} />
            {category.label}
          </label>
        ))}
      </div>
      <fieldset className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-3" disabled={!money}>
        <Select name="cc_benefit" label="الاشتراك المجّاني" value={draft.benefit}
          onChange={(e) => set("benefit", e.target.value as Draft["benefit"])}>
          <option value="days">عدد أيّام</option>
          <option value="until">حتى تاريخ</option>
          <option value="none">بلا اشتراك (عمولة وحدها)</option>
        </Select>
        {draft.benefit === "days" ? (
          <Field name="cc_days" label="الأيّام" dir="ltr" inputMode="numeric" value={draft.free_days}
            onChange={(e) => set("free_days", e.target.value.replace(/[^0-9]/g, ""))} />
        ) : null}
        {draft.benefit === "until" ? (
          money ? <DateInput label="حتى" value={draft.free_until} onChange={(v) => set("free_until", v)} /> : lockedDate("حتى", draft.free_until)
        ) : null}
        <Select name="cc_commission" label="العمولة للمدّة نفسِها" value={draft.commission_mode}
          onChange={(e) => set("commission_mode", e.target.value)}>
          <option value="zero">صفر</option>
          <option value="reduced">مخفّضة</option>
          <option value="none">بلا تغيير</option>
        </Select>
        {draft.commission_mode === "reduced" ? (
          <Field name="cc_percent" label="النسبة المخفّضة ٪" dir="ltr" inputMode="decimal" value={draft.commission_percent}
            onChange={(e) => set("commission_percent", e.target.value.replace(/[^0-9.]/g, ""))} />
        ) : null}
      </fieldset>
      {money ? null : <p className="mt-6 text-11 text-muted">القيمُ والتواريخُ وطريقةُ المنح والتفعيل لصلاحيّة «مال الحملات».</p>}
      <TextsFields texts={draft.texts} onChange={(next) => set("texts", next)} />
      <PhonePreview texts={draft.texts} days={Number(draft.free_days) || 0} />
      <div className="mt-12 flex gap-8">
        <Button size="sm" loading={busy} onClick={() => onSave(draft)}>حفظ المسوّدة</Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>إلغاء</Button>
      </div>
    </div>
  );
}

function CampaignCard({
  row,
  money,
  onEdit,
  onChanged,
  onError,
}: {
  row: CaptainCampaign;
  money: boolean;
  onEdit: () => void;
  onChanged: () => void;
  onError: (text: string | null) => void;
}) {
  const [preview, setPreview] = useState<CaptainCampaignPreview | null>(null);
  const [results, setResults] = useState<CaptainCampaignResults | null>(null);
  const [busy, setBusy] = useState(false);
  const [driverId, setDriverId] = useState("");
  const run = (job: Promise<unknown>) => {
    setBusy(true);
    onError(null);
    job.then(onChanged).catch((caught) => onError(message(caught, "تعذّر التنفيذ"))).finally(() => setBusy(false));
  };
  useEffect(() => {
    if (row.status !== "draft") captainCampaignResults(row.id).then(setResults).catch(() => undefined);
  }, [row.id, row.status]);
  const benefit = [
    row.free_days ? `${digits(String(row.free_days))} يوماً مجّاناً` : row.free_until ? `مجّاناً حتى ${digits(row.free_until)}` : null,
    row.commission_mode === "zero" ? "عمولة صفر" : row.commission_mode === "reduced" ? `عمولة ${digits(row.commission_percent ?? "")}٪` : null,
  ].filter(Boolean);
  return (
    <li className="rounded-card border border-line bg-surface p-12" data-testid="captain-campaign">
      <div className="flex flex-wrap items-center gap-8">
        <b className="text-13 text-ink">{row.name}</b>
        <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
      </div>
      <p className="mt-4 text-11 text-muted">
        {digits(row.starts_on)} ← {digits(row.ends_on)} · {AUDIENCE_LABEL[row.audience]} · {DELIVERY_LABEL[row.delivery]} ·{" "}
        {benefit.join(" + ") || "بلا ميزة بعد"} · رمز التتبّع: <span dir="ltr">{row.tracking_code}</span>
      </p>
      {preview ? (
        <p className="mt-4 text-12 text-ink">
          مستحقّون: {digits(String(preview.eligible))} · مُنحوا: {digits(String(preview.already_granted))} · فوق حدّ التراكب:{" "}
          {digits(String(preview.over_stack_limit))} · سيُمنحون: {digits(String(preview.would_grant))}
        </p>
      ) : null}
      {results ? (
        <p className="mt-4 text-12 text-ink">
          النتائج: مُنح {digits(String(results.granted))} · ساريةٌ الآن {digits(String(results.active_now))}
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap gap-6">
        {row.status !== "ended" ? <Button size="sm" variant="secondary" onClick={onEdit}>تعديل</Button> : null}
        <Button size="sm" variant="secondary" loading={busy} onClick={() => run(copyCaptainCampaign(row.id))}>نسخ</Button>
        <Button size="sm" variant="ghost" onClick={() => previewCaptainCampaign(row.id).then(setPreview).catch((c) => onError(message(c, "تعذّرت المعاينة")))}>
          كم يستحقّ؟
        </Button>
        {money
          ? NEXT[row.status].map((step) => (
              <Button key={step.to} size="sm" variant={step.to === "active" ? undefined : "secondary"} loading={busy}
                onClick={() => run(setCaptainCampaignStatus(row.id, step.to))}>
                {step.label}
              </Button>
            ))
          : null}
      </div>
      {money && row.status === "active" ? (
        <div className="mt-8 flex flex-wrap items-end gap-6" data-testid="campaign-manual-grant">
          <Field name={`grant_${row.id}`} label="منحٌ يدويٌّ لكابتنٍ مستحقّ (معرّفه)" dir="ltr" value={driverId}
            onChange={(event) => setDriverId(event.target.value.trim())} />
          <Button size="sm" loading={busy} disabled={!driverId}
            onClick={() => run(grantCaptainCampaign(row.id, driverId).then(() => setDriverId("")))}>
            منح
          </Button>
        </div>
      ) : null}
    </li>
  );
}

export function CaptainCampaignsScreen() {
  const { country } = useCountry();
  const [money, setMoney] = useState(false);
  const [rows, setRows] = useState<CaptainCampaign[] | null>(null);
  const [cities, setCities] = useState<AdminCity[]>([]);
  // فئةٌ مبنيّةٌ مطفأةٌ في الدولة لا تُعرض (أمرُ المالك ١٩/١٢: «اقتصادي» الأردنيّة لا تظهر في أيِّ مكان)
  const [retired, setRetired] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    listCaptainCampaigns(country).then(setRows).catch((caught) => setError(message(caught, "تعذّر التحميل")));
  }, [country]);
  useEffect(() => {
    setRows(null);
    load();
    listAdminCities(country).then(setCities).catch(() => setCities([]));
    listRideCategories(country)
      .then((rows) => setRetired(rows.filter((row) => !row.is_active && CATEGORIES.some((c) => c.key === row.key)).map((row) => row.key)))
      .catch(() => setRetired([]));
    getCampaignAccess().then((access) => setMoney(access.money)).catch(() => setMoney(false));
  }, [country, load]);

  const save = (draft: Draft) => {
    if (!editing) return;
    setBusy(true);
    setError(null);
    const body = toBody(draft, money);
    const job = editing.id ? updateCaptainCampaign(editing.id, body) : createCaptainCampaign({ ...body, country_code: country });
    job
      .then(() => {
        setEditing(null);
        load();
      })
      .catch((caught) => setError(message(caught, "تعذّر الحفظ")))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      title="الحملات"
      subtitle="حملةُ الإطلاق وحملاتٌ جديدة: من يستحقّ، وما يُمنح، ومتى — كلُّ منحٍ اشتراكٌ بصفر مالٍ بقيد تدقيق، ولا يُقصَّر أحد"
    >
      <ErrorNote message={error} />
      {/* **التمديدُ والتجديدُ والإيقافُ بضغطة** (أمرُ المالك ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — وما تحته لمن يفصّل */}
      {money ? <CampaignControl country={country} /> : null}
      <div className="mt-20">
        <LaunchEditor money={money} onError={setError} />
      </div>
      <div className="mt-20 flex items-center gap-8">
        <h2 className="text-15 font-bold text-ink">الحملات</h2>
        <Button size="sm" onClick={() => setEditing({ id: null, draft: { ...EMPTY } })}>إنشاء حملة جديدة</Button>
      </div>
      {editing ? (
        <CampaignEditor key={editing.id ?? "new"} initial={editing.draft} money={money} cities={cities} retired={retired} busy={busy}
          onSave={save} onCancel={() => setEditing(null)} />
      ) : null}
      {rows === null ? (
        <Spinner />
      ) : (
        <ul className="mt-12 space-y-8">
          {rows.map((row) => (
            <CampaignCard key={row.id} row={row} money={money} onChanged={load} onError={setError}
              onEdit={() => setEditing({ id: row.id, draft: toDraft(row) })} />
          ))}
          {rows.length === 0 ? <li className="text-12 text-muted">لا حملاتٍ بعد — «إنشاء حملة جديدة» تبدأ مسوّدة.</li> : null}
        </ul>
      )}
    </Shell>
  );
}
