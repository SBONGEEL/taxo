/** أقسامُ الملفِّ التي تخصّ الكبتنَ وحدَه (§37، البند ١).
 *
 * **والفرقُ بينها وبين المشتركة ليس الدور بل الكيان**: مركبةٌ واشتراكٌ وسلفةٌ
 * ومستحقٌّ أشياءُ لا وجودَ لها إلا لصفٍّ في `drivers` — **ومعرِّفُها
 * `drivers.id` لا `users.id`**، وهو الفرقُ الذي أسقط ثلاثةَ بحوثٍ في هذه
 * الشجرة (`ARCHITECTURE.md`: «passing the latter silently returns zero»).
 */

import { LIVE_MAP_VIEW, USERS_MANAGE, useHolds } from "@/lib/permissions";
import { useEffect, useRef, useState } from "react";

import {
  correctVehicleIdentity,
  getCategorySuggestion,
  getDriverLiveRide,
  listAdvances,
  listDriverDebts,
  listDriverVehicles,
  listSubscriptions,
  setVehicleAttributes,
  setVehicleCategory,
  signupVehicleCatalog,
} from "@/api/endpoints";
import type {
  CatalogMake,
  CategorySuggestion,
  DriverLiveRide,
  Vehicle,
  VehicleBodyType,
  VehicleCategory,
  VehicleFuel,
  VehicleIdentityResult,
} from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { ErrorNote } from "@/components/ui/Feedback";
import { BODY_LABEL, FUEL_LABEL } from "@/screens/RideCategories";
import {
  CappedNote,
  Facts,
  MiniList,
  MiniRow,
  ProfileSection,
  useLoader,
} from "@/components/Profile";
import { RouteCanvas } from "@/components/RouteCanvas";
import { usePlannedLine } from "@/lib/planned-line";
import { Badge } from "@/components/ui/Badge";
import { day, days, daysUntil, moment, money } from "@/lib/format";
import {
  ADVANCE_STATUS_LABEL,
  ADVANCE_STATUS_TONE,
  DEBT_STATUS_LABEL,
  DEBT_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  RIDE_STATUS_LABEL,
  RIDE_STATUS_TONE,
  SUBSCRIPTION_DURATION_LABEL,
} from "@/lib/labels";
import { digits } from "@/lib/utils";

const CAP = 5;

const CATEGORY_LABEL: Record<string, string> = {
  economy: "اقتصادية",
  comfort: "مريحة",
};

/** قسمُ «المركبة» — **ولم يكن للوحة بابٌ يقرؤها قبل اليوم**.
 *
 * فكان المشرفُ يبتّ في وثيقةٍ اسمُها «رخصة المركبة» **ولا يرى اللوحةَ ولا
 * السنةَ اللتين يقارن بهما الصورةَ** — يقرأ الصورةَ ويصدّقها أو لا، بلا مرجع.
 *
 * **ولا خاناتٍ عربيةً في اللوحة** (`CLAUDE.md`): رقمُ اللوحة يُقارَن حرفاً
 * بحرفٍ بلوحةٍ معدنيةٍ في صورة، **وتعريبُه يجعل المطابقةَ بين شكلين**.
 * والسنةُ كمّيةٌ فتُعرَّب بالمصفاة كبقية الكمّيات.
 */
export function VehiclesSection({ driverId }: { driverId: string }) {
  const load = useLoader(() => listDriverVehicles(driverId), [driverId]);
  return (
    <ProfileSection
      title="المركبة"
      icon="directions_car"
      hint="يكتبها صاحبُها من تطبيقه، وتحريرُه هوّيتَها يُسقط اعتمادَه. والمشرفُ يصحّح الصنعَ والطرازَ والسنةَ لتطابق الوثيقة — بلا إسقاطٍ ولا تغييرِ فئة."
      load={load}
    >
      {(rows, reload) => (
        <>
          {rows.length === 0 ? (
            <p className="ad-mini-empty">
              لا مركبةَ مسجَّلةٌ بعد — ولا يُعتمد كابتنٌ بلا رخصةِ مركبةٍ مقبولة.
            </p>
          ) : (
            <div className="flex flex-col gap-8">
              {rows.map((vehicle) => (
                <Facts
                  key={vehicle.id}
                  rows={[
                    { label: "الصنع والطراز", value: `${vehicle.make} ${vehicle.model}` },
                    { label: "اللوحة", value: vehicle.plate_number, ltr: true },
                    { label: "السنة", value: digits(String(vehicle.year)) },
                    { label: "اللون", value: vehicle.color },
                    {
                      label: "الفئة",
                      value: `${CATEGORY_LABEL[vehicle.category] ?? vehicle.category}${
                        vehicle.category_confirmed_at ? "" : " — مؤقّتة، تنتظر تأكيدَ مشرف"
                      }`,
                    },
                    {
                      label: "الهيكل · الوقود · المقاعد",
                      value: [
                        vehicle.body_type ? BODY_LABEL[vehicle.body_type] : "—",
                        vehicle.fuel ? FUEL_LABEL[vehicle.fuel] : "—",
                        vehicle.seats !== null ? digits(String(vehicle.seats)) : "—",
                      ].join(" · "),
                    },
                    { label: "أُضيفت", value: day(vehicle.created_at) },
                  ]}
                />
              ))}
              {rows.map((vehicle) => (
                <VehicleIdentityEdit key={`id-${vehicle.id}`} driverId={driverId} vehicle={vehicle} onSaved={reload} />
              ))}
              {rows.map((vehicle) => (
                <VehicleCategoryControl key={`cat-${vehicle.id}`} driverId={driverId} vehicle={vehicle} />
              ))}
              {rows.map((vehicle) => (
                <VehicleAttributes key={`attrs-${vehicle.id}`} driverId={driverId} vehicle={vehicle} />
              ))}
            </div>
          )}
        </>
      )}
    </ProfileSection>
  );
}

const FIELD_LABEL: Record<string, string> = { make: "الصنع", model: "الطراز", year: "السنة" };

/** **تصحيحُ الصنع والطراز والسنة** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/١ — SPEC §١٤٢). من قائمة التسجيل نفسِها بالبحث، **أو اسمٌ غيرُ موجودٍ
 *  («أخرى») يمرّ بفحص التكرار في الخادم**. يُعايَن أوّلاً: ما يتغيّر، **وتحذيرٌ إن دلّ الجديدُ على فئةٍ أخرى — والفئةُ لا تتغيّر من هنا**.
 *  لا يُسقط الاعتماد، ويُدقَّق (من، ومتى، والقديمُ والجديد). */
function VehicleIdentityEdit({ driverId, vehicle, onSaved }: { driverId: string; vehicle: Vehicle; onSaved: () => void }) {
  const allowed = useHolds(USERS_MANAGE);
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogMake[]>([]);
  const [make, setMake] = useState(vehicle.make);
  const [model, setModel] = useState(vehicle.model);
  const [year, setYear] = useState(String(vehicle.year));
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<VehicleIdentityResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && catalog.length === 0) void signupVehicleCatalog().then(setCatalog).catch(() => undefined);
  }, [open, catalog.length]);
  useEffect(() => setPreview(null), [make, model, year]);

  if (!allowed) return null;
  const chosen = catalog.find((row) => [row.name_ar, row.name_en].some((name) => name && name.trim().toLowerCase() === make.trim().toLowerCase()));
  const yearNumber = Number(year);
  const valid = make.trim() && model.trim() && Number.isInteger(yearNumber) && yearNumber >= 1990 && yearNumber <= new Date().getFullYear() + 1;
  const body = { make: make.trim(), model: model.trim(), year: yearNumber, reason: reason.trim() || null };
  const listId = `mk-${vehicle.id}`;
  const modelListId = `md-${vehicle.id}`;

  const run = async (dry: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const result = await correctVehicleIdentity(driverId, vehicle.id, body, dry);
      if (dry) setPreview(result);
      else {
        setOpen(false);
        setPreview(null);
        onSaved();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="flex">
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          تعديل الصنع والطراز والسنة
        </Button>
      </div>
    );
  }
  return (
    <div className="ad-veh-edit">
      <p className="ad-box-hint">
        اختر من قائمة التسجيل بالبحث، أو اكتب اسماً غيرَ موجود («أخرى») فيُفحص عن التكرار. لا يُسقط الاعتمادَ ولا يغيّر الفئة.
      </p>
      <div className="ad-veh-edit-grid">
        <Field label="الصنع" value={make} list={listId} maxLength={60} onChange={(event) => setMake(event.target.value)} />
        <datalist id={listId}>
          {catalog.map((row) => (
            <option key={row.id} value={row.name_en ?? row.name_ar}>
              {row.name_ar}
            </option>
          ))}
        </datalist>
        <Field label="الطراز" value={model} list={modelListId} maxLength={60} onChange={(event) => setModel(event.target.value)} />
        <datalist id={modelListId}>
          {(chosen?.models ?? []).map((row) => (
            <option key={row.id} value={row.name_en ?? row.name_ar}>
              {row.name_ar}
            </option>
          ))}
        </datalist>
        <Field label="سنة الصنع" value={year} inputMode="numeric" dir="ltr" maxLength={4} onChange={(event) => setYear(event.target.value.replace(/[^0-9]/g, ""))} />
      </div>
      <Field label="السبب (اختياريّ)" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
      {preview ? (
        <div className="ad-veh-preview">
          {Object.keys(preview.changes).length === 0 ? (
            <p className="ad-box-hint">لا تغيير — القيمُ كما هي.</p>
          ) : (
            <ul>
              {Object.entries(preview.changes).map(([key, change]) => (
                <li key={key}>
                  <strong>{FIELD_LABEL[key] ?? key}</strong>: <span dir="auto">{digits(String(change.before))}</span> ←{" "}
                  <span dir="auto">{digits(String(change.after))}</span>
                </li>
              ))}
            </ul>
          )}
          {preview.category_warning ? (
            <p className="ad-veh-warn" role="alert">
              تنبيه: الجديدُ يدلّ على فئة «{CATEGORY_LABEL[preview.suggested_category ?? ""] ?? preview.suggested_category}» والكابتنُ في «
              {CATEGORY_LABEL[preview.current_category] ?? preview.current_category}». <strong>الفئةُ لن تتغيّر</strong> — قرارُها منفصلٌ من «الفئة» تحت.
            </p>
          ) : null}
        </div>
      ) : null}
      <ErrorNote message={error} />
      <div className="ad-modal-actions">
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          إلغاء
        </Button>
        {preview && Object.keys(preview.changes).length > 0 ? (
          <Button size="sm" disabled={busy} onClick={() => void run(false)}>
            احفظ التصحيح
          </Button>
        ) : (
          <Button size="sm" variant="secondary" disabled={busy || !valid} onClick={() => void run(true)}>
            معاينة
          </Button>
        )}
      </div>
    </div>
  );
}

/** **فئةُ المركبة يعيّنها المشرف** (SPEC §٩١-ب/٥) — **والاقتراحُ من الطراز والسنة وإرشادِ الفئتين، يؤكّده المشرف لا يحلّ محلَّه**.
 *  والتأكيدُ يُكتب ولو لم تتغيّر الفئة: يُخرجها من «بحاجة لمراجعة الفئة». **ويسري على التوزيع من اتصال الكبتن التالي.** */
function VehicleCategoryControl({ driverId, vehicle }: { driverId: string; vehicle: Vehicle }) {
  const [choice, setChoice] = useState<VehicleCategory>(vehicle.category);
  const [suggestion, setSuggestion] = useState<CategorySuggestion | null>(null);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(vehicle.category_confirmed_at !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getCategorySuggestion(driverId, vehicle.id)
      .then((value) => alive && setSuggestion(value))
      .catch(() => alive && setSuggestion(null));
    return () => {
      alive = false;
    };
  }, [driverId, vehicle.id]);
  return (
    <div className="rounded-13 border border-line p-12">
      <p className="text-12 font-semibold text-ink">
        فئةُ المركبة {confirmed ? <Badge tone="ok">مؤكَّدة</Badge> : <Badge tone="warn">مؤقّتة</Badge>}
      </p>
      {suggestion ? (
        <p className="mt-4 text-11.5 text-muted">
          {suggestion.suggested
            ? `المقترحة: ${CATEGORY_LABEL[suggestion.suggested]} — ${suggestion.reason}`
            : suggestion.reason}
        </p>
      ) : null}
      <div className="mt-8 grid gap-10 md:grid-cols-2">
        <Select label="الفئة" value={choice} onChange={(event) => setChoice(event.target.value as VehicleCategory)}>
          {(Object.keys(CATEGORY_LABEL) as VehicleCategory[]).map((key) => (
            <option key={key} value={key}>
              {CATEGORY_LABEL[key]}
            </option>
          ))}
        </Select>
        <Field label="السبب (اختياريّ)" value={reason} onChange={(event) => setReason(event.target.value)} />
      </div>
      <ErrorNote message={error} />
      <Button
        className="mt-10"
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          setVehicleCategory(driverId, vehicle.id, { category: choice, reason: reason.trim() || null })
            .then(() => setConfirmed(true))
            .catch((caught: Error) => setError(caught.message))
            .finally(() => setBusy(false));
        }}
      >
        تأكيدُ الفئة
      </Button>
    </div>
  );
}

/** **صفاتُ المركبة** يضعها المشرفُ في مراجعتها (SPEC §٦٧-ج/٥) — **ليست من حقول الهويّة**: لا تُسقط اعتماداً ولا تمرّ بقفله، **وتحكم
 *  الفئاتِ الجديدةَ وحدَها**؛ وفارغةً لا تستوفي شرطاً. */
function VehicleAttributes({ driverId, vehicle }: { driverId: string; vehicle: Vehicle }) {
  const [body, setBody] = useState<VehicleBodyType | "">(vehicle.body_type ?? "");
  const [fuel, setFuel] = useState<VehicleFuel | "">(vehicle.fuel ?? "");
  const [seats, setSeats] = useState(vehicle.seats === null ? "" : String(vehicle.seats));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-13 border border-line p-12">
      <div className="grid gap-10 md:grid-cols-3">
        <Select label="الهيكل" value={body} onChange={(event) => setBody(event.target.value as VehicleBodyType | "")}>
          <option value="">—</option>
          {(Object.keys(BODY_LABEL) as VehicleBodyType[]).map((key) => (
            <option key={key} value={key}>
              {BODY_LABEL[key]}
            </option>
          ))}
        </Select>
        <Select label="الوقود" value={fuel} onChange={(event) => setFuel(event.target.value as VehicleFuel | "")}>
          <option value="">—</option>
          {(Object.keys(FUEL_LABEL) as VehicleFuel[]).map((key) => (
            <option key={key} value={key}>
              {FUEL_LABEL[key]}
            </option>
          ))}
        </Select>
        <Field label="المقاعد" inputMode="numeric" dir="ltr" value={seats} onChange={(event) => setSeats(event.target.value)} />
      </div>
      <ErrorNote message={error} />
      {note ? <p className="mt-6 text-11.5 text-muted">{note}</p> : null}
      <Button
        className="mt-10"
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          setVehicleAttributes(driverId, vehicle.id, {
            body_type: body || null,
            fuel: fuel || null,
            seats: seats.trim() === "" ? null : Number(seats),
          })
            .then(() => setNote("حُفظت صفاتُ المركبة — تحكم الفئاتِ الجديدةَ من الطلب التالي"))
            .catch((caught: Error) => setError(caught.message))
            .finally(() => setBusy(false));
        }}
      >
        حفظُ صفات المركبة
      </Button>
    </div>
  );
}

/** قسمُ «الاشتراك» — **والحالُ تقولها الساعةُ لا العمود**.
 *
 * `coverage_condition` في الخلفية هو `active AND starts_at <= now AND
 * expires_at > now`، **والكنسُ كلَّ خمس دقائق** — فصفٌّ يقول `active` وقد
 * انقضى أمسِ يُقرأ هنا «انقضى — لم يُعلَّم بعد» لا «سارٍ».
 */
export function SubscriptionSection({ driverId }: { driverId: string }) {
  const load = useLoader(
    () => listSubscriptions({ driver_id: driverId, limit: CAP }),
    [driverId],
  );
  return (
    <ProfileSection
      title="الاشتراك"
      icon="card_membership"
      hint="لا يصل الكابتنَ عرضٌ بلا اشتراكٍ ساري — والتجديدُ صفٌّ جديدٌ يبدأ من نهاية ما قبله لا من اليوم."
      load={load}
    >
      {(rows) => (
        <>
          <MiniList
            rows={rows}
            keyOf={(row) => row.id}
            empty="لا اشتراكَ لهذا الكابتن — ولا تصله عروضُ رحلات."
            render={(row) => {
              const left = daysUntil(row.expires_at);
              return (
                <MiniRow
                  title={`${row.plan_name} · ${SUBSCRIPTION_DURATION_LABEL[row.duration_type]}`}
                  at={row.starts_at}
                  value={
                    left <= 0
                      ? row.status === "active"
                        ? "انقضى — لم يُعلَّم بعد"
                        : "منتهٍ"
                      : `سارٍ · ${days(left)}`
                  }
                  tone={left <= 0 ? (row.status === "active" ? "warn" : "muted") : "ok"}
                  note={
                    <>
                      {money(row.amount_paid, row.currency)} ·{" "}
                      {PAYMENT_METHOD_LABEL[row.payment_method]} · ينتهي{" "}
                      {day(row.expires_at)}
                    </>
                  }
                />
              );
            }}
          />
          <CappedNote shown={rows.length} cap={CAP} />
        </>
      )}
    </ProfileSection>
  );
}

/** قسمُ «ما عليه» — **السلفةُ والمستحقُّ في مكانٍ واحد، وهما ليسا شيئاً واحداً**.
 *
 * **السلفةُ مالُ المنصة أقرضته له**، **والمستحقُّ عمولةُ رحلةٍ نقديةٍ قبضها
 * ولم تصل** — أوّلُهما قرارُ إقراضٍ والثاني أثرُ رحلة. **وجمعُهما في رقمٍ
 * واحدٍ يمحو الفرق**، فيُعرضان صفّين تحت عنوانٍ واحدٍ لا مجموعاً.
 *
 * **ولا زرَّ شطبٍ هنا**: الشطبُ اعترافٌ بخسارةٍ باسمِ من قرّرها وسببُه
 * إلزاميّ، وبابُه جدولُه تحت قائمة الكباتن — **وزرٌّ ثانٍ يجعل نصفَ الشطوب
 * بلا سبب**، وهي القاعدةُ نفسُها التي تمنع زرَّ تجميدٍ في قسم المحفظة.
 */
export function MoneyOwedSection({ driverId }: { driverId: string }) {
  const load = useLoader(
    async () => ({
      advances: await listAdvances(undefined, undefined, driverId),
      debts: await listDriverDebts(undefined, undefined, driverId),
    }),
    [driverId],
  );
  return (
    <ProfileSection
      title="ما عليه — السلف والمستحقّات"
      icon="request_quote"
      hint="السلفةُ مالٌ أقرضته المنصة، والمستحقُّ عمولةُ رحلةٍ نقديةٍ قبضها ولم تصل. ولا يُجمعان في رقم."
      load={load}
    >
      {({ advances, debts }) => (
        <>
          <h4 className="ad-sec-sub">السلف</h4>
          <MiniList
            rows={advances}
            keyOf={(row) => row.id}
            empty="لا سلفةَ صُرفت له."
            render={(row) => (
              <MiniRow
                title={money(row.amount, row.currency)}
                at={row.created_at}
                value={ADVANCE_STATUS_LABEL[row.status]}
                tone={ADVANCE_STATUS_TONE[row.status]}
                note={
                  <>
                    المتبقّي {money(row.remaining, row.currency)} · المهلة{" "}
                    {day(row.due_at)}
                    {row.overdue ? " · انقضت" : null}
                  </>
                }
              />
            )}
          />

          <h4 className="ad-sec-sub">المستحقّات</h4>
          <MiniList
            rows={debts}
            keyOf={(row) => row.id}
            empty="لا مستحقَّ على هذا الكابتن."
            render={(row) => (
              <MiniRow
                title={money(row.amount, row.currency)}
                at={row.created_at}
                value={DEBT_STATUS_LABEL[row.status]}
                tone={DEBT_STATUS_TONE[row.status]}
                note={<>حُصِّل منه {money(row.collected, row.currency)}</>}
              />
            )}
          />

          {advances.length + debts.length === 0 ? null : (
            <p className="ad-sec-badges ad-sec-after">
              <Badge tone="warn">قائمٌ عليه مالٌ للمنصة</Badge>
            </p>
          )}
        </>
      )}
    </ProfileSection>
  );
}

/** كم ثانيةً بين استطلاعين — **خمسٌ كالخريطة الحيّة**، والسؤالُ واحد. */
const LIVE_REFRESH_MS = 5_000;

/** قسمُ «الرحلة الجارية» — **البند ٦ (§39٫٦)**.
 *
 * **خريطةٌ داخل الملفّ تعرض الرحلةَ الجارية ومسارَها وموقعَه الحيّ، وتصمت بلا
 * رحلةٍ نشطة** — لا خريطةً فارغة: خريطةٌ بلا شيءٍ عليها تُقرأ عطباً في اللوحة
 * لا «لا رحلةَ الآن»، وهي «لا نتائج» التي ليست «لا بيانات» (§36).
 *
 * **وعلى البثِّ القائم لا على بنيةٍ ثانية**: المسارُ `ride_route_points` نفسُه
 * الذي يُفصل به في النزاع، والموضعُ من مفتاح الحضور في Redis — **ولا عمودَ
 * موقعٍ يُكتب لأجل هذه الشاشة**.
 *
 * **ولـ`admin` وحدَه**: بابُه يقرن هويةً بموقع كالخريطة الحيّة، **والدعمُ لا
 * يفتحه**. وإخفاؤه هنا **راحةٌ لا حماية** — الخلفيةُ ترفض، كما في كلِّ اللوحة.
 */
export function ActiveRideSection({ driverId }: { driverId: string }) {
  // **بصلاحيّة «الخريطة الحيّة» لا بدور `admin`** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٤) — بابُه وبابُ الخريطة يحملان الشرطَ نفسَه
  const isAdmin = useHolds(LIVE_MAP_VIEW) === true;
  // **يُلفّ الجوابُ في كائن**: `ProfileSection` تقرأ `null` «لم يصل بعد»
  // وتعرض دوّارة، **و`null` من هذا الباب تعني «لا رحلة»** — وخلطُ الحالتين
  // هو بعينه ما تحذّر منه هي في رأسها
  const load = useLoader(
    async () => ({ ride: await getDriverLiveRide(driverId) }),
    [driverId],
  );

  if (!isAdmin) return null;

  return (
    <ProfileSection
      title="الرحلة الجارية"
      icon="navigation"
      hint="من بثِّ الموقع نفسِه الذي ترسمه الخريطة الحيّة — وفتحُها مُسجَّلٌ في سجل التدقيق باسمك."
      load={load}
    >
      {({ ride }, reload) => <ActiveRide ride={ride} reload={reload} />}
    </ProfileSection>
  );
}

/** **الاستطلاعُ هنا لا في `ProfileSection`**: بقيةُ الأقسام تقرأ صفوفاً
 *  تتغيّر بفعلِ مشرفٍ، وهذا يقرأ موضعاً يتحرّك بلا أن يفعل أحدٌ شيئاً.
 *
 *  **و`reload` في مرجعٍ لا في اعتمادية**: هي إغلاقٌ جديدٌ في كلِّ رسمة، فوضعُها
 *  في `deps` يهدم المؤقّتَ ويبنيه عند كلِّ جوابٍ يصل — **فيصير الاستطلاعُ
 *  متسارعاً بلا حدّ**.
 */
function ActiveRide({
  ride,
  reload,
}: {
  ride: DriverLiveRide | null;
  reload: () => void;
}) {
  const planned = usePlannedLine(ride?.ride_id ?? null);
  const latest = useRef(reload);
  latest.current = reload;

  useEffect(() => {
    const timer = window.setInterval(() => latest.current(), LIVE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  if (ride === null) {
    return (
      <p className="ad-mini-empty">
        {/* **بلا ضميرٍ يذكر الجنس** (قاعدةُ العربية المجنَّسة): «له» تُقرأ
            خطأً على سائقةٍ معتمدة، **وقِيس ذلك بالعين على درج «هناء
            السائقة»** — والجملةُ تستقيم بلا الضمير أصلاً */}
        لا رحلةَ جاريةً الآن — ولا خريطةَ بلا رحلة. وسجلُّ الرحلات تحت هذا
        القسم.
      </p>
    );
  }

  return (
    <>
      <div className="ad-sec-badges">
        <Badge tone={RIDE_STATUS_TONE[ride.status]}>
          {RIDE_STATUS_LABEL[ride.status]}
        </Badge>
        {/* **«منذ كم» لا «متى»**: القسمُ يُستفتى كلَّ خمس ثوانٍ، والمشرفُ
            يسأل عن الطزاجة. و«لا بثّ» ليست «عند الصفر» */}
        {ride.position === null ? (
          <Badge tone="warn">لا بثَّ الآن</Badge>
        ) : ride.position.stale ? (
          <Badge tone="warn">بثُّه توقّف</Badge>
        ) : (
          <Badge tone="ok">يبثّ الآن</Badge>
        )}
      </div>

      <RouteCanvas
        pickup={{ lat: ride.pickup_lat, lng: ride.pickup_lng }}
        dropoff={{ lat: ride.dropoff_lat, lng: ride.dropoff_lng }}
        route={ride.route}
        position={ride.position}
        pickupName={ride.pickup_address}
        dropoffName={ride.dropoff_address}
        planned={planned}
      />

      <div className="mt-8">
        <Facts
          rows={[
            { label: "من", value: ride.pickup_address ?? "نقطة على الخريطة" },
            { label: "إلى", value: ride.dropoff_address ?? "نقطة على الخريطة" },
            {
              label: "قَبِلها",
              value: ride.accepted_at ? moment(ride.accepted_at) : null,
            },
            {
              label: "انطلقت",
              value: ride.started_at ? moment(ride.started_at) : "لم تنطلق بعد",
            },
            {
              label: "نقاط المسار",
              value:
                ride.route.length === 0
                  ? "لا نقاط بعد"
                  : `${digits(String(ride.route.length))} نقطة`,
            },
            {
              label: "آخر بثّ",
              value:
                ride.position === null
                  ? "لا بثَّ الآن"
                  : ride.position.seconds_since_update === null
                    ? "غير معلوم"
                    : `منذ ${digits(String(ride.position.seconds_since_update))} ثانية`,
            },
          ]}
        />
      </div>

      {ride.route_truncated ? (
        <p className="ad-capped">
          المعروضُ أولُ ألف نقطة — المسارُ أطول، وما بعدها لا يُرسم.
        </p>
      ) : null}
    </>
  );
}
