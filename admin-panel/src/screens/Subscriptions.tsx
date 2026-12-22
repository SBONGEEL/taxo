/** الاشتراكات والباقات — SPEC القسم 8 و13/5 و13/6.
 *
 * لوحان في شاشة، وهما وجها القاعدة نفسها: **الباقة سعرٌ يُعرض، والاشتراك مالٌ
 * وصل**. وأربع قواعد من القسم 8 مرسومةٌ هنا لأنها تحكم ما يقع:
 *
 * 1. **لا حالة «بانتظار الدفع»**: صفُّ الاشتراك لا يُنشأ إلا وقد وصل ماله.
 *    فزرُّ التسجيل يقول «سُجِّل بعد القبض» لا «أنشئ اشتراكاً» — والقناتان
 *    الفوريتان (المحفظة والبطاقة) ليستا هنا أصلاً: يفتحهما الكبتن من تطبيقه
 *    ويشهد عليهما الدفترُ أو المزود.
 * 2. **السريان سؤالٌ عن الساعة لا عن عمود**: المهمة الدورية تمر كل خمس دقائق،
 *    فصفٌّ انقضى وقتُه قد يظل محمولاً على `active` بينهما. ولذلك يُقرأ
 *    «سارٍ/منتهٍ» من `expires_at` مقابل الآن، ويُقال حين يخالف العمودُ الساعة
 *    بدل أن يُعرض العمود وحده فيُقرأ خطأً.
 * 3. **التجديد صفٌّ جديد يُكدَّس**: من جدّد مبكراً له صفّان متتاليان، فلا
 *    يُقرأ الصفُّ الأقدم «انتهى» — والتغطيةُ **أقصى** `expires_at` لا أحدثُها.
 * 4. **حذفُ الباقة لا يمسّ اشتراكاً قائماً**: الاشتراك يحمل مبلغه ومدته
 *    المدفوعة، والباقةُ عرضٌ لما يُشترى بعدُ. ولذلك «تعطيل» أولى من حذف،
 *    والشاشة تقولها.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import {
  cancelSubscription,
  createPlan,
  deletePlan,
  listDrivers,
  listPlans,
  listSubscriptions,
  previewSubscription,
  previewSubscriptionCancellation,
  recordSubscription,
  updatePlan,
} from "@/api/endpoints";
import type {
  CancellationPlan,
  CountryCode,
  PaymentMethod,
  Subscription,
  SubscriptionDurationType,
  SubscriptionPlan,
  SubscriptionPreview,
  SubscriptionStatus,
} from "@/api/types";
import { Shell } from "@/components/Shell";
import { useOverlay } from "@/components/ui/useOverlay";
import { Modal } from "@/components/ui/Modal";
import { Pills, Table, TableSearch } from "@/components/Table";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { MoneyField } from "@/components/ui/Inputs";
import { Picker, type PickerOption } from "@/components/ui/Picker";
import { useCountryConfig } from "@/lib/config";
import { useCountry } from "@/lib/country";
import { FormErrors, useFormError } from "@/lib/form-errors";
import { currencyLabel, currencyOf, day, days, daysUntil, money } from "@/lib/format";
import { useActsAsOwner } from "@/lib/permissions";
import { useSession } from "@/lib/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { NO_RESULTS, useSearch } from "@/lib/search";
import { digits } from "@/lib/utils";

/** أرقامٌ عربيّةٌ أو فارسيّةٌ تُكتب في حقل الأيّام ⇐ لاتينيّة (§٢٠). */
function toLatin(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const DURATION_LABEL: Record<SubscriptionDurationType, string> = {
  daily: "يومية",
  weekly: "أسبوعية",
  monthly: "شهرية",
};

/** ثوابتُ كودٍ في الخلفية لا إعدادات — «الشهرية» هي مدتُها (القسم 8). */
const DURATION_DAYS: Record<SubscriptionDurationType, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

// **من `lib/labels.ts`** — والخريطةُ شاملةٌ للتعداد ولو لم تُشترَ باقةٌ
// بكوبون، فلا تظهر سلسلةٌ خام
const METHOD_LABEL = PAYMENT_METHOD_LABEL;

/** القناتان اليدويتان وحدهما تُسجَّلان من اللوحة (القسم 8). */
const MANUAL_METHODS: PaymentMethod[] = ["cash", "cliq"];

const SUB_COLUMNS = "1.3fr 1fr 0.9fr 1.1fr 0.9fr 0.9fr 0.8fr";
const PLAN_COLUMNS = "1.4fr 0.9fr 0.9fr 0.8fr 1fr";

/** حالُ الصف كما تقوله **الساعة** — والعمود يُذكر حين يخالفها. */
function coverage(row: Subscription): { label: string; tone: Tone } {
  // **والملغى يُقال ملغى** (§38): «انقضى» و«أوقفناه ورددنا مالَه» خبران
  // مختلفان، **وقراءةُ الساعة وحدَها تجعل الملغى يُعرض «منتهياً»** فيُظنّ أنه
  // أكمل مدّته.
  if (row.status === "cancelled") {
    return { label: "أُلغي — ورُدّ ما لم يُستعمل", tone: "danger" };
  }
  const left = daysUntil(row.expires_at);
  if (left <= 0) {
    return row.status === "active"
      ? { label: "انقضى — لم يُعلَّم بعد", tone: "warn" }
      : { label: "منتهٍ", tone: "muted" };
  }
  if (left <= 1) return { label: "ينتهي غداً", tone: "warn" };
  return { label: `سارٍ · ${days(left)}`, tone: "ok" };
}

export function SubscriptionsScreen() {
  const { country } = useCountry();
  const { isAdmin } = useSession();

  const [filter, setFilter] = useState<SubscriptionStatus | "all">("all");
  const [rows, setRows] = useState<Subscription[] | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const search = useSearch();
  const [recording, setRecording] = useState(false);
  const [cancelling, setCancelling] = useState<Subscription | null>(null);
  const form = useFormError();
  const error = form.message;
  const setError = form.setMessage;
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    setRows(
      await listSubscriptions({
        country_code: country,
        subscription_status: filter === "all" ? undefined : filter,
        q: search.term,
      }),
    );
  }, [country, filter, search.term]);

  const loadPlans = useCallback(async () => {
    setPlans(await listPlans());
  }, []);

  useEffect(() => {
    load().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : "تعذّر قراءة الاشتراكات",
      ),
    );
  }, [load]);

  useEffect(() => {
    loadPlans().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : "تعذّر قراءة الباقات",
      ),
    );
  }, [loadPlans]);

  const countryPlans = useMemo(
    () => (plans ?? []).filter((plan) => plan.country_code === country),
    [plans, country],
  );

  const activeNow = (rows ?? []).filter(
    (row) => daysUntil(row.expires_at) > 0,
  ).length;

  return (
    <FormErrors value={form.field}>
    <Shell
      title="الاشتراكات والباقات"
      subtitle="لا اشتراك ساري = لا رحلات — والفحصُ في التوزيع بالساعة لا بعمود الحالة"
      actions={
        isAdmin ? (
          <button
            type="button"
            onClick={() => setRecording(true)}
            className="rounded-13 border border-line px-16 py-11 text-13 font-semibold text-ink"
          >
            تسجيل اشتراكٍ مقبوض
          </button>
        ) : undefined
      }
    >
      <ErrorNote message={error} />
      <SuccessNote message={done} />

      <section className="mb-22">
        <div className="mb-12 flex items-end justify-between gap-16">
          <h2 className="text-16 font-bold text-ink">المشتركون</h2>
          <span className="text-12 text-muted">
            سارٍ الآن في هذه الصفحة: {digits(String(activeNow))}
          </span>
        </div>

        <Pills
          value={filter}
          onPick={(key) => setFilter(key)}
          options={[
            { key: "all", label: "الكل" },
            { key: "active", label: "نشطة" },
            { key: "expired", label: "منتهية" },
            { key: "cancelled", label: "ملغاة" },
          ]}
        />

        <Table
          toolbar={
            <TableSearch
              value={search.text}
              onChange={search.setText}
              placeholder="اسمُ الكابتن أو رقمُه…"
            />
          }
          searching={search.searching}
          noResults={NO_RESULTS}
          columns={SUB_COLUMNS}
          headers={[
            "الباقة",
            "البداية",
            "المدة",
            "الانتهاء",
            "المبلغ",
            "الحالة",
            "",
          ]}
          rows={rows}
          keyOf={(row) => row.id}
          empty={{
            title: "لا اشتراكات في هذه الحال",
            hint: "بدّل الفلترة أو الدولة من الرأس.",
          }}
          render={(row) => {
            const state = coverage(row);
            return (
              <>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">
                    {row.plan_name}
                  </span>
                  <span className="block text-10.5 text-muted">
                    {METHOD_LABEL[row.payment_method]}
                    {row.reference ? ` · ${row.reference}` : ""}
                  </span>
                </span>

                <span className="text-muted">{day(row.starts_at)}</span>

                <span className="text-muted">
                  {row.is_permanent
                    ? "دائم · سفير TAXO"
                    : row.custom_days
                      ? `${digits(String(row.custom_days))} يوماً`
                      : DURATION_LABEL[row.duration_type]}
                </span>

                <span className="text-muted">{day(row.expires_at)}</span>

                <span className="font-semibold text-ink">
                  {money(row.amount_paid, row.currency)}
                </span>

                <span>
                  <Badge tone={state.tone}>{state.label}</Badge>
                </span>

                {/* **الزرُّ لِما لم ينقضِ وحدَه**: `cancel_for_driver` ترتدّ
                    ٤٠٩ على من لا تغطيةَ له، **وزرٌّ يعمل ثم يرتدّ يعلّم
                    المشرفَ إعادةَ المحاولة** بدل أن يقول له إن لا شيءَ هناك.
                    **و`admin` وحدَه**: مالٌ يخرج لا إجراءُ دعم (13/8). */}
                <span className="flex justify-end">
                  {isAdmin && row.status === "active" ? (
                    <button
                      type="button"
                      onClick={() => setCancelling(row)}
                      className="text-11.5 font-semibold text-danger"
                    >
                      إلغاء
                    </button>
                  ) : null}
                </span>
              </>
            );
          }}
        />
      </section>

      <section>
        <h2 className="mb-12 text-16 font-bold text-ink">الباقات</h2>
        <PlansPanel
          country={country}
          plans={plans === null ? null : countryPlans}
          canEdit={isAdmin}
          onChanged={(message) => {
            setDone(message);
            void loadPlans();
          }}
          onError={(caught) => form.capture(caught, "تعذّر التنفيذ")}
        />
      </section>

      {recording ? (
        <RecordModal
          country={country}
          plans={countryPlans}
          onClose={() => setRecording(false)}
          onDone={(message) => {
            setDone(message);
            setRecording(false);
            void load();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelModal
          row={cancelling}
          onClose={() => setCancelling(null)}
          onDone={(message) => {
            setDone(message);
            setCancelling(null);
            void load();
          }}
          onError={(caught) => form.capture(caught, "تعذّر الإلغاء")}
        />
      ) : null}
    </Shell>
    </FormErrors>
  );
}

function PlansPanel({
  country,
  plans,
  canEdit,
  onChanged,
  onError,
}: {
  country: CountryCode;
  plans: SubscriptionPlan[] | null;
  canEdit: boolean;
  onChanged: (message: string) => void;
  onError: (caught: unknown) => void;
}) {
  const [adding, setAdding] = useState(false);

  async function run(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      onChanged(message);
    } catch (caught) {
      onError(caught);
    }
  }

  return (
    <>
      <Table
        height="auto"
        columns={PLAN_COLUMNS}
        headers={["الباقة", "المدة", "السعر", "الحالة", ""]}
        rows={plans}
        keyOf={(plan) => plan.id}
        empty={{
          title: "لا باقات في هذه الدولة",
          hint: "بلا باقةٍ لا يشتري كابتنٌ اشتراكاً — ولا يستقبل طلباً.",
        }}
        render={(plan) => (
          <>
            <span className="min-w-0 truncate font-semibold text-ink">
              {plan.name}
            </span>
            <span className="text-muted">
              {DURATION_LABEL[plan.duration_type]} ·{" "}
              {days(DURATION_DAYS[plan.duration_type])}
            </span>
            <span className="font-semibold text-ink">
              {money(plan.price, plan.currency)}
            </span>
            <span>
              {plan.is_active ? (
                <Badge tone="ok">مفعّلة</Badge>
              ) : (
                <Badge tone="muted">متوقفة</Badge>
              )}
            </span>
            <span className="flex justify-end gap-10">
              {canEdit ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void run(
                        () => updatePlan(plan.id, { is_active: !plan.is_active }),
                        plan.is_active ? "أُوقفت الباقة" : "فُعّلت الباقة",
                      )
                    }
                    className="text-11.5 font-semibold text-ink underline"
                  >
                    {plan.is_active ? "إيقاف" : "تفعيل"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void run(() => deletePlan(plan.id), "حُذفت الباقة")
                    }
                    className="text-11.5 font-semibold text-danger underline"
                  >
                    حذف
                  </button>
                </>
              ) : null}
            </span>
          </>
        )}
      />

      {canEdit ? (
        <>
          <p className="mt-8 text-11 leading-note text-muted">
            الإيقافُ أولى من الحذف: الباقةُ المتوقفة لا تُشترى وتبقى
            اشتراكاتُها مقروءةً باسمها، والحذفُ ترفضه القاعدة ما دام لها اشتراك.
          </p>
          {adding ? (
            <PlanForm
              country={country}
              onClose={() => setAdding(false)}
              onDone={(message) => {
                setAdding(false);
                onChanged(message);
              }}
              onError={onError}
            />
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-12 rounded-13 border border-line px-16 py-11 text-13 font-semibold text-ink"
            >
              + باقة جديدة
            </button>
          )}
        </>
      ) : null}
    </>
  );
}

function PlanForm({
  country,
  onClose,
  onDone,
  onError,
}: {
  country: CountryCode;
  onClose: () => void;
  onDone: (message: string) => void;
  onError: (caught: unknown) => void;
}) {
  const [name, setName] = useState("");
  const [duration, setDuration] = useState<SubscriptionDurationType>("monthly");
  const [price, setPrice] = useState("");
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mt-14 rounded-16 border border-line bg-surface p-18">
      <div className="grid gap-12 md:grid-cols-3">
        <Field
          label="الاسم"
          name="name"
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
        />
        <Select
          label="المدة"
          name="duration_type"
          value={duration}
          onChange={(event) =>
            setDuration(event.target.value as SubscriptionDurationType)
          }
        >
          {(
            ["daily", "weekly", "monthly"] as SubscriptionDurationType[]
          ).map((value) => (
            <option key={value} value={value}>
              {DURATION_LABEL[value]}
            </option>
          ))}
        </Select>
        <Field
          label={`السعر (${currencyLabel(currencyOf(country))})`}
          name="price"
          inputMode="decimal"
          dir="ltr"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
      </div>

      <div className="mt-12 max-w-prose">
        <Checkbox checked={active} onChange={setActive}>
          <span className="text-12.5 text-ink">مفعّلة — تظهر للكباتن للشراء</span>
        </Checkbox>
      </div>

      <p className="mt-10 text-11 leading-note text-muted">
        العملةُ تُشتق من الدولة في الخلفية ولا تُرسل من هنا — والسعرُ يُكتب نصّاً
        كما هو ولا يمر بأي حساب في الواجهة.
      </p>

      <div className="mt-14 flex gap-10">
        <Button
          size="md"
          disabled={busy || name.trim().length < 2 || price.trim() === ""}
          onClick={() => {
            setBusy(true);
            createPlan({
              country_code: country,
              name: name.trim(),
              duration_type: duration,
              price: price.trim(),
              is_active: active,
            })
              .then(() => onDone("أُضيفت الباقة"))
              .catch((caught) => {
                onError(caught);
                setBusy(false);
              });
          }}
        >
          حفظ
        </Button>
        <Button size="md" variant="ghost" onClick={onClose}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}

/** تسجيلُ اشتراكٍ **قُبض** كاشاً أو كليكاً — بعد وصول المال لا قبله. */
function RecordModal({
  country,
  plans,
  onClose,
  onDone,
}: {
  country: CountryCode;
  plans: SubscriptionPlan[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [driver, setDriver] = useState<PickerOption | null>(null);
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **«عدد أيام» و«سفير TAXO»** (SPEC §١١١-د/٤): خلف مفتاح الدولة، والدائمُ للمالك وحدَه
  const isOwner = useActsAsOwner();
  const giftsOn = useCountryConfig(country)?.features.subscription_gifts === true;
  const [mode, setMode] = useState<"plan" | "days" | "permanent">("plan");
  const [daysText, setDaysText] = useState("");
  // **ورقةُ التأكيد قبل الكتابة** — من الخلفية: من متى إلى متى، والمقترَحُ تلميحاً لا يُفرض
  const [preview, setPreview] = useState<SubscriptionPreview | null>(null);

  const plan = plans.find((row) => row.id === planId) ?? null;
  const gift = mode !== "plan";
  const daysValue = mode === "days" ? Number(daysText) : null;
  const daysValid = mode !== "days" || (Number.isInteger(daysValue) && (daysValue ?? 0) >= 1 && (daysValue ?? 0) <= 365);
  // **المبلغُ إلزاميٌّ صراحةً مع الأيّام والدائم** (صفرٌ للهديّة) — لا يُفترض من الباقة
  const amountReady = !gift || amount.trim() !== "";
  // **وسببُ المنح إلزاميٌّ للدائم** (أمرُ المالك ٢٠٢٦-١١-٢٥) — يُكتب في «المرجع» ويُرى في التدقيق وفي «السفراء والمميّزون»
  const reasonReady = mode !== "permanent" || reference.trim().length >= 3;
  const ready = driver !== null && planId !== "" && daysValid && amountReady && reasonReady;
  const shade = useOverlay(true, onClose);
  const stale = () => setPreview(null);

  // **المعتمدون وحدهم**: عدُّ الأيام يبدأ فوراً، فبيعُه لمن ينتظر الموافقة
  // يحرق أيامه في الانتظار (القسم 8). **والمرشِّحُ في النداء لا بعده** — قائمةٌ
  // تُصفّى في المتصفح تكون قد حمّلت من لا يجوز بيعُه أصلاً.
  //
  // **و`useCallback` ليست تجميلاً**: `Picker` يضع `search` في تبعيّات
  // `useEffect`، **فدالّةٌ تُولد في كلِّ رسمٍ تُعيد البحثَ بلا نهاية**.
  const findDrivers = useCallback(
    (query: string) =>
      listDrivers({
        country_code: country,
        status: "approved",
        q: query,
        limit: 10,
      }).then((rows) =>
        rows.map((row) => ({
          id: row.driver_id,
          label: row.name,
          hint: row.phone,
        })),
      ),
    [country],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dim px-20"
      {...shade}
    >
      <div
        className="scr w-full max-w-modal animate-rise rounded-20 border border-line bg-surface p-24"
        style={{ maxHeight: "86vh" }}
      >
        <div className="mb-16 flex items-start gap-12">
          <div className="flex-1">
            <h2 className="text-16 font-bold text-ink">تسجيل اشتراكٍ مقبوض</h2>
            <p className="mt-3 text-11.5 leading-note text-muted">
              يُسجَّل بعد قبض المال: لا حالة «بانتظار الدفع» في هذا الجدول،
              كما لا يتغيّر رصيدٌ قبل تأكيد شحنته.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="text-18 text-muted"
          >
            ✕
          </button>
        </div>

        <ErrorNote message={error} />

        <div className="mt-12">
          <Picker
            label="السائق"
            placeholder="اسمٌ أو رقم هاتف"
            value={driver}
            onPick={setDriver}
            search={findDrivers}
            emptyText="لا سائق معتمَدٌ بهذا الاسم — ولا يُباع اشتراكٌ لغير معتمَد: عدُّ أيامه يبدأ فوراً فيحترق في الانتظار."
          />
        </div>

        {giftsOn ? (
          <div className="mt-14 grid gap-12 md:grid-cols-2">
            <Select
              label="نوع التسجيل"
              value={mode}
              onChange={(event) => {
                setMode(event.target.value as "plan" | "days" | "permanent");
                stale();
              }}
            >
              <option value="plan">باقة بمدّتها</option>
              <option value="days">عدد أيام</option>
              {isOwner ? <option value="permanent">دائم · سفير TAXO</option> : null}
            </Select>
            {mode === "days" ? (
              <Field
                label="عدد الأيام (1–365) — تبدأ بعد اشتراكه القائم"
                value={daysText}
                inputMode="numeric"
                dir="ltr"
                maxLength={3}
                onChange={(event) => {
                  // **أرقامٌ لاتينيّة وحدَها** — والعربيّةُ تُحوَّل لا تُمحى
                  setDaysText(toLatin(event.target.value).replace(/[^0-9]/g, ""));
                  stale();
                }}
              />
            ) : mode === "permanent" ? (
              <p className="self-end text-11.5 leading-note text-muted">
                دائمٌ يبدأ الآن ولا ينتهي، ولا يُخصم منه مالٌ بعدها — ويظهر للراكب والكابتن «سفير TAXO». النزعُ من «السفراء والمميّزون».
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-14 grid gap-12 md:grid-cols-2">
          <Select
            label="الباقة"
            value={planId}
            onChange={(event) => {
              setPlanId(event.target.value);
              stale();
            }}
          >
            <option value="">اختر باقة</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} — {plan.price} {currencyLabel(plan.currency)}
              </option>
            ))}
          </Select>

          <Select
            label="القناة"
            value={method}
            onChange={(event) =>
              setMethod(event.target.value as PaymentMethod)
            }
          >
            {MANUAL_METHODS.map((value) => (
              <option key={value} value={value}>
                {METHOD_LABEL[value]}
              </option>
            ))}
          </Select>

          <MoneyField
            // **النصُّ صار كاذباً بعد البند ٥٤**: تركُه فارغاً لم يعد يعني
            // «سعر الباقة» بل **المبلغَ بعد خصم العرض** إن انطبق عرضٌ على هذا
            // الكبتن (قِيس: فارغاً أعطى ١٫٢٠٠ لا ١٫٥٠٠). ونصٌّ يصف سلوكاً
            // انتهى يجعل المشرفَ يحصّل رقماً ويسجّل غيرَه.
            label={
              gift
                ? "المبلغ المقبوض فعلاً — أو 0 للهديّة (إلزاميّ)"
                : "المبلغ (اتركه فارغاً بالمبلغ المستحق بعد الخصم)"
            }
            value={amount}
            onChange={setAmount}
            // **عملةُ الباقة المختارة لا عملةُ الشاشة**: الباقةُ تحمل عملتَها،
            // **ولا تُخمَّن هنا** — واحتياطُها أوّلُ باقةٍ في السوق لأن الحقلَ
            // يُرسم قبل أن تُختار باقة.
            currency={plan?.currency ?? plans[0]?.currency ?? currencyOf(country)}
          />

          <Field
            label={mode === "permanent" ? "سبب المنح (إلزاميّ)" : "المرجع (إيصال الكاش أو حوالة كليك)"}
            value={reference}
            maxLength={120}
            onChange={(event) => setReference(event.target.value)}
          />
        </div>

        <p className="mt-10 text-11 leading-note text-muted">
          والمحفظةُ والبطاقةُ ليستا هنا: يفتحهما الكابتن من تطبيقه ويشهد عليهما
          الدفترُ أو المزود، فلا شيء فيهما ينتظر إنساناً.
        </p>

        {preview ? (
          <div className="mt-14 rounded-14 border border-line bg-surface-2 px-14 py-12 text-12.5">
            <div className="flex items-baseline justify-between gap-10">
              <span className="text-muted">من</span>
              <span className="font-semibold text-ink">{day(preview.starts_at)}</span>
            </div>
            <div className="mt-6 flex items-baseline justify-between gap-10">
              <span className="text-muted">إلى</span>
              <span className="font-semibold text-ink">
                {mode === "permanent" ? "لا ينتهي · سفير TAXO" : day(preview.expires_at)}
              </span>
            </div>
            {preview.suggested_amount !== null ? (
              <div className="mt-6 flex items-baseline justify-between gap-10">
                <span className="text-muted">المقترَح (تلميحٌ لا يُفرض)</span>
                <button
                  type="button"
                  className="font-semibold text-ink underline"
                  onClick={() => setAmount(preview.suggested_amount ?? "")}
                >
                  {money(preview.suggested_amount, preview.currency)}
                </button>
              </div>
            ) : null}
            {preview.permanent_exists ? (
              <p className="mt-8 text-11.5 text-danger">لهذا الكابتن اشتراكٌ دائمٌ ساري — لا يُسجَّل فوقه شيء.</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-16 flex gap-10">
          <Button
            size="md"
            variant="secondary"
            disabled={busy || driver === null || planId === "" || !daysValid}
            onClick={() => {
              if (driver === null) return;
              setBusy(true);
              previewSubscription({
                driver_id: driver.id,
                plan_id: planId,
                days: mode === "days" ? daysValue : null,
                permanent: mode === "permanent",
              })
                .then((found) => {
                  setPreview(found);
                  setError(null);
                })
                .catch((caught) =>
                  setError(caught instanceof ApiError ? caught.message : "تعذّرت المعاينة"),
                )
                .finally(() => setBusy(false));
            }}
          >
            مراجعة
          </Button>
          <Button
            size="md"
            // **لا تسجيلَ قبل أن تُقرأ الورقة** — زرٌّ يُضغط قبل المعاينة توقيعٌ على ورقةٍ بيضاء
            disabled={busy || !ready || preview === null || preview.permanent_exists}
            onClick={() => {
              if (driver === null || preview === null) return;
              const from = preview.starts_at;
              setBusy(true);
              const who = driver.label;
              const which =
                mode === "permanent"
                  ? "«سفير TAXO» الدائم"
                  : mode === "days"
                    ? `${digits(daysText)} يوماً`
                    : plan?.name ?? "";
              recordSubscription({
                driver_id: driver.id,
                plan_id: planId,
                method,
                amount_paid: amount.trim() || null,
                reference: reference.trim() || null,
                days: mode === "days" ? daysValue : null,
                permanent: mode === "permanent",
              })
                // **يقول ماذا وقع بالضبط لا «تمّ بنجاح»** (§39٫١٢٫٥): من،
                // وأيُّ باقة، ومتى يبدأ — من الورقة نفسِها.
                .then(() =>
                  onDone(`سُجّل ${which} لـ${who} — من ${day(from)}`),
                )
                .catch((caught) => {
                  setError(
                    caught instanceof ApiError
                      ? caught.message
                      : "تعذّر التسجيل",
                  );
                  setBusy(false);
                });
            }}
          >
            تأكيد التسجيل
          </Button>
        </div>
      </div>
    </div>
  );
}


/** ورقةُ تأكيد الإلغاء — **تقرأ ما سيقع قبل أن يقع** (شرطُ المالك 2026-09-02).
 *
 * «اعرض عدد الاشتراكات التي ستُلغى وقيمة الردّ الكلّية **قبل** الضغط لا بعده».
 *
 * **والرقمُ من الخلفية لا من هنا**: `previewSubscriptionCancellation` ينادي
 * الدالّةَ التي ينفّذ بها الإلغاءُ نفسُه — **فحسبةٌ في المتصفح كانت ستفترق عن
 * الواقع أوّلَ تعديلٍ في قاعدة التقريب**، وهي §14 بعينها (المالُ يُحسب في
 * الخلفية والواجهةُ تعرض).
 *
 * **ولا زرَّ قبل أن تصل المعاينة**: زرٌّ يُضغط قبل أن يُقرأ الرقمُ يجعل
 * التأكيدَ توقيعاً على ورقةٍ بيضاء.
 */
function CancelModal({
  row,
  onClose,
  onDone,
  onError,
}: {
  row: Subscription;
  onClose: () => void;
  onDone: (message: string) => void;
  onError: (caught: unknown) => void;
}) {
  const [plan, setPlan] = useState<CancellationPlan | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    previewSubscriptionCancellation(row.id)
      .then((found) => {
        if (alive) setPlan(found);
      })
      .catch((caught) => {
        if (alive) onError(caught);
      });
    return () => {
      alive = false;
    };
  }, [row.id, onError]);

  return (
    <Modal title="إلغاء الاشتراك وردُّ ما لم يُستعمل" onClose={onClose}>
      {plan === null ? (
        <Spinner className="mx-auto my-24" />
      ) : (
        <>
          <p className="mb-14 text-12.5 leading-note text-muted">
            الإلغاءُ فوريّ: يخرج الكابتنُ من التوزيع في اللحظة، وتسقط نسبةُ
            عمولته المجمَّدة فيخضع لنسبة سوقه. <b className="text-ink">ولا
            تُمسّ رحلةٌ جارية</b> — عمولتُها مجمَّدةٌ عليها منذ قبولها.
          </p>

          <div className="rounded-14 border border-line bg-surface-2 px-14 py-12">
            <div className="flex items-baseline justify-between gap-10">
              <span className="text-12.5 text-muted">ما سيُلغى</span>
              <span className="text-15 font-bold text-ink">
                {digits(String(plan.cancelled_count))}
              </span>
            </div>
            <div className="mt-8 flex items-baseline justify-between gap-10">
              <span className="text-12.5 text-muted">ما سيُردّ إلى محفظته</span>
              <span className="text-18 font-bold text-ink">
                {money(plan.total_refund, plan.currency)}
              </span>
            </div>
          </div>

          {/* **ولمَ تُعرض الصفوفُ لا العددُ وحدَه**: التجديدُ المبكر يكدّس
              اشتراكاً يبدأ لاحقاً، **ومشرفٌ يقرأ «٢» ولا يعرف أيَّهما** يضغط
              وهو لا يدري أنه يلغي شهراً لم يبدأ بعد. */}
          {plan.lines.length > 1 ? (
            <ul className="mt-10 flex flex-col gap-7">
              {plan.lines.map((line) => (
                <li
                  key={line.subscription_id}
                  className="flex items-center gap-10 rounded-12 border border-line px-13 py-9 text-12"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink">
                      {line.plan_name}
                    </span>
                    <span className="block text-10.5 text-muted">
                      {line.started
                        ? `جارٍ — يُردّ بالتناسب · ينتهي ${day(line.expires_at)}`
                        : `لم يبدأ — يُردّ كاملاً · يبدأ ${day(line.starts_at)}`}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-ink">
                    {money(line.refund, plan.currency)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-14">
            <Field
              label="سبب الإلغاء"
              name="reason"
              placeholder="يدخل سجل التدقيق باسمك ومعه قيمة الردّ"
              value={reason}
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>

          <div className="mt-14 flex gap-10">
            <Button
              size="md"
              variant="secondary"
              className="border-danger text-danger"
              disabled={busy || reason.trim().length < 3}
              onClick={() => {
                setBusy(true);
                cancelSubscription(row.id, reason.trim())
                  .then((result) =>
                    onDone(
                      `أُلغي ${digits(String(result.cancelled_count))} — ورُدّ ${money(result.total_refund, result.currency)}`,
                    ),
                  )
                  .catch((caught) => {
                    onError(caught);
                    setBusy(false);
                  });
              }}
            >
              ألغِ وردَّ المبلغ
            </Button>
            <Button size="md" variant="ghost" onClick={onClose}>
              تراجع
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
