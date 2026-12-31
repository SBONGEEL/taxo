/** **«الفئات والتسعيرة»** — صفحةٌ واحدةٌ بدل «التسعيرة» و«فئات الرحلة» (أمرُ المالك ١٩/١٢ «فئات الأردن» §٢–٣، المعاينة
 *  WnSHxDoyLNz3JYaHteAMyp بموافقته).
 *
 * - **تبويبٌ لكلِّ دولة**، **والأرقامُ من القاعدة** (`GET /admin/category-board`) لا من المعاينة.
 * - **بطاقةٌ لكلِّ فئة**: أسعارُها نهاراً وليلاً، وكباتنُها ومركباتُها، والطُّرزُ المقترحة، و«تعديل» و«إطفاء/إشعال» و«تراجع» و«السجلّ».
 * - **شاشةُ تأكيدٍ قبل كلِّ تغيير** تعرض الأثر: كم كابتناً ومركبةً ينتقل، وإلى أين، والسعرُ قبل ⇐ بعد.
 * - **سجلٌّ لكلِّ تغيير، و«تراجع»** يعيد الأسعارَ والظهورَ والمركباتِ المنقولة.
 * - **المركباتُ المنتظرة مجمّعةً بالطراز والسنة**، بقرارٍ واحدٍ لكلِّ مجموعة، **والتجربةُ مخفيّةٌ إلا بـ«إظهار التجربة» للمالك**.
 *
 * **ولا حسابَ هنا**: كلُّ رقمٍ يُرسم كما وصل من الخلفية. **ولا حذف**: الإطفاءُ إخفاءٌ يُتراجع عنه.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { ApiError } from "@/api/client";
import {
  decidePendingGroup,
  getCategoryBoard,
  getCategoryLog,
  getRetireImpact,
  getUndoImpact,
  listPricing,
  listRideCategories,
  listPendingGroups,
  restoreCategory,
  retireCategory,
  undoCategoryChange,
} from "@/api/endpoints";
import type {
  BoardCategory,
  BoardPrices,
  CategoryBoard,
  CategoryChange,
  CountryCode,
  PendingGroup,
  PricingRule,
  RetireImpact,
  RideCategory,
  UndoImpact,
} from "@/api/types";
import { CancellationFees } from "@/components/CancellationFees";
import { GuardBanner } from "@/components/GuardBanner";
import { PriceExperiments } from "@/components/PriceExperiments";
import { RiderPlans } from "@/components/RiderPlans";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Checkbox, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { useCountryConfig } from "@/lib/config";
import { useCountries } from "@/lib/countries";
import { useCountry } from "@/lib/country";
import { FormErrors, useFormError } from "@/lib/form-errors";
import { moment } from "@/lib/format";
import { useSession } from "@/lib/session";
import { Icon } from "@/taxo2/Icon";
import { CategoryCard as PriceEditor, DisplayDecimalsCard } from "@/screens/Pricing";
import type { PriceDiff } from "@/screens/Pricing";
import { CategoryCard as CategoryDetails, CreateCategory, ReviewPanel } from "@/screens/RideCategories";

/** **شاشةُ التأكيد** — ما سيحدث بكلماتٍ وأرقام، وزرُّ التأكيد باسم الفعل. */
interface Pending {
  title: string;
  body: ReactNode;
  action: string;
  run: () => Promise<string>;
}

const NUM = "tabular-nums";

/** رقمٌ كما وصل، **من اليسار** وسط العربيّة — أو «—» لغيابه */
function N({ children }: { children: string | number | null | undefined }) {
  const text = children === null || children === undefined || children === "" ? "—" : String(children);
  return (
    <bdi dir="ltr" className={`${NUM} font-bold`}>
      {text}
    </bdi>
  );
}

function errorText(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}

export function CategoriesPricingScreen() {
  const { country, setCountry } = useCountry();
  const { rows: countries } = useCountries();
  const { isAdmin } = useSession();
  // **تجميدُ التسعير** يوقف كتابةَ الأسعار — والإطفاءُ والإشعالُ والتراجعُ عن الأسعار تمرّ بالحارس نفسِه في الخلفية
  const frozen = useCountryConfig(country)?.features.pricing_writes_enabled === false;
  const form = useFormError();
  const [done, setDone] = useState<string | null>(null);
  const [board, setBoard] = useState<CategoryBoard | null>(null);
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [rows, setRows] = useState<RideCategory[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [logOf, setLogOf] = useState<BoardCategory | null>(null);
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  // **تأكيدُ حفظ الأسعار** يُنتظر من داخل المحرّر — فوعدُه يُحفظ هنا ويُحلّ بزرَّي الشاشة
  const answer = useRef<((yes: boolean) => void) | null>(null);

  const load = useCallback(async () => {
    const [next, nextRules, nextRows] = await Promise.all([
      getCategoryBoard(country),
      listPricing(country),
      listRideCategories(country),
    ]);
    setBoard(next);
    setRules(nextRules);
    setRows(nextRows);
  }, [country]);

  useEffect(() => {
    setBoard(null);
    setEditing(null);
    load().catch((caught) => form.capture(caught, "تعذّر قراءة الفئات والتسعيرة"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const finished = (message: string) => {
    setDone(message);
    form.clear();
    setNonce((value) => value + 1);
    void load().catch((caught) => form.capture(caught, "تعذّر التحديث"));
  };

  async function confirmRun() {
    if (!pending) return;
    setBusy(true);
    try {
      const message = await pending.run();
      setPending(null);
      // **تأكيدُ الأسعار لا يكتب هنا**: يُجيب المحرّرَ فيحفظ هو، ويُبلغ بعد حفظه — فلا تحديثَ يسبق الحفظ
      if (message) finished(message);
    } catch (caught) {
      setPending(null);
      form.capture(caught, "تعذّر التنفيذ");
    }
    setBusy(false);
  }

  /** **إطفاء**: الأثرُ من الخلفية أوّلاً، ثمّ شاشةُ التأكيد بأرقامه */
  async function askRetire(card: BoardCategory, moveTo?: string | null) {
    try {
      const impact = await getRetireImpact(country, card.key, moveTo);
      setPending(retireSheet(country, impact, (target) => void askRetire(card, target)));
    } catch (caught) {
      form.capture(caught, "تعذّر حسابُ الأثر");
    }
  }

  function askRestore(card: BoardCategory) {
    setPending({
      title: `إشعالُ «${card.name}» — هذا ما سيحدث`,
      action: "تأكيد الإشعال",
      body: (
        <>
          <Facts
            rows={[
              ["تظهر للركّاب", "في اختيار الفئة من أوّل فتحٍ للتطبيق"],
              ["بأسعارها", card.prices ? `فتح ${card.prices.day.base_fare} · الكيلو ${card.prices.day.price_per_km}` : "لا أسعار — يُرفض الإشعال"],
            ]}
          />
          <p className="mt-10 text-12 leading-note text-muted">
            لا تنتقل مركبةٌ إليها بالإشعال. والمركباتُ التي نُقلت منها عند إطفائها تعود بزرّ «تراجع» عن ذلك الإطفاء.
          </p>
        </>
      ),
      run: async () => {
        await restoreCategory(country, card.key);
        return `أُشعلت «${card.name}»`;
      },
    });
  }

  async function askUndo(card: BoardCategory) {
    if (!card.last_change) return;
    try {
      const impact = await getUndoImpact(card.last_change.id);
      setPending(undoSheet(impact));
    } catch (caught) {
      form.capture(caught, "تعذّر حسابُ أثر التراجع");
    }
  }

  const confirmPrices = (card: BoardCategory) => (diffs: PriceDiff[]) =>
    new Promise<boolean>((resolve) => {
      answer.current = resolve;
      setPending({
        title: `أسعارُ «${card.name}» — هذا ما سيتغيّر`,
        action: "تأكيد الحفظ",
        body: (
          <>
            <div className="grid gap-6">
              {diffs.map((row) => (
                <div key={row.label} className="flex flex-wrap items-center gap-8 rounded-12 bg-surface-2 px-12 py-8 text-12.5">
                  <span className="flex-1">{row.label}</span>
                  <N>{row.before}</N>
                  <span aria-hidden="true">⇐</span>
                  <N>{row.after}</N>
                </div>
              ))}
            </div>
            <p className="mt-10 text-12 leading-note text-muted">
              يحكم الطلباتِ القادمة وحدَها — الرحلاتُ الجاريةُ والمحجوزةُ تكمل بسعرها. ويُكتب في السجلّ قبل ⇐ بعد، و«تراجع» يعيده.
              لا كباتنَ ولا مركباتٍ تنتقل.
            </p>
          </>
        ),
        run: async () => {
          answer.current?.(true);
          answer.current = null;
          return "";
        },
      });
    });

  function closeSheet() {
    if (answer.current) {
      answer.current(false);
      answer.current = null;
    }
    setPending(null);
  }

  const cards = board?.categories ?? [];
  const live = cards.filter((card) => card.is_active);
  const off = cards.filter((card) => !card.is_active);
  const economyRetired = cards.some((card) => card.key === "economy" && !card.is_active);

  return (
    <FormErrors value={form.field}>
      <Shell
        title="الفئات والتسعيرة"
        subtitle="كلُّ فئةٍ بأسعارها وكباتنها في بطاقةٍ واحدة. الإطفاءُ إخفاءٌ لا حذف، وكلُّ تغييرٍ له «تراجع»."
        actions={
          isAdmin ? (
            <Button size="sm" onClick={() => setCreating((value) => !value)}>
              {creating ? "إغلاق" : "إضافة فئة"}
            </Button>
          ) : null
        }
      >
        <GuardBanner on={frozen} title="التسعيرُ مجمَّد">
          لا تُكتب أسعارٌ حتى يُرفع التجميد من «الإعدادات». <b className="text-ink">والرحلاتُ تُسعَّر بالصفوف القائمة كما هي.</b>
        </GuardBanner>
        <ErrorNote message={form.message} />
        <SuccessNote message={done} />

        <nav aria-label="الدولة" className="mt-12 flex flex-wrap gap-6">
          {(countries ?? [{ country_code: country, name: country }]).map((row) => {
            const on = row.country_code === country;
            return (
              <button
                key={row.country_code}
                type="button"
                aria-pressed={on}
                onClick={() => setCountry(row.country_code as CountryCode)}
                className={`min-h-44 rounded-full border px-18 text-14 font-semibold ${on ? "border-ink bg-ink text-bg" : "border-line text-ink"}`}
              >
                {row.name}
              </button>
            );
          })}
        </nav>

        {/* **رسومُ الإلغاء في مكانٍ واحد** (أمرُ المالك ٣١/١٢) — فوق الفئات، فيُرى الحالُ الآن بلا تمرير */}
        <CancellationFees country={country} />

        {board === null ? (
          <Spinner className="mx-auto my-38" />
        ) : (
          <>
            {/* **الإضافةُ والتعديلُ داخل قسم الفئات** — «الموضوعات» تعرض قسماً واحداً، فمحرّرٌ في قسمٍ وحدَه اختفى خلف لسانه (قِيس محلّيّاً) */}
            <section aria-label="فئات الدولة" className="mt-14">
              <h2 className="mb-10 text-15 font-bold text-ink">فئاتُ الدولة</h2>
              {creating ? (
                <div className="mb-14">
                  <CreateCategory
                    country={country}
                    onSaved={(message) => {
                      setCreating(false);
                      finished(message);
                    }}
                    onError={(caught) => form.capture(caught, "تعذّر الحفظ")}
                  />
                </div>
              ) : null}
              <div className="grid gap-14" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))" }}>
              {[...live, ...off].map((card) => (
                <BoardCard
                  key={card.key}
                  card={card}
                  canEdit={isAdmin}
                  editing={editing === card.key}
                  onEdit={() => setEditing((value) => (value === card.key ? null : card.key))}
                  onToggle={() => (card.is_active ? void askRetire(card) : askRestore(card))}
                  onUndo={() => void askUndo(card)}
                  onLog={() => setLogOf(card)}
                />
              ))}
              </div>

            {editing ? (
              <EditPanel
                key={`${editing}-${nonce}`}
                country={country}
                card={cards.find((card) => card.key === editing)!}
                rule={rules.find((rule) => rule.vehicle_category === editing)}
                row={rows.find((row) => row.key === editing)}
                isAdmin={isAdmin}
                frozen={frozen}
                premiumAllowed={!economyRetired}
                confirm={confirmPrices(cards.find((card) => card.key === editing)!)}
                onClose={() => setEditing(null)}
                onDone={finished}
                onError={(caught) => form.capture(caught, "تعذّر الحفظ")}
              />
            ) : null}
            </section>

            <PendingGroups
              key={`${country}-${nonce}`}
              country={country}
              board={board}
              canEdit={isAdmin}
              onAsk={setPending}
              onError={(caught) => form.capture(caught, "تعذّر قراءة المركبات المنتظرة")}
            />
          </>
        )}

        <div className="mt-16 rounded-16 border border-line bg-surface p-18 text-12 leading-note text-muted">
          <h2 className="mb-6 text-14 font-bold text-ink">كيف تُحسب الأجرة</h2>
          <p>
            <b className="text-ink">الأجرةُ المقدَّرة = فتح العدّاد + (الكيلومترات × الكيلو) + (الدقائق × الدقيقة) + (المحطات × رسم المحطة)</b>،
            ولا تنزل عن «أدنى أجرة». ثمّ يُضاف عند الإنهاء ما لا يُعرف قبله: انتظارُ المحطات والوقفاتُ وانتظارُ الوصول. وبين بداية الليل
            ونهايته بتوقيت الدولة تُحسب بأرقام الليل. ونسبةُ العمولة ونطاقُها في «الإعدادات» لا هنا.
          </p>
        </div>
        <DisplayDecimalsCard country={country} canEdit={isAdmin} />
        <PriceExperiments onError={(message) => form.setMessage(message)} isAdmin={isAdmin} />
        <RiderPlans onError={(message) => form.setMessage(message)} isAdmin={isAdmin} />

        {pending ? (
          <Modal title={pending.title} onClose={closeSheet} wide>
            {pending.body}
            <div className="mt-14 flex flex-wrap gap-8">
              <Button size="md" loading={busy} onClick={() => void confirmRun()}>
                {pending.action}
              </Button>
              <Button size="md" variant="ghost" disabled={busy} onClick={closeSheet}>
                إلغاء
              </Button>
            </div>
          </Modal>
        ) : null}

        {logOf ? <LogSheet country={country} card={logOf} onClose={() => setLogOf(null)} /> : null}
      </Shell>
    </FormErrors>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <div className="grid gap-8" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-14 bg-surface-2 p-12">
          <span className="block text-12 text-muted">{label}</span>
          <span className="text-14 font-bold text-ink">{value}</span>
        </div>
      ))}
    </div>
  );
}

function retireSheet(country: CountryCode, impact: RetireImpact, pickTarget: (key: string) => void): Pending {
  const before = impact.price_before?.day;
  const after = impact.price_after?.day;
  return {
    title: `إطفاءُ «${impact.name}» — هذا ما سيحدث`,
    action: "تأكيد الإطفاء",
    body: (
      <>
        <Facts
          rows={[
            [
              "ينتقل",
              impact.moves_vehicles ? (
                <>
                  <N>{impact.captains_real}</N> كابتن · <N>{impact.vehicles_real}</N> مركبة
                </>
              ) : (
                "لا مركبات — كباتنُها يأخذونها بشروطها"
              ),
            ],
            ["إلى", impact.move_to_name ? `«${impact.move_to_name}»` : "—"],
            [
              "ما يدفعه من كان يطلبها",
              after ? (
                <>
                  فتح <N>{before?.base_fare}</N> ⇐ <N>{after.base_fare}</N> · الكيلو <N>{before?.price_per_km}</N> ⇐ <N>{after.price_per_km}</N>
                </>
              ) : (
                "لا تُطلب بعد الآن"
              ),
            ],
          ]}
        />
        {impact.choices.length > 1 ? (
          <div className="mt-10 max-w-xs">
            <Select label="تنتقل المركباتُ إلى" value={impact.move_to ?? ""} onChange={(event) => pickTarget(event.target.value)}>
              {impact.choices.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <p className="mt-10 text-12 leading-note text-muted">
          الرحلاتُ الجاريةُ والمحجوزةُ تكمل بسعرها. الفئةُ تُخفى ولا تُحذف، وفئةُ كلِّ مركبةٍ السابقةُ تُحفظ لزرّ «تراجع».
          {impact.vehicles_test ? (
            <>
              {" "}
              حساباتُ التجربة (<N>{impact.vehicles_test}</N> مركبة) تنتقل أيضاً ولا تُعدّ أعلاه.
            </>
          ) : null}
        </p>
      </>
    ),
    run: async () => {
      await retireCategory(country, impact.category_key, impact.move_to);
      return `أُطفئت «${impact.name}»${impact.moves_vehicles ? ` ونُقلت مركباتُها إلى «${impact.move_to_name}»` : ""}`;
    },
  };
}

const PRICE_NAMES: Record<string, string> = {
  base_fare: "فتح العدّاد",
  price_per_km: "الكيلو",
  price_per_min: "الدقيقة",
  minimum_fare: "أدنى أجرة",
  cancellation_fee: "رسوم الإلغاء",
  stop_price_per_min: "انتظار/د",
  night_start: "يبدأ الليل",
  night_end: "ينتهي الليل",
  night_base_fare: "فتح العدّاد ليلاً",
  night_price_per_km: "الكيلو ليلاً",
  night_price_per_min: "الدقيقة ليلاً",
  night_minimum_fare: "أدنى أجرة ليلاً",
  night_wait_price_per_min: "انتظار/د ليلاً",
  economy_premium_percent: "أغلى من الاقتصادي ٪",
  is_active: "الظهور",
};

function shown(value: unknown): string {
  if (value === true) return "مشتعلة";
  if (value === false) return "مطفأة";
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.join("، ") || "—";
  return String(value);
}

function undoSheet(impact: UndoImpact): Pending {
  const change = impact.change;
  const rows: [string, ReactNode][] = [];
  if (impact.prices_back) {
    const now = { ...(impact.price_now?.day ?? {}), ...(impact.price_now?.night ?? {}) } as Record<string, unknown>;
    for (const [key, value] of Object.entries(impact.prices_back)) {
      rows.push([
        PRICE_NAMES[key] ?? key,
        <>
          <N>{shown(now[key] ?? change.after[key])}</N> ⇐ <N>{shown(value)}</N>
        </>,
      ]);
    }
  }
  if (impact.visibility_back !== null) rows.push(["الظهور", impact.visibility_back ? "تعود مشتعلة" : "تعود مطفأة"]);
  if (impact.vehicles_back_real || impact.vehicles_back_test || change.kind === "retired" || change.kind === "vehicles") {
    rows.push([
      "تعود",
      <>
        <N>{impact.vehicles_back_real}</N> مركبة{impact.back_to ? ` إلى «${impact.back_to_name ?? impact.back_to}»` : ""}
      </>,
    ]);
  }
  if (change.kind === "edited") {
    for (const [key, value] of Object.entries(change.before)) rows.push([key, <N key={key}>{shown(value)}</N>]);
  }
  return {
    title: `تراجعٌ عن: ${change.summary}`,
    action: "تأكيد التراجع",
    body: (
      <>
        <Facts rows={rows.length ? rows : [["لا أثر", "لا شيءَ يعود"]]} />
        <p className="mt-10 text-12 leading-note text-muted">
          {impact.vehicles_skipped ? (
            <>
              <N>{impact.vehicles_skipped}</N> مركبةً غيّر مشرفٌ فئتَها بعد ذلك فلا تُعاد — قرارُه الأحدثُ يحكم.{" "}
            </>
          ) : null}
          {impact.vehicles_back_test ? (
            <>
              ومعها <N>{impact.vehicles_back_test}</N> مركبةَ تجربة.{" "}
            </>
          ) : null}
          ويُكتب التراجعُ في السجلّ، ولا يُتراجع عن تغييرٍ مرّتين.
        </p>
      </>
    ),
    run: async () => {
      await undoCategoryChange(change.id);
      return `تُرُوجع عن: ${change.summary}`;
    },
  };
}

function PriceBox({ label, prices, night }: { label: string; prices: BoardPrices | null; night: boolean }) {
  const part = prices ? (night ? prices.night : prices.day) : null;
  const get = (day: string, nightKey: string) => (part ? (night ? part[nightKey] : part[day]) : null);
  const window = prices && night && prices.night.night_start ? ` ${prices.night.night_start}–${prices.night.night_end}` : "";
  return (
    <div className="flex flex-col gap-6 rounded-14 bg-surface-2 px-12 py-10">
      <span className="text-11.5 font-semibold text-muted">
        {label}
        <bdi dir="ltr">{window}</bdi>
      </span>
      {[
        ["فتح العدّاد", get("base_fare", "night_base_fare")],
        ["الكيلو", get("price_per_km", "night_price_per_km")],
        ["انتظار/د", get("stop_price_per_min", "night_wait_price_per_min")],
      ].map(([name, value]) => (
        <span key={name} className="flex justify-between text-12.5">
          <span>{name}</span>
          <N>{night && !window ? null : value}</N>
        </span>
      ))}
    </div>
  );
}

function BoardCard({
  card,
  canEdit,
  editing,
  onEdit,
  onToggle,
  onUndo,
  onLog,
}: {
  card: BoardCategory;
  canEdit: boolean;
  editing: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onUndo: () => void;
  onLog: () => void;
}) {
  const state = card.is_active ? (card.is_base ? "أساسيّة · مشتعلة" : "مشتعلة") : "مطفأة";
  const sub = card.last_change
    ? `${card.last_change.summary} · ${moment(card.last_change.created_at)}`
    : card.description ?? (card.is_builtin ? "مدمجة" : "");
  const undoable = Boolean(card.last_change?.undoable);
  return (
    <article
      className={`flex flex-col gap-14 rounded-20 border bg-surface p-18 ${card.is_base ? "border-ink" : "border-line"} ${card.is_active ? "" : "opacity-80"}`}
    >
      <div className="flex items-center gap-10">
        {/* **السيارةُ داخل مربّعها** — صورةُ الفئة أعرضُ من أيقونة، وبلا قصٍّ غطّت اسمَ الفئة (قِيس على المكدّس المحلّيّ) */}
        <span aria-hidden="true" className="grid h-40 w-54 shrink-0 place-items-center overflow-hidden rounded-12 bg-surface-2" style={{ fontSize: 22 }}>
          <Icon name={card.icon} art car={card.key} />
        </span>
        <div className="min-w-0 flex-1">
          {/* **عنوانٌ بدوره لا بوسمه**: «الموضوعات» (`Topics.tsx`) تجعل كلَّ بطاقةٍ فيها h2/h3 لساناً في رأس الصفحة — فصار اسمُ كلِّ فئةٍ لساناً */}
          <p role="heading" aria-level={3} className="text-17 font-bold text-ink">
            {card.name}
          </p>
          <p className="mt-2 truncate text-12 text-muted" title={sub}>
            {sub}
          </p>
        </div>
        <span
          className={`rounded-full border px-10 py-5 text-12 font-bold ${card.is_active ? "border-ok text-ok" : "border-line text-muted"}`}
        >
          {state}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-8">
        <PriceBox label="نهاراً" prices={card.prices} night={false} />
        <PriceBox label="ليلاً" prices={card.prices} night />
      </div>

      <div className="flex flex-wrap gap-6 text-12.5">
        <span className="rounded-10 border border-line px-10 py-6">
          <N>{card.captains_real}</N> كابتن
        </span>
        <span className="rounded-10 border border-line px-10 py-6">
          <N>{card.vehicles_real}</N> مركبة
        </span>
        <span className="rounded-10 border border-line px-10 py-6">
          أدنى أجرة <N>{card.prices?.day.minimum_fare}</N>
        </span>
      </div>

      <div className="flex flex-col gap-6">
        <span className="text-11.5 font-semibold text-muted">مركباتٌ مقترحةٌ لها</span>
        <div className="flex flex-wrap gap-6">
          {/* **ثمانيةٌ ثمّ «+العدد»** — قائمةُ «مريح» على قاعدة التطوير ثلاثون طرازاً طوّلت البطاقةَ أضعافَ أخواتها؛ والكاملةُ في «تعديل» */}
          {(card.suggest_models.length ? card.suggest_models.slice(0, 8) : ["لا طُرزَ مكتوبة"]).map((model) => (
            <span key={model} className="rounded-full bg-surface-2 px-10 py-5 text-12">
              {model}
            </span>
          ))}
          {card.suggest_models.length > 8 ? (
            <span className="rounded-full border border-line px-10 py-5 text-12 text-muted" title={card.suggest_models.slice(8).join("، ")}>
              <N>{`+${card.suggest_models.length - 8}`}</N>
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-6 border-t border-line pt-12">
        {canEdit ? (
          <>
            <Button size="md" variant={editing ? "secondary" : "ghost"} className="flex-1" onClick={onEdit}>
              {editing ? "إغلاق" : "تعديل"}
            </Button>
            <Button size="md" variant="ghost" className="flex-1" onClick={onToggle}>
              {card.is_active ? "إطفاء" : "إشعال"}
            </Button>
            <Button size="md" variant={undoable ? "primary" : "ghost"} className="flex-1" disabled={!undoable} onClick={onUndo}>
              تراجع
            </Button>
          </>
        ) : null}
        <Button size="md" variant="ghost" className="flex-1" onClick={onLog}>
          السجلّ
        </Button>
      </div>
    </article>
  );
}

function EditPanel({
  country,
  card,
  rule,
  row,
  isAdmin,
  frozen,
  premiumAllowed,
  confirm,
  onClose,
  onDone,
  onError,
}: {
  country: CountryCode;
  card: BoardCategory;
  rule: PricingRule | undefined;
  row: RideCategory | undefined;
  isAdmin: boolean;
  frozen: boolean;
  premiumAllowed: boolean;
  confirm: (rows: PriceDiff[]) => Promise<boolean>;
  onClose: () => void;
  onDone: (message: string) => void;
  onError: (caught: unknown) => void;
}) {
  return (
    <div role="region" aria-label={`تعديل ${card.name}`} className="mt-14 rounded-20 border-2 border-ink bg-surface p-18">
      <div className="mb-12 flex items-center gap-10">
        <h2 className="flex-1 text-16 font-bold text-ink">تعديلُ «{card.name}»</h2>
        <Button size="sm" variant="ghost" onClick={onClose}>
          إغلاق
        </Button>
      </div>
      <div className="grid gap-16 lg:grid-cols-2">
        <PriceEditor
          country={country}
          category={card.key}
          rule={rule}
          isAdmin={isAdmin}
          frozen={frozen}
          label={card.name}
          premiumAllowed={premiumAllowed}
          allowDelete={false}
          confirm={confirm}
          onDone={(message) => {
            if (message) onDone(message);
          }}
          onError={onError}
        />
        {row ? <CategoryDetails row={row} hideToggle onSaved={onDone} onError={onError} /> : null}
      </div>
    </div>
  );
}

function LogSheet({ country, card, onClose }: { country: CountryCode; card: BoardCategory; onClose: () => void }) {
  const [rows, setRows] = useState<CategoryChange[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    getCategoryLog(country, card.key)
      .then(setRows)
      .catch((caught) => setFailure(errorText(caught, "تعذّر قراءة السجلّ")));
  }, [country, card.key]);
  const diff = (change: CategoryChange) =>
    Object.keys({ ...change.before, ...change.after })
      .filter((key) => key !== "move_to")
      .map((key) => `${PRICE_NAMES[key] ?? key} ${shown(change.before[key])} ⇐ ${shown(change.after[key])}`)
      .join(" · ") + (change.moved_count ? ` · ${change.moved_count} مركبة` : "");
  return (
    <Modal title={`سجلّ «${card.name}»`} onClose={onClose} wide>
      {failure ? <p className="text-12 text-danger">{failure}</p> : null}
      {rows === null && !failure ? <Spinner className="my-12" /> : null}
      {rows && rows.length === 0 ? <p className="text-12 text-muted">لا تغييرَ مسجَّلٌ لهذه الفئة بعد.</p> : null}
      <div className="grid max-h-[60vh] gap-8 overflow-auto">
        {(rows ?? []).map((change) => (
          <div key={change.id} className="grid gap-4 rounded-14 bg-surface-2 px-12 py-10 text-12.5" style={{ gridTemplateColumns: "minmax(90px, 130px) minmax(0, 1fr)" }}>
            <bdi dir="ltr" className={`${NUM} text-muted`}>
              {moment(change.created_at)}
            </bdi>
            <span>
              <b>{change.actor_name ?? "مشرف"}</b> · {change.summary}
              {change.undone_at ? <span className="text-muted"> · تُرُوجع عنه</span> : null}
            </span>
            <span />
            <bdi dir="ltr" className={`${NUM} text-muted`} style={{ unicodeBidi: "plaintext" }}>
              {diff(change)}
            </bdi>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function PendingGroups({
  country,
  board,
  canEdit,
  onAsk,
  onError,
}: {
  country: CountryCode;
  board: CategoryBoard;
  canEdit: boolean;
  onAsk: (pending: Pending) => void;
  onError: (caught: unknown) => void;
}) {
  const [showTest, setShowTest] = useState(false);
  const [groups, setGroups] = useState<PendingGroup[] | null>(null);
  const [other, setOther] = useState<Record<string, string>>({});
  const [detailed, setDetailed] = useState(false);
  const live = board.categories.filter((card) => card.is_active);
  const base = live.find((card) => card.is_base) ?? live[0];

  useEffect(() => {
    setGroups(null);
    listPendingGroups(country, showTest).then(setGroups).catch(onError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, showTest]);

  function ask(group: PendingGroup, key: string) {
    const target = live.find((card) => card.key === key);
    const count = showTest ? group.count : group.count - group.test;
    onAsk({
      title: `«${group.make} ${group.model} ${group.year}» — هذا ما سيحدث`,
      action: "تأكيد القرار",
      body: (
        <>
          <Facts
            rows={[
              ["تأخذ الفئة", <>
                <N>{count}</N> مركبة
              </>],
              ["إلى", `«${target?.name ?? key}»`],
              ["تأكيدُ المشرف", "يُكتب لكلِّ مركبة"],
            ]}
          />
          <p className="mt-10 text-12 leading-note text-muted">
            قرارٌ واحدٌ للمجموعة كلِّها، يُكتب في سجلّ «{target?.name ?? key}»، و«تراجع» يعيد فئةَ كلِّ مركبةٍ وانتظارَها كما كانا.
          </p>
        </>
      ),
      run: async () => {
        await decidePendingGroup(country, {
          make: group.make,
          model: group.model,
          year: group.year,
          category: key,
          include_test: showTest,
        });
        return `«${group.make} ${group.model} ${group.year}» × ${count} ⇐ «${target?.name ?? key}»`;
      },
    });
  }

  const total = showTest ? board.pending_real + board.pending_test : board.pending_real;
  return (
    <section aria-label="مركبات تنتظر قرار الفئة" className="mt-16 flex flex-col gap-12 rounded-20 border border-line bg-surface p-18">
      <div className="flex flex-wrap items-center gap-10">
        <h2 className="flex-1 text-17 font-bold text-ink" style={{ flexBasis: 220 }}>
          مركبات تنتظر قرار الفئة · <N>{total}</N>
        </h2>
        {board.can_show_test ? (
          <Checkbox checked={showTest} onChange={setShowTest}>
            إظهار التجربة <span className="text-11 text-muted">(للمالك)</span>
          </Checkbox>
        ) : null}
      </div>
      {groups === null ? <Spinner className="my-12" /> : null}
      {groups && groups.length === 0 ? (
        <p className="rounded-14 bg-surface-2 p-14 text-13 text-muted">
          لا مركبةَ حقيقيّةً تنتظر.
          {!showTest && board.pending_test && board.can_show_test ? (
            <>
              {" "}
              <N>{board.pending_test}</N> مركبةَ تجربةٍ مخفيّة.
            </>
          ) : null}
        </p>
      ) : null}
      {(groups ?? []).map((group) => {
        const id = `${group.make}|${group.model}|${group.year}`;
        const suggested = live.find((card) => card.key === group.suggested) ?? base;
        return (
          <div key={id} className="flex flex-wrap items-center gap-8 rounded-14 border border-line px-12 py-10">
            <span className="flex-1 text-14 font-semibold" style={{ flexBasis: 200 }}>
              {group.make} {group.model} · <N>{group.year}</N>
            </span>
            <span className="rounded-full bg-surface-2 px-10 py-4 text-13">
              × <N>{showTest ? group.count : group.count - group.test}</N>
            </span>
            <span className="text-12 text-muted">
              {[group.test ? `${group.test} تجربة` : "", group.year_check ? "السنةُ تحتاج نظراً" : "", group.reason]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {canEdit && suggested ? (
              <>
                <Button size="md" onClick={() => ask(group, suggested.key)}>
                  كلُّها «{suggested.name}»
                </Button>
                {live.length > 1 ? (
                  <Select
                    aria-label="فئةٌ أخرى"
                    value={other[id] ?? ""}
                    onChange={(event) => {
                      setOther((current) => ({ ...current, [id]: event.target.value }));
                      if (event.target.value) ask(group, event.target.value);
                    }}
                  >
                    <option value="">فئةٌ أخرى…</option>
                    {live
                      .filter((card) => card.key !== suggested.key)
                      .map((card) => (
                        <option key={card.key} value={card.key}>
                          {card.name}
                        </option>
                      ))}
                  </Select>
                ) : null}
              </>
            ) : null}
          </div>
        );
      })}
      <Button size="sm" variant="ghost" className="self-start" onClick={() => setDetailed((value) => !value)}>
        {detailed ? "إخفاء المراجعة مركبةً مركبة" : "مراجعةٌ مركبةً مركبة (بالصور)"}
      </Button>
      {detailed ? (
        <ReviewPanel
          retired={board.categories.filter((card) => card.is_builtin && !card.is_active).map((card) => card.key)}
          onError={onError}
        />
      ) : null}
    </section>
  );
}
