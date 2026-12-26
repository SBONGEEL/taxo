/** **إعداداتُ التوصيل للدولة** — ما يعمل، والرسوم، والأوقات، وما يعتمده المالكُ من قرارات المشرف. **والكتابةُ للمالك وحدَه.**
 *
 * الأرقامُ كلُّها تبدأ صفراً ويضبطها المالك (قرارُه ٢٥/١٢). **وما يصرف من مال TAXO أو يحبس مال الزبون لا يُفتح إلا بسؤالٍ ثانٍ منه** (أمرُه ٢٦/١٢).
 */

import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import type { DeliverySettings, DisputeChoice, StoreDocumentType } from "@/api/delivery-types";
import {
  addStoreDocumentType,
  approveDisputeChoices,
  dropDeliveryScheduled,
  getDeliverySettings,
  getDisputeChoices,
  listStoreDocumentTypes,
  saveDeliverySettings,
  setDeliveryBillingMode,
  setDeliveryCommission,
  setDeliveryServiceFee,
  updateStoreDocumentType,
} from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { useCountry } from "@/lib/country";
import { refreshDeliveryAttention } from "@/lib/delivery-attention";
import { currencyLabel, isZeroAmount, money } from "@/lib/format";
import { useActsAsOwner, useHolds } from "@/lib/permissions";
import { Btn, Card, Chip, Input, Line, Modal, Note, Num, Opt, Page, Seg, Sw, Wait, tell, useAct, useLoad } from "./kit";
import { percent } from "./Stores";
import { date, plain } from "./words";

type Tab = "run" | "fees" | "times" | "choices";
const TABS: { key: Tab; label: string }[] = [
  { key: "run", label: "التشغيل" },
  { key: "fees", label: "الرسوم والعمولة" },
  { key: "times", label: "الأوقات" },
  { key: "choices", label: "قرارات المشرف" },
];

export function DeliverySettingsScreen() {
  const { country } = useCountry();
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab = TABS.find((one) => one.key === asked)?.key ?? "run";
  const { data, error, reload, setData } = useLoad(() => getDeliverySettings(country), [country]);
  if (!data)
    return (
      <Page title="إعدادات التوصيل">
        <Wait error={error} retry={() => void reload()} />
      </Page>
    );
  return (
    <Form
      key={country}
      saved={data}
      country={country}
      tab={tab}
      onTab={(key) => setParams(key === "run" ? {} : { tab: key }, { replace: true })}
      onSaved={(fresh) => {
        setData(fresh);
        void refreshDeliveryAttention(country);
      }}
    />
  );
}

type Draft = Record<string, string | boolean>;
type Field = Extract<keyof DeliverySettings, string>;
/** أرقامُ الخادم أعدادٌ صحيحة، وما عداها نصٌّ كما كُتب */
const WHOLE = new Set<string>([
  "billing_change_notice_days",
  "merchant_accept_timeout_sec",
  "ready_unassigned_alert_min",
  "customer_cash_block_after_undeliverable",
  "dispute_decision_hours",
  "max_open_orders",
  "eta_speed_kmh",
  "eta_window_min",
  "offer_timeout_sec",
]);

function Form({
  saved,
  country,
  tab,
  onTab,
  onSaved,
}: {
  saved: DeliverySettings;
  country: CountryCode;
  tab: Tab;
  onTab: (key: Tab) => void;
  onSaved: (fresh: DeliverySettings) => void;
}) {
  const owner = useActsAsOwner();
  const [draft, setDraft] = useState<Draft>({});
  const [opening, setOpening] = useState(false);
  const { busy, error, act } = useAct();
  const unit = currencyLabel(saved.currency);
  const dirty = Object.keys(draft).length > 0;
  const put = (field: Field, value: string | boolean) =>
    setDraft((old) => {
      const next = { ...old, [field]: value };
      if (String(saved[field]) === String(value)) delete next[field];
      return next;
    });
  const text = (field: Field) => String(draft[field] ?? saved[field] ?? "");
  const on = (field: Field) => Boolean(draft[field] ?? saved[field]);
  const num = (field: Field, name: string, of: string) => (
    <Num value={text(field)} onChange={(next) => put(field, next)} unit={of} label={name} disabled={!owner} />
  );
  const sw = (field: Field, name: string, locked = false) => (
    <Sw on={on(field)} label={name} disabled={!owner || locked} onToggle={() => put(field, !on(field))} />
  );
  const save = () =>
    act(async () => {
      const patch = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, WHOLE.has(key) ? Number(value) : value]));
      onSaved(await saveDeliverySettings(country, patch as Partial<DeliverySettings>));
      setDraft({});
      setOpening(false);
      tell("حُفظت الإعدادات");
    });
  // فتحُ التوصيل للناس ليس حفظاً كغيره
  const press = () => (draft.delivery_enabled === true ? setOpening(true) : void save());

  return (
    <Page
      title="إعدادات التوصيل"
      sub="كل دولة وحدها، والدولة من أعلى الصفحة"
      actions={
        dirty ? (
          <>
            <Btn onClick={() => setDraft({})}>تراجع</Btn>
            <Btn kind="pr" icon="check" busy={busy} onClick={press}>
              احفظ التغييرات
            </Btn>
          </>
        ) : undefined
      }
    >
      <Seg<Tab> value={tab} onPick={onTab} options={TABS} />
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      {owner ? null : <Note icon="lock">للقراءة. المالك وحده يغيّر هذه الأرقام.</Note>}

      {tab === "run" ? (
        <>
          {saved.delivery_enabled ? null : <Note icon="visibility_off">التوصيل مطفأ هنا. لا يراه أحد في التطبيقات.</Note>}
          {saved.gaps.map((gap) => (
            <Note key={gap} tone="wa" icon="warning">
              {plain(gap)}
            </Note>
          ))}
          <div className="half">
            <Card title="ما يعمل">
              <Line title="التوصيل" small="يفتح تطبيقَي الزبون والمتجر، ووضع التوصيل عند الكابتن">
                {sw("delivery_enabled", "التوصيل")}
              </Line>
              <Line title="تسجيل المتاجر" small="يسجّل المتجر بنفسه وتعتمده أنت">
                {sw("merchant_signup_enabled", "تسجيل المتاجر")}
              </Line>
              <Line title="الصيدليات" small="لا تُشغَّل قبل التأكد من شروط بيع الأدوية">
                {sw("pharmacy_enabled", "الصيدليات")}
              </Line>
              <Line title="يسدّد الكابتن قبل عمل اليوم التالي" small="مطفأ حتى تشغّله">
                {sw("driver_settle_before_work_enabled", "السداد قبل العمل")}
              </Line>
              <Line title="تصله رحلات أثناء التوصيل" small="لكل الكباتن. ويُستثنى كابتن بعينه من صفحته">
                {sw("delivery_exception_default", "رحلات أثناء التوصيل")}
              </Line>
            </Card>
            <Card title="الحدود">
              <Line title="سقف النقد مع الكابتن" small="ويُخفض لكابتن بعينه من صفحته">
                {num("driver_cash_exposure_cap_default", "سقف النقد مع الكابتن", unit)}
              </Line>
              <Line title="طلبات الزبون المفتوحة معاً">{num("max_open_orders", "طلبات الزبون المفتوحة معاً", "طلب")}</Line>
              <Line title="يُمنع النقد عن الزبون بعد" small="طلبات لم تُسلَّم بسببه. صفر: لا يُمنع وحده">
                {num("customer_cash_block_after_undeliverable", "يُمنع النقد عن الزبون بعد", "طلب")}
              </Line>
              <Line title="أبعد متجر عن الزبون">{num("delivery_max_distance_km", "أبعد متجر عن الزبون", "كم")}</Line>
              <Line title="نبحث عن كابتن حول المتجر">{num("delivery_dispatch_radius_km", "نبحث عن كابتن حول المتجر", "كم")}</Line>
            </Card>
            <DocumentTypes country={country} />
          </div>
        </>
      ) : null}

      {tab === "fees" ? (
        <>
          <div className="half">
            <Card title="أجر التوصيل، وهو كلّه للكابتن">
              <Line title="الأساسي">{num("delivery_base_fee", "الأجر الأساسي", unit)}</Line>
              <Line title="عن كل كيلومتر">{num("delivery_per_km", "عن كل كيلومتر", unit)}</Line>
              <Line title="لا يقلّ عن">{num("delivery_min_fee", "أقل أجر", unit)}</Line>
              <Line title="لا يزيد على" small="صفر: بلا حد">
                {num("delivery_max_fee", "أعلى أجر", unit)}
              </Line>
            </Card>
            <Income saved={saved} country={country} owner={owner} onSaved={onSaved}>
              <Line title="إبلاغ المتاجر قبل أيّ زيادة">{num("billing_change_notice_days", "إبلاغ المتاجر قبل أيّ زيادة", "يوماً")}</Line>
            </Income>
          </div>
          {[saved.merchant_commission_percent, saved.service_fee_fixed, saved.service_fee_percent].every(isZeroAmount) ? (
            <Note>كلّها صفر: TAXO لا تأخذ شيئاً من المتجر ولا من الزبون.</Note>
          ) : null}
        </>
      ) : null}

      {tab === "times" ? (
        <div className="half">
          <div className="col">
            <Card title="عرض الطلب على الكابتن">
              <Line title="وقت القبول" small="من 7 حتى 60 ثانية">
                {num("offer_timeout_sec", "وقت قبول الكابتن", "ثانية")}
              </Line>
              <Note icon="timer">
                اعتُمدت 20 ثانية: نحو 12 لقراءة المبلغين والمسافتين، والباقي ليقرّر بأمان وهو يقود. وأطول من ذلك يؤخّر الطلب إن لم يردّ.
              </Note>
            </Card>
            <Card title="الوصول المتوقّع">
              <Line title="سرعة الكابتن في المدينة">{num("eta_speed_kmh", "سرعة الكابتن", "كم/س")}</Line>
              <Line title="مدى الوقت المعروض للزبون">{num("eta_window_min", "مدى الوقت المعروض", "دقيقة")}</Line>
            </Card>
          </div>
          <Card title="المتجر والمشرف">
            <Line title="يقبل المتجر خلال" small="ثم يُلغى الطلب ويُبلَّغ الزبون">
              {num("merchant_accept_timeout_sec", "يقبل المتجر خلال", "ثانية")}
            </Line>
            <Line title="ننبّهك إن بقي الطلب جاهزاً بلا كابتن">{num("ready_unassigned_alert_min", "تنبيه الطلب بلا كابتن", "دقيقة")}</Line>
            <Line title="يُقرَّر البلاغ خلال" small="ثم يظهر متأخّراً">
              {num("dispute_decision_hours", "يُقرَّر البلاغ خلال", "ساعة")}
            </Line>
          </Card>
        </div>
      ) : null}

      {tab === "choices" ? <Choices country={country} owner={owner} /> : null}

      {opening ? (
        <Modal title="تفتح التوصيل للناس؟" onClose={() => setOpening(false)}>
          <Note tone="wa" icon="warning">
            يظهر التوصيل فوراً لكل الزبائن والمتاجر والكباتن في هذه الدولة. ويمكنك إطفاؤه من هنا.
          </Note>
          <div className="mf">
            <Btn onClick={() => setOpening(false)}>رجوع</Btn>
            <Btn kind="pr" busy={busy} onClick={() => void save()}>
              نعم، افتحه
            </Btn>
          </div>
        </Modal>
      ) : null}
    </Page>
  );
}

// ------------------------------------------------------------------ ما تأخذه TAXO

function Income({
  saved,
  country,
  owner,
  onSaved,
  children,
}: {
  saved: DeliverySettings;
  country: CountryCode;
  owner: boolean;
  onSaved: (fresh: DeliverySettings) => void;
  children: React.ReactNode;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  const { busy, error, act } = useAct();
  const c = saved.currency;
  const change = (knob: string) =>
    owner ? (
      <Btn small onClick={() => setEdit(knob)}>
        غيّرها
      </Btn>
    ) : null;
  const drop = (knob: string) =>
    act(async () => {
      onSaved(await dropDeliveryScheduled(country, knob));
      tell("أُلغي التغيير القادم");
    });
  const next = (knob: string, at: string | null, what: string) =>
    at ? (
      <Note
        icon="schedule"
        action={
          owner ? (
            <Btn kind="gh" small busy={busy} onClick={() => void drop(knob)}>
              ألغه
            </Btn>
          ) : undefined
        }
      >
        {what} ابتداءً من {date(at)}.
      </Note>
    ) : null;
  const fee = (fixed: string, share: string) =>
    [isZeroAmount(fixed) ? "" : money(fixed, c), isZeroAmount(share) ? "" : percent(share)].filter(Boolean).join(" + ") || money(fixed, c);
  return (
    <Card title="ما تأخذه TAXO">
      <Line title="عمولة المتجر" small={percent(saved.merchant_commission_percent)}>
        {change("commission")}
      </Line>
      {next("commission", saved.next_commission_effective_from, `تصير ${percent(saved.next_commission_percent ?? "0")}`)}
      <Line title="رسم الخدمة على الزبون" small={fee(saved.service_fee_fixed, saved.service_fee_percent)}>
        {change("service_fee")}
      </Line>
      {next(
        "service_fee",
        saved.next_service_fee_effective_from,
        `يصير ${fee(saved.next_service_fee_fixed ?? "0", saved.next_service_fee_percent ?? "0")}`,
      )}
      <Line title="طريقة الدخل من المتاجر" small={MODES.find((one) => one.key === saved.billing_mode)?.label ?? saved.billing_mode}>
        {change("billing_mode")}
      </Line>
      {next(
        "billing_mode",
        saved.next_billing_mode_effective_from,
        `تصير «${MODES.find((one) => one.key === saved.next_billing_mode)?.label ?? ""}»`,
      )}
      <Line title="اشتراك المتجر الشهري" small="يُفتح بعد بناء تحصيله">
        <Chip icon="lock">لاحقاً</Chip>
      </Line>
      {children}
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      {edit ? (
        <EditIncome
          knob={edit}
          saved={saved}
          country={country}
          onClose={() => setEdit(null)}
          onSaved={(fresh) => {
            onSaved(fresh);
            setEdit(null);
            tell("حُفظ");
          }}
        />
      ) : null}
    </Card>
  );
}

const MODES = [
  { key: "commission_only", label: "عمولة من كل طلب", locked: false },
  { key: "free", label: "مجّاناً", locked: false },
  { key: "subscription_only", label: "اشتراك شهري", locked: true },
  { key: "both", label: "عمولة واشتراك", locked: true },
];

function EditIncome({
  knob,
  saved,
  country,
  onClose,
  onSaved,
}: {
  knob: string;
  saved: DeliverySettings;
  country: CountryCode;
  onClose: () => void;
  onSaved: (fresh: DeliverySettings) => void;
}) {
  const [share, setShare] = useState(knob === "commission" ? saved.merchant_commission_percent : saved.service_fee_percent);
  const [fixed, setFixed] = useState(saved.service_fee_fixed);
  const [max, setMax] = useState(saved.service_fee_max);
  const [mode, setMode] = useState(saved.billing_mode);
  const [later, setLater] = useState(true);
  const { busy, error, act } = useAct();
  const wait = saved.billing_change_notice_days;
  const unit = currencyLabel(saved.currency);
  const starts = later && wait > 0 ? new Date(Date.now() + wait * 86_400_000).toISOString() : null;
  const send = () =>
    act(async () => {
      const fresh =
        knob === "commission"
          ? await setDeliveryCommission(country, share || "0", starts)
          : knob === "service_fee"
            ? await setDeliveryServiceFee(country, { fixed: fixed || "0", percent: share || "0", max: max || "0" }, starts)
            : await setDeliveryBillingMode(country, mode, starts);
      onSaved(fresh);
    });
  return (
    <Modal title={knob === "commission" ? "عمولة المتجر" : knob === "service_fee" ? "رسم الخدمة على الزبون" : "طريقة الدخل من المتاجر"} onClose={onClose}>
      {knob === "commission" ? <Input label="من ثمن الأصناف" value={share} onChange={setShare} unit="%" numeric /> : null}
      {knob === "service_fee" ? (
        <div className="ops c3">
          <Input label="مبلغ ثابت" value={fixed} onChange={setFixed} unit={unit} numeric />
          <Input label="ونسبة" value={share} onChange={setShare} unit="%" numeric />
          <Input label="لا يزيد على" value={max} onChange={setMax} unit={unit} numeric />
        </div>
      ) : null}
      {knob === "billing_mode" ? (
        <div className="ops">
          {MODES.map((one) => (
            <Opt key={one.key} on={mode === one.key} onPick={() => setMode(one.key)} title={one.label} locked={one.locked} small={one.locked ? "لاحقاً، بعد بناء تحصيله" : undefined} />
          ))}
        </div>
      ) : null}
      {wait > 0 ? (
        <div>
          <span className="fl">متى يسري؟</span>
          <div className="ops c2 k2">
            <Opt on={later} onPick={() => setLater(true)} title={starts ? `من ${date(starts)}` : "بعد مدّة الإبلاغ"} small="بعد مدّة إبلاغ المتاجر" />
            <Opt on={!later} onPick={() => setLater(false)} title="الآن" small="على الطلبات الجديدة وحدها" />
          </div>
        </div>
      ) : (
        <Note>يسري الآن على الطلبات الجديدة وحدها.</Note>
      )}
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn kind="pr" busy={busy} onClick={() => void send()}>
          احفظ
        </Btn>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ قراراتُ المشرف

const GROUPS: { title: string; has: (choice: DisputeChoice) => boolean }[] = [
  { title: "لم يُسلَّم والدفع نقداً", has: (choice) => choice.kind === "undeliverable" && choice.payment_method !== "wallet" },
  { title: "لم يُسلَّم والدفع من المحفظة", has: (choice) => choice.kind === "undeliverable" && choice.payment_method === "wallet" },
  { title: "ألغى المتجر والكابتن في الطريق", has: (choice) => choice.kind === "merchant_cancel" },
];

function Choices({ country, owner }: { country: CountryCode; owner: boolean }) {
  const list = useLoad(() => getDisputeChoices(country), [country]);
  const [ask, setAsk] = useState<DisputeChoice | null>(null);
  const { busy, error, act } = useAct();
  const all = list.data;
  if (!all) return <Wait error={list.error} retry={() => void list.reload()} />;
  const set = (choice: DisputeChoice, open: boolean) =>
    act(async () => {
      const approved = all.filter((one) => !one.always_on && (one.key === choice.key ? open : one.approved)).map((one) => one.key);
      list.setData(await approveDisputeChoices(country, approved));
      setAsk(null);
      tell(open ? "صار متاحاً للمشرف" : "أُقفل أمام المشرف");
    });
  return (
    <>
      <Note icon="gavel">
        ما تعتمده هنا يظهر للمشرف حين يقرّر. وما لا تعتمده يبقى مقفلاً أمامه. {owner ? "" : "المالك وحده يعتمد."}
      </Note>
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="half">
        {GROUPS.map((group) => (
          <Card key={group.title} title={group.title}>
            {all.filter(group.has).map((choice) => (
              <Line key={choice.key} title={plain(choice.title)}>
                {choice.always_on ? (
                  <Chip tone="ok" icon="check">
                    يعمل دائماً
                  </Chip>
                ) : (
                  <Sw
                    on={choice.approved}
                    label={plain(choice.title)}
                    disabled={!owner || busy}
                    onToggle={() => (choice.approved ? void set(choice, false) : setAsk(choice))}
                  />
                )}
              </Line>
            ))}
          </Card>
        ))}
      </div>
      {ask ? (
        <Modal title="تعتمد هذا القرار؟" onClose={() => setAsk(null)}>
          <b>{plain(ask.title)}</b>
          <Note tone="wa" icon="payments">
            بعد اعتماده يستطيع المشرف أن يصرف به من مال TAXO، أو يأخذ به من مال المتجر أو الزبون، في كل طلب يقرّر فيه. ويمكنك إقفاله من هنا.
          </Note>
          <div className="mf">
            <Btn onClick={() => setAsk(null)}>رجوع</Btn>
            <Btn kind="pr" busy={busy} onClick={() => void set(ask, true)}>
              اعتمده
            </Btn>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------ وثائقُ المتاجر

function DocumentTypes({ country }: { country: CountryCode }) {
  const mayWrite = useHolds("settings.write") === true;
  const list = useLoad(() => listStoreDocumentTypes(country), [country]);
  const [edit, setEdit] = useState<StoreDocumentType | "new" | null>(null);
  return (
    <Card
      title="وثائق المتجر المطلوبة"
      end={
        mayWrite ? (
          <Btn small onClick={() => setEdit("new")}>
            أضف وثيقة
          </Btn>
        ) : undefined
      }
    >
      {!list.data ? (
        <Wait error={list.error} retry={() => void list.reload()} />
      ) : (
        list.data.map((type) => (
          <Line key={type.id} title={type.name} small={type.is_active ? (type.required ? "إلزامية" : "اختيارية") : "متوقّفة، لا تُطلب"}>
            {mayWrite ? (
              <Btn small onClick={() => setEdit(type)}>
                عدّل
              </Btn>
            ) : null}
          </Line>
        ))
      )}
      {edit ? (
        <EditDocument
          type={edit === "new" ? null : edit}
          country={country}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            tell("حُفظت الوثيقة");
            void list.reload();
          }}
        />
      ) : null}
    </Card>
  );
}

function EditDocument({
  type,
  country,
  onClose,
  onSaved,
}: {
  type: StoreDocumentType | null;
  country: CountryCode;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(type?.name ?? "");
  const [required, setRequired] = useState(type?.required ?? false);
  const [active, setActive] = useState(type?.is_active ?? true);
  const { busy, error, act } = useAct();
  const save = () =>
    act(async () => {
      // المفتاحُ داخليٌّ لا يراه أحد، ولا يتكرّر
      if (type) await updateStoreDocumentType(type.id, { name: name.trim(), required, is_active: active });
      else await addStoreDocumentType({ country_code: country, key: `doc_${Date.now().toString(36)}`, name: name.trim(), required });
      onSaved();
    });
  return (
    <Modal title={type ? "عدّل الوثيقة" : "وثيقة جديدة"} onClose={onClose}>
      <Input label="اسمها كما يراه المتجر" value={name} onChange={setName} />
      <div>
        <Line title="إلزامية" small="لا يُعتمد المتجر بدونها">
          <Sw on={required} label="إلزامية" onToggle={() => setRequired((value) => !value)} />
        </Line>
        {type ? (
          <Line title="تُطلب من المتاجر" small="إيقافها لا يحذف ما رُفع">
            <Sw on={active} label="تُطلب من المتاجر" onToggle={() => setActive((value) => !value)} />
          </Line>
        ) : null}
      </div>
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn kind="pr" disabled={name.trim().length < 2} busy={busy} onClick={() => void save()}>
          {name.trim().length < 2 ? "اكتب الاسم" : "احفظ"}
        </Btn>
      </div>
    </Modal>
  );
}
