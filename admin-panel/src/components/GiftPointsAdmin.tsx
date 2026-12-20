/** **نقاطُ الهدايا ومتجرُ الهدايا** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس) — لكلِّ دولة: الصندوقُ والتقرير، والإعدادات، والأقسام،
 * والهدايا (إضافةٌ وتعديلٌ وإخفاءٌ وإيقافٌ وترتيب)، والطلباتُ والتسليم، والتنبيهاتُ والتجميد. **كلُّ رقمٍ من الخلفية** ولا حسابَ هنا،
 * **وكلُّ حفظٍ مدقَّق** في سجلّ التدقيق. والصلاحيّاتُ كما هي: الخادمُ يحرس كلَّ باب.
 */

import { useCallback, useEffect, useState } from "react";

import {
  createGiftCategory,
  createGiftProduct,
  freezeGiftPoints,
  getGiftPointsReport,
  getGiftPointsSettings,
  giftImageSrc,
  listCardDenominations,
  listGiftCategories,
  listGiftOrders,
  listGiftPointsAlerts,
  listGiftProducts,
  reviewGiftPointsAlert,
  saveGiftPointsSettings,
  setGiftOrderStatus,
  unfreezeGiftPoints,
  updateGiftCategory,
  updateGiftProduct,
  uploadGiftProductImage,
} from "@/api/endpoints";
import type {
  CardDenomination,
  GiftAudience,
  GiftCategory,
  GiftOrder,
  GiftPointsAlert,
  GiftPointsReport,
  GiftPointsSettings,
  GiftPointsSettingsIn,
  GiftProduct,
  GiftProductIn,
} from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { useCountry } from "@/lib/country";
import { money, moment } from "@/lib/format";
import { digits } from "@/lib/utils";

type OnError = (message: string) => void;

const AUDIENCE: Record<GiftAudience, string> = {
  rider: "الراكب",
  captain: "الكابتن",
  both: "الاثنان",
};
const STATUS: Record<GiftOrder["status"], string> = {
  preparing: "قيد التجهيز",
  ready: "جاهزة للاستلام",
  collected: "استُلمت",
  delivered: "سُلّمت (بطاقة)",
  cancelled: "أُلغيت",
};
const PRODUCT_STATUS: Record<GiftProduct["status"], string> = { active: "معروضة", hidden: "مخفيّة", stopped: "موقوفة" };
const ALERT: Record<string, string> = {
  same_pair: "رحلاتٌ متكرّرةٌ بين الراكب والكابتن نفسَيهما",
  referral_same_device: "إحالةٌ من الجهاز نفسِه",
  referral_own_ride: "الداعي كابتنُ أوّل رحلةٍ لصديقه",
  referral_short_ride: "أوّلُ رحلةٍ للصديق قصيرةٌ جدّاً",
  cards_resold: "بطاقاتٌ كثيرةٌ شُحنت في محافظ غير صاحبها",
};

const SETTING_FIELDS: { key: keyof GiftPointsSettingsIn; label: string; decimal?: boolean }[] = [
  { key: "points_per_unit", label: "نقاطٌ لكلِّ وحدة عملة (بطاقة TAXO)" },
  { key: "fund_percent", label: "الصندوق: نسبةٌ من دخل الشهر السابق ٪", decimal: true },
  { key: "launch_budget", label: "ميزانيةُ الإطلاق الشهريّة (حدٌّ أدنى للصندوق)", decimal: true },
  { key: "rider_share_percent", label: "حصّةُ الركّاب من الصندوق ٪" },
  { key: "rider_points_per_ride", label: "نقاطُ الراكب لكلِّ رحلة" },
  { key: "captain_points_per_ride", label: "نقاطُ الكابتن لكلِّ رحلة" },
  { key: "referral_points", label: "نقاطُ دعوة صديق" },
  { key: "package_points", label: "نقاطُ شراء باقةٍ أو اشتراك" },
  { key: "welcome_points", label: "نقاطُ فتح الحساب (بعد أوّل رحلةٍ مدفوعة)" },
  { key: "hold_days", label: "أيّامُ الحجز قبل الاستعمال" },
  { key: "daily_points_cap", label: "سقفُ النقاط اليوميّ" },
  { key: "same_pair_daily_cap", label: "رحلاتٌ تُحسب يوميّاً بين الشخصين نفسَيهما" },
  { key: "min_ride_km", label: "أقلُّ مسافةٍ تُحسب (كم)", decimal: true },
  { key: "monthly_referral_cap", label: "سقفُ الإحالات شهريّاً" },
  { key: "monthly_card_cap", label: "بطاقاتُ TAXO لكلِّ مستخدمٍ شهريّاً" },
  { key: "inactivity_months", label: "تنتهي النقاطُ بعد خمول (أشهر)" },
  { key: "warning_days", label: "التنبيهُ قبل الانتهاء (أيّام)" },
];

const EMPTY_PRODUCT = (categoryId: string): GiftProductIn => ({
  category_id: categoryId,
  kind: "item",
  name: "",
  description: null,
  images: [],
  points: 1000,
  cost_value: "0",
  monthly_quantity: 0,
  audience: "both",
  min_captain_rating: null,
  status: "active",
  sort: 0,
  denomination_id: null,
});

export function GiftPointsAdmin({ onError, isAdmin }: { onError: OnError; isAdmin: boolean }) {
  const { country } = useCountry();
  const [settings, setSettings] = useState<GiftPointsSettings | null>(null);
  const [report, setReport] = useState<GiftPointsReport | null>(null);
  const [categories, setCategories] = useState<GiftCategory[]>([]);
  const [products, setProducts] = useState<GiftProduct[]>([]);
  const [orders, setOrders] = useState<GiftOrder[]>([]);
  const [alerts, setAlerts] = useState<GiftPointsAlert[]>([]);
  const [denominations, setDenominations] = useState<CardDenomination[]>([]);

  const load = useCallback(() => {
    Promise.all([
      getGiftPointsSettings(country),
      getGiftPointsReport(country),
      listGiftCategories(country),
      listGiftProducts(country),
      listGiftOrders(country),
      listGiftPointsAlerts(country),
      listCardDenominations(country).catch(() => [] as CardDenomination[]),
    ])
      .then(([s, r, c, p, o, a, d]) => {
        setSettings(s);
        setReport(r);
        setCategories(c);
        setProducts(p);
        setOrders(o);
        setAlerts(a);
        setDenominations(d);
      })
      .catch((caught: Error) => onError(caught.message));
  }, [country, onError]);

  useEffect(load, [load]);

  return (
    <>
      <ReportCard report={report} enabled={settings?.enabled ?? false} />
      {settings ? <SettingsCard settings={settings} isAdmin={isAdmin} onError={onError} onSaved={load} /> : null}
      <CategoriesCard categories={categories} isAdmin={isAdmin} onError={onError} onSaved={load} />
      <ProductsCard
        products={products}
        categories={categories}
        denominations={denominations}
        isAdmin={isAdmin}
        onError={onError}
        onSaved={load}
      />
      <OrdersCard orders={orders} currency={report?.currency} isAdmin={isAdmin} onError={onError} onSaved={load} />
      <AlertsCard alerts={alerts} isAdmin={isAdmin} onError={onError} onSaved={load} />
    </>
  );
}

function Card({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mt-24 rounded-card border border-line bg-surface p-16" aria-labelledby={id}>
      <h2 id={id} className="text-15 font-bold text-ink">
        {title}
      </h2>
      {hint ? <p className="mt-4 max-w-prose text-11 leading-snug text-muted">{hint}</p> : null}
      {children}
    </section>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-line p-10">
      <div className="text-11 text-muted">{label}</div>
      <div className="mt-2 text-15 font-bold text-ink" dir="ltr">
        {value}
      </div>
    </div>
  );
}

/** **الالتزامُ المتبقّي مقابل رصيد الصندوق** (أمرُ المالك ٢٠/١٢) — أخضرُ إن وسعه الصندوق، وأحمرُ بالفرق إن زاد */
function CommitmentBar({ report }: { report: GiftPointsReport }) {
  const c = report.currency;
  const committed = Number(report.committed_left_value || 0);
  const fund = Number(report.fund_left_total || 0);
  const over = committed - fund;
  return (
    <div className={`mt-12 rounded-12 border p-12 ${over > 0 ? "border-danger text-danger" : "border-success text-success"}`}>
      <div className="text-11 text-muted">الالتزامُ المتبقّي من الكميّات المحدّدة هذا الشهر</div>
      <div className="mt-4 text-15 font-bold" dir="rtl">
        {money(report.committed_left_value, c)} · {digits(String(report.committed_left_items))} قطعة — مقابل رصيد الصندوق {money(report.fund_left_total, c)}
      </div>
      <div className="mt-4 text-12">
        {over > 0 ? `يزيد على الصندوق بـ${money(over.toFixed(3), c)} — يُصرف من دخل TAXO إن استُبدل كلُّه` : "يسعه الصندوق"}
      </div>
    </div>
  );
}

const USER_STATE: Record<string, string> = { available: "متاحة", sold_out: "نفدت", soon: "قريباً", not_eligible: "بشرط التقييم" };

function userStates(p: GiftProduct): string {
  const parts = [];
  if (p.state_rider) parts.push(`الراكب: ${USER_STATE[p.state_rider] ?? p.state_rider}`);
  if (p.state_captain) parts.push(`الكابتن: ${USER_STATE[p.state_captain] ?? p.state_captain}`);
  return parts.join(" · ") || "مخفيّة";
}

function ReportCard({ report, enabled }: { report: GiftPointsReport | null; enabled: boolean }) {
  if (!report) return null;
  const c = report.currency;
  return (
    <Card
      id="gift-report"
      title={enabled ? "صندوقُ الهدايا هذا الشهر — يعمل" : "صندوقُ الهدايا هذا الشهر — المفتاحُ مطفأ"}
      hint="الصندوقُ نسبةٌ من دخل TAXO الفعليّ في الشهر السابق (الاشتراكات وصافي العمولة)، أو ميزانيةُ الإطلاق إن كانت أكبر — مقسومٌ ركّاباً وكباتن. الهديّةُ بلا كميّةٍ لا تُصرف فوقه («نفدت لهذا الشهر»)؛ وذاتُ الكميّة المحدّدة تُصرف حتى تنفد ولو لم يكفِ — وهي «الالتزامُ المتبقّي»."
    >
      <CommitmentBar report={report} />
      <div className="mt-12 grid grid-cols-2 gap-10 lg:grid-cols-4">
        <Kpi label="دخلُ الشهر السابق" value={money(report.revenue_last_month, c)} />
        <Kpi label="الصندوقُ كلُّه" value={money(report.fund_total, c)} />
        <Kpi label="الركّاب: الحصّة / المصروف / الباقي" value={`${money(report.fund_rider, c)} / ${money(report.spent_rider, c)} / ${money(report.left_rider, c)}`} />
        <Kpi label="الكباتن: الحصّة / المصروف / الباقي" value={`${money(report.fund_captain, c)} / ${money(report.spent_captain, c)} / ${money(report.left_captain, c)}`} />
        <Kpi label="نقاطٌ قائمةٌ عند الناس" value={digits(String(report.outstanding_points))} />
        <Kpi label="نقاطٌ كُسبت هذا الشهر" value={digits(String(report.earned_points_month))} />
        <Kpi label="إحالاتٌ ناجحةٌ هذا الشهر" value={digits(String(report.referrals_month))} />
        <Kpi label="طلباتُ هدايا هذا الشهر" value={digits(String(report.orders_month))} />
        <Kpi label="بطاقاتُ «هدية نقاط»: صدرت" value={money(report.points_cards_issued_value, c)} />
        <Kpi label="شُحنت" value={money(report.points_cards_redeemed_value, c)} />
        <Kpi label="لم تُشحن بعد" value={money(report.points_cards_outstanding_value, c)} />
      </div>
    </Card>
  );
}

function SettingsCard({ settings, isAdmin, onError, onSaved }: { settings: GiftPointsSettings; isAdmin: boolean; onError: OnError; onSaved: () => void }) {
  const { country } = useCountry();
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setForm(Object.fromEntries(SETTING_FIELDS.map(({ key }) => [key, settings[key] === null ? "" : String(settings[key])])));
  }, [settings]);
  const save = () => {
    setBusy(true);
    const num = (key: string) => Number(form[key]);
    saveGiftPointsSettings(country, {
      points_per_unit: form.points_per_unit?.trim() ? num("points_per_unit") : null,
      fund_percent: form.fund_percent,
      rider_share_percent: num("rider_share_percent"),
      launch_budget: form.launch_budget,
      rider_points_per_ride: num("rider_points_per_ride"),
      captain_points_per_ride: num("captain_points_per_ride"),
      referral_points: num("referral_points"),
      package_points: num("package_points"),
      hold_days: num("hold_days"),
      daily_points_cap: num("daily_points_cap"),
      same_pair_daily_cap: num("same_pair_daily_cap"),
      min_ride_km: form.min_ride_km,
      monthly_referral_cap: num("monthly_referral_cap"),
      monthly_card_cap: num("monthly_card_cap"),
      inactivity_months: num("inactivity_months"),
      warning_days: num("warning_days"),
      welcome_points: num("welcome_points"),
    })
      .then(onSaved)
      .catch((caught: Error) => onError(caught.message))
      .finally(() => setBusy(false));
  };
  return (
    <Card
      id="gift-settings"
      title="إعداداتُ نقاط الهدايا"
      hint="النقاطُ لا تنتهي ما دام صاحبُها يركب أو يوصل؛ تنتهي بعد أشهر الخمول وحدَها، ويُنبَّه قبلها في صفحة «نقاطي». وبطاقةُ TAXO نقاطُها = قيمتُها × «نقاطٌ لكلِّ وحدة»."
    >
      <div className="mt-12 grid grid-cols-2 gap-10 lg:grid-cols-4">
        {SETTING_FIELDS.map(({ key, label, decimal }) => (
          <Field
            key={key}
            name={`gift_${key}`}
            label={key === "launch_budget" ? `${label} (${settings.currency})` : label}
            dir="ltr"
            inputMode={decimal ? "decimal" : "numeric"}
            disabled={!isAdmin}
            value={form[key] ?? ""}
            onChange={(e) => setForm({ ...form, [key]: e.target.value.replace(/[^0-9.]/g, "") })}
          />
        ))}
      </div>
      {isAdmin ? (
        <div className="mt-12">
          <Button size="sm" loading={busy} onClick={save}>
            حفظ الإعدادات
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function CategoriesCard({ categories, isAdmin, onError, onSaved }: { categories: GiftCategory[]; isAdmin: boolean; onError: OnError; onSaved: () => void }) {
  const { country } = useCountry();
  const [name, setName] = useState("");
  const [audience, setAudience] = useState<GiftAudience>("both");
  const run = (job: Promise<unknown>) => job.then(onSaved).catch((caught: Error) => onError(caught.message));
  return (
    <Card id="gift-categories" title="الأقسام" hint="القسمُ بلا هديةٍ معروضةٍ بكميّةٍ يظهر للمستخدم «قريباً».">
      <ul className="mt-12 divide-y divide-line">
        {categories.map((cat) => (
          <li key={cat.id} className="flex flex-wrap items-center gap-8 py-8 text-13">
            <span className="font-bold text-ink">{cat.name}</span>
            <span className="text-muted">لـ{AUDIENCE[cat.audience]} · ترتيب {digits(String(cat.sort))}</span>
            {cat.is_hidden ? <span className="text-danger">مخفيّ</span> : null}
            {isAdmin ? (
              <span className="ms-auto flex gap-6">
                <Button size="sm" variant="ghost" onClick={() => run(updateGiftCategory(country, cat.id, { ...cat, sort: cat.sort - 1 }))}>
                  أعلى
                </Button>
                <Button size="sm" variant="ghost" onClick={() => run(updateGiftCategory(country, cat.id, { ...cat, sort: cat.sort + 1 }))}>
                  أسفل
                </Button>
                <Button size="sm" variant="secondary" onClick={() => run(updateGiftCategory(country, cat.id, { ...cat, is_hidden: !cat.is_hidden }))}>
                  {cat.is_hidden ? "إظهار" : "إخفاء"}
                </Button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {isAdmin ? (
        <div className="mt-12 flex flex-wrap items-end gap-8">
          <Field name="gift_category_name" label="قسمٌ جديد" value={name} onChange={(e) => setName(e.target.value)} />
          <Select name="gift_category_audience" label="لمن" value={audience} onChange={(e) => setAudience(e.target.value as GiftAudience)}>
            {Object.entries(AUDIENCE).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            disabled={!name.trim()}
            onClick={() => {
              run(createGiftCategory(country, { name: name.trim(), audience, sort: categories.length + 1, is_hidden: false }));
              setName("");
            }}
          >
            إضافة قسم
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

const IMAGES_MAX = 6;

/** **صورُ المنتج** (أمرُ المالك ١٧/١٢ «رابعاً») — رئيسيّةٌ وحتى ستّ: رفعٌ (JPG وPNG وWEBP، تُضغط في الخلفية بلا فقدٍ مرئيّ)، وترتيبٌ،
 *  وحذفٌ، وتغييرُ الرئيسيّة. **الأولى هي الرئيسيّة** على بطاقة المنتج في التطبيق، وتُحفظ مع «حفظ الهدية» لا قبله. */
function ProductImages({ images, onChange, onError }: { images: string[]; onChange: (next: string[]) => void; onError: OnError }) {
  const [uploading, setUploading] = useState(false);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length) return;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const next = [...images];
    try {
      for (const file of Array.from(files)) {
        if (next.length >= IMAGES_MAX) break;
        next.push((await uploadGiftProductImage(file)).url);
      }
    } catch (caught) {
      onError((caught as Error).message);
    } finally {
      onChange(next);
      setUploading(false);
    }
  }
  return (
    <div className="col-span-full">
      <div className="label">صور الهديّة — الأولى رئيسيّة، وستٌّ على الأكثر</div>
      <div className="mt-6 grid grid-cols-3 gap-10 sm:grid-cols-6">
        {images.map((url, index) => (
          <figure key={`${url}-${index}`} className="m-0 flex flex-col gap-6" data-testid="gift-image">
            <div className={`relative aspect-square overflow-hidden rounded-12 bg-sunken ${index === 0 ? "ring-2 ring-accent" : ""}`}>
              <img src={giftImageSrc(url)} alt={`صورة ${digits(index + 1)}`} className="h-full w-full object-cover" />
              <span className="absolute end-6 top-6 rounded-full bg-surface px-6 text-11 font-bold text-ink">{index === 0 ? "رئيسيّة" : digits(index + 1)}</span>
            </div>
            <div className="flex flex-wrap justify-center gap-4">
              <Button size="sm" variant="ghost" aria-label="قدّم" disabled={index === 0} onClick={() => move(index, index - 1)}>
                ‹
              </Button>
              <Button size="sm" variant="ghost" aria-label="اجعلها الرئيسيّة" disabled={index === 0} onClick={() => move(index, 0)}>
                ★
              </Button>
              <Button size="sm" variant="ghost" aria-label="أخّر" disabled={index === images.length - 1} onClick={() => move(index, index + 1)}>
                ›
              </Button>
              <Button size="sm" variant="ghost" aria-label="احذف" onClick={() => onChange(images.filter((_, i) => i !== index))}>
                ✕
              </Button>
            </div>
          </figure>
        ))}
        {images.length < IMAGES_MAX ? (
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-4 rounded-12 border border-dashed border-line text-12 font-semibold text-muted">
            {uploading ? "يُرفع…" : "+ أضف صورة"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                void add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        ) : null}
      </div>
    </div>
  );
}

function ProductsCard({
  products,
  categories,
  denominations,
  isAdmin,
  onError,
  onSaved,
}: {
  products: GiftProduct[];
  categories: GiftCategory[];
  denominations: CardDenomination[];
  isAdmin: boolean;
  onError: OnError;
  onSaved: () => void;
}) {
  const { country } = useCountry();
  const [editing, setEditing] = useState<{ id: string | null; form: GiftProductIn } | null>(null);
  const [busy, setBusy] = useState(false);
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";
  const run = (job: Promise<unknown>) => job.then(onSaved).catch((caught: Error) => onError(caught.message));
  const save = () => {
    if (!editing) return;
    setBusy(true);
    const job = editing.id ? updateGiftProduct(country, editing.id, editing.form) : createGiftProduct(country, editing.form);
    job
      .then(() => {
        setEditing(null);
        onSaved();
      })
      .catch((caught: Error) => onError(caught.message))
      .finally(() => setBusy(false));
  };
  const strip = (p: GiftProduct): GiftProductIn => {
    const { id: _id, used_this_month: _used, ...rest } = p;
    return rest;
  };
  const set = (patch: Partial<GiftProductIn>) => editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });

  return (
    <Card
      id="gift-products"
      title="الهدايا"
      hint="الهديّةُ بكميّةٍ شهريّةٍ تُصرف حتى تنفد ولو لم يكفِ الصندوق (والتزامُها في البطاقة أعلاه)، وبلا كميّةٍ يحكمها الصندوق. ونقاطُ كلِّ هديّةٍ = كلفتُها × «نقاطٌ لكلِّ وحدة عملة» — والبطاقتان من فئتهما وخطّتهما."
    >
      <div className="mt-12 overflow-x-auto">
        <table className="w-full text-13">
          <thead className="text-11 text-muted">
            <tr>
              <th className="py-6 text-start">الهدية</th>
              <th className="text-start">القسم</th>
              <th className="text-start">النقاط</th>
              <th className="text-start">الكلفة</th>
              <th className="text-start">الكميّة · استُبدل · بقي</th>
              <th className="text-start">لمن</th>
              <th className="text-start">الحال</th>
              <th className="text-start">كما يراها المستخدم</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {products.map((p) => (
              <tr key={p.id}>
                <td className="py-8 font-bold text-ink">{p.name}</td>
                <td>{categoryName(p.category_id)}</td>
                <td dir="ltr">{digits(String(p.points))}</td>
                <td dir="ltr">{money(p.cost_value)}</td>
                <td>
                  {p.monthly_quantity > 0 ? (
                    digits(`${p.monthly_quantity} · ${p.used_this_month} · ${p.left_this_month ?? 0}`)
                  ) : (
                    <span className="text-muted">{digits(`بلا كميّة · ${p.used_this_month}`)} — بالصندوق</span>
                  )}
                </td>
                <td>
                  {AUDIENCE[p.audience]}
                  {p.min_captain_rating ? ` · تقييم ${digits(p.min_captain_rating)}+` : ""}
                </td>
                <td>{PRODUCT_STATUS[p.status]}</td>
                <td className="text-12">{userStates(p)}</td>
                <td>
                  {isAdmin ? (
                    <span className="flex gap-6">
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ id: p.id, form: strip(p) })}>
                        تعديل
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => run(updateGiftProduct(country, p.id, { ...strip(p), status: p.status === "active" ? "hidden" : "active" }))}
                      >
                        {p.status === "active" ? "إخفاء" : "عرض"}
                      </Button>
                      {p.status !== "stopped" ? (
                        <Button size="sm" variant="danger" onClick={() => run(updateGiftProduct(country, p.id, { ...strip(p), status: "stopped" }))}>
                          إيقاف
                        </Button>
                      ) : null}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isAdmin && !editing && categories[0] ? (
        <div className="mt-12">
          <Button size="sm" onClick={() => setEditing({ id: null, form: EMPTY_PRODUCT(categories[0].id) })}>
            إضافة هدية
          </Button>
        </div>
      ) : null}
      {editing ? (
        <div className="mt-12 grid grid-cols-2 gap-10 rounded-card border border-line p-12 lg:grid-cols-4">
          <Select name="gift_kind" label="النوع" value={editing.form.kind} disabled={!!editing.id} onChange={(e) => set({ kind: e.target.value as GiftProductIn["kind"] })}>
            <option value="item">هديةٌ عينيّة</option>
            <option value="taxo_card">بطاقة TAXO</option>
            {/* **بطاقةُ اشتراك الكبتن** تُنشئها الترحيلة 0244 لكلِّ خطّة، وتُعدَّل كميّتُها وحالُها هنا؛ نقاطُها من سعر خطّتها */}
            <option value="sub_card" disabled={editing.form.kind !== "sub_card"}>بطاقة اشتراك الكبتن</option>
          </Select>
          <Select name="gift_category" label="القسم" value={editing.form.category_id} onChange={(e) => set({ category_id: e.target.value })}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Field name="gift_name" label="الاسم" value={editing.form.name} onChange={(e) => set({ name: e.target.value })} />
          <Field name="gift_description" label="الوصف" value={editing.form.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} />
          {editing.form.kind === "taxo_card" ? (
            <Select
              name="gift_denomination"
              label="فئةُ البطاقة"
              value={editing.form.denomination_id ?? ""}
              onChange={(e) => set({ denomination_id: e.target.value || null })}
            >
              <option value="">— اختر —</option>
              {denominations
                .filter((d) => d.is_active)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {money(d.amount, d.currency)}
                  </option>
                ))}
            </Select>
          ) : (
            <>
              <Field name="gift_points" label="النقاط" dir="ltr" inputMode="numeric" value={String(editing.form.points)} onChange={(e) => set({ points: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
              <Field name="gift_cost" label="الكلفةُ على الصندوق" dir="ltr" inputMode="decimal" value={editing.form.cost_value} onChange={(e) => set({ cost_value: e.target.value.replace(/[^0-9.]/g, "") })} />
            </>
          )}
          <Field
            name="gift_quantity"
            label="الكميّةُ الشهريّة (صفر = قريباً)"
            dir="ltr"
            inputMode="numeric"
            value={String(editing.form.monthly_quantity)}
            onChange={(e) => set({ monthly_quantity: Number(e.target.value.replace(/\D/g, "")) || 0 })}
          />
          <Select name="gift_audience" label="لمن" value={editing.form.audience} onChange={(e) => set({ audience: e.target.value as GiftAudience })}>
            {Object.entries(AUDIENCE).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <Field
            name="gift_rating"
            label="أقلُّ تقييمٍ للكابتن (اختياريّ)"
            dir="ltr"
            inputMode="decimal"
            value={editing.form.min_captain_rating ?? ""}
            onChange={(e) => set({ min_captain_rating: e.target.value.replace(/[^0-9.]/g, "") || null })}
          />
          <ProductImages images={editing.form.images} onChange={(images) => set({ images })} onError={onError} />
          <Field name="gift_sort" label="الترتيب" dir="ltr" inputMode="numeric" value={String(editing.form.sort)} onChange={(e) => set({ sort: Number(e.target.value.replace(/[^0-9-]/g, "")) || 0 })} />
          <div className="col-span-full flex gap-8">
            <Button size="sm" loading={busy} disabled={!editing.form.name.trim()} onClick={save}>
              حفظ الهدية
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
              إلغاء
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function OrdersCard({ orders, currency, isAdmin, onError, onSaved }: { orders: GiftOrder[]; currency?: string; isAdmin: boolean; onError: OnError; onSaved: () => void }) {
  const run = (job: Promise<unknown>) => job.then(onSaved).catch((caught: Error) => onError(caught.message));
  const cancel = (order: GiftOrder) => {
    const reason = window.prompt("سببُ الإلغاء (تُردّ النقاطُ لصاحبها)");
    if (reason && reason.trim()) run(setGiftOrderStatus(order.id, "cancelled", reason.trim()));
  };
  return (
    <Card id="gift-orders" title="الطلباتُ والتسليم" hint="قيد التجهيز ← جاهزة للاستلام ← استُلمت. والإلغاءُ يردّ النقاط، وبطاقةُ TAXO المشحونةُ لا تُلغى.">
      {orders.length === 0 ? <p className="mt-12 text-13 text-muted">لا طلباتَ بعد.</p> : null}
      <ul className="mt-12 divide-y divide-line">
        {orders.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-8 py-8 text-13">
            <span className="font-bold text-ink">{o.product_name}</span>
            <span>{o.user_name}</span>
            <span className="text-muted">
              {o.role === "captain" ? "كابتن" : "راكب"} · {digits(String(o.points))} نقطة · {money(o.cost_value, currency)} · {moment(o.created_at)}
            </span>
            <span className="font-bold">{STATUS[o.status]}</span>
            {o.cancel_reason ? <span className="text-muted">({o.cancel_reason})</span> : null}
            {isAdmin ? (
              <span className="ms-auto flex gap-6">
                {o.status === "preparing" ? (
                  <Button size="sm" variant="secondary" onClick={() => run(setGiftOrderStatus(o.id, "ready"))}>
                    جاهزة للاستلام
                  </Button>
                ) : null}
                {o.status === "ready" ? (
                  <Button size="sm" variant="secondary" onClick={() => run(setGiftOrderStatus(o.id, "collected"))}>
                    استُلمت
                  </Button>
                ) : null}
                {o.status !== "cancelled" && o.status !== "collected" ? (
                  <Button size="sm" variant="danger" onClick={() => cancel(o)}>
                    إلغاء
                  </Button>
                ) : null}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AlertsCard({ alerts, isAdmin, onError, onSaved }: { alerts: GiftPointsAlert[]; isAdmin: boolean; onError: OnError; onSaved: () => void }) {
  const [userId, setUserId] = useState("");
  const run = (job: Promise<unknown>) => job.then(onSaved).catch((caught: Error) => onError(caught.message));
  const freeze = (id: string) => {
    const reason = window.prompt("سببُ تجميد النقاط");
    if (reason && reason.trim()) run(freezeGiftPoints(id, reason.trim()));
  };
  return (
    <Card id="gift-alerts" title="تنبيهاتُ النمط المريب" hint="تُكتب تلقائيّاً: رحلاتٌ متكرّرةٌ بين شخصين، وإحالاتٌ من جهازٍ واحد، وبطاقاتٌ كثيرةٌ شُحنت في محافظ غير صاحبها.">
      {alerts.length === 0 ? <p className="mt-12 text-13 text-muted">لا تنبيهات.</p> : null}
      <ul className="mt-12 divide-y divide-line">
        {alerts.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-8 py-8 text-13">
            <span className="font-bold text-ink">{ALERT[a.kind] ?? a.kind}</span>
            <span className="text-muted">{moment(a.created_at)}</span>
            {a.reviewed_at ? <span className="text-muted">رُوجع</span> : null}
            {isAdmin ? (
              <span className="ms-auto flex gap-6">
                {!a.reviewed_at ? (
                  <Button size="sm" variant="ghost" onClick={() => run(reviewGiftPointsAlert(a.id))}>
                    رُوجع
                  </Button>
                ) : null}
                {a.user_id ? (
                  <Button size="sm" variant="danger" onClick={() => freeze(a.user_id as string)}>
                    تجميد نقاطه
                  </Button>
                ) : null}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {isAdmin ? (
        <div className="mt-12 flex flex-wrap items-end gap-8">
          <Field name="gift_unfreeze_user" label="رفعُ التجميد: معرّفُ المستخدم" dir="ltr" value={userId} onChange={(e) => setUserId(e.target.value.trim())} />
          <Button size="sm" variant="secondary" disabled={!userId} onClick={() => run(unfreezeGiftPoints(userId))}>
            رفع التجميد
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
