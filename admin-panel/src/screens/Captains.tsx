/** **«الكباتن» — صفحةٌ واحدة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البنود ٤–٩): «مراجعة الكباتن» و«وثائق تنتظر» و«قائمة الكباتن» عملٌ واحد.
 *
 *  * **ألسنةُ حالٍ بأعدادها** من الخادم (`/admin/drivers/counts`) بمرشّحات القائمة نفسِها — فلا يعدّ اللسانُ غيرَ ما تعرضه القائمة.
 *  * **كلُّ كابتنٍ صفٌّ مضغوط** (بطاقةٌ على الهاتف): صورته، هاتفه، مدينته، مركبته، حاله، تقدّمُ وثائقه، آخرُ نشاطه، وقائمةُ «⋮».
 *  * **النقرُ يفتح شاشةَ المراجعة الواحدة** (`/drivers/:id/review`) — الدرجُ نفسُه صفحةً، فلا نسختان تفترقان.
 *  * **حساباتُ التجربة مخفيّة**، ولا يُظهرها إلا مفتاحُ المالك — والخادمُ يتجاهل طلبَ غيره.
 *  * **التذكيرُ الجماعيّ**: واحدٌ أو المحدَّدون أو «كلُّ نتائج الترشيح».
 *
 *  **وما ليس قائمةً في لسانٍ ثانٍ** (طلباتُ الحسابات، السلفُ والديون، الوثائقُ والتذكير) — موضوعٌ واحدٌ لكلِّ لسان. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  approveDriver,
  driverDocumentBlob,
  driverTabCounts,
  getReminderSettings,
  getReminderSummary,
  listAdminCities,
  listDrivers,
  listRideCategories,
  remindMissingDocuments,
  saveReminderSettings,
} from "@/api/endpoints";
import type {
  AdminCity,
  AdminDriverRow,
  CaptainPreset,
  CountryCode,
  DriverListFilter,
  DriverTabCounts,
  ReminderSettings,
  ReminderSummary,
  RideCategory,
  SubscriptionStatus,
} from "@/api/types";
import { Advances } from "@/components/Advances";
import { Deactivations } from "@/components/Deactivations";
import { DriverDebts } from "@/components/DriverDebts";
import {
  DocumentSettingsCard,
  ExceptionalBadge,
  ExpiringDocumentsCard,
  RequestAllButton,
} from "@/components/ExceptionalApproval";
import { PendingDeletions } from "@/components/PendingDeletions";
import { CountryTotals } from "@/components/CountryTotals";
import { Shell } from "@/components/Shell";
import { BulkDaysCard } from "@/components/SubscriptionGrants";
import { CaptainOperationsBar, OperationsLog } from "@/components/CaptainOperations";
import { Pills, Table, TableSearch } from "@/components/Table";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox, DateInput, Select } from "@/components/ui/Field";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { Sheet, SheetRow } from "@/components/ui/Sheet";
import { TestAccountBadge } from "@/components/ui/TestAccountBadge";
import { useCountry } from "@/lib/country";
import { days, shortDay, sinceNow } from "@/lib/format";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { NO_RESULTS, useSearch } from "@/lib/search";
import { CAMPAIGNS_MONEY, useActsAsOwner, useMyPermissions } from "@/lib/permissions";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";
import { DOC_LABEL, STATUS_LABEL, STATUS_TONE } from "@/screens/Drivers";
import { Icon } from "@/taxo2";

export type CaptainTab = "all" | "review" | "docs_pending" | "docs_missing" | "approved" | "rejected" | "suspended";

const TABS: { key: CaptainTab; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "review", label: "ينتظر المراجعة" },
  { key: "docs_pending", label: "وثائق تنتظر" },
  { key: "docs_missing", label: "وثائق ناقصة" },
  { key: "approved", label: "معتمد" },
  { key: "rejected", label: "مرفوض" },
  { key: "suspended", label: "موقوف" },
];

function tabFilter(tab: CaptainTab): Partial<DriverListFilter> {
  switch (tab) {
    case "review":
      return { status: "pending" };
    case "docs_pending":
      return { docs: "pending" };
    case "docs_missing":
      return { docs: "missing" };
    case "approved":
    case "rejected":
    case "suspended":
      return { status: tab };
    default:
      return {};
  }
}

const COUNT_KEY: Record<CaptainTab, keyof DriverTabCounts> = {
  all: "all",
  review: "review",
  docs_pending: "docs_pending",
  docs_missing: "docs_missing",
  approved: "approved",
  rejected: "rejected",
  suspended: "suspended",
};

type View = "list" | "requests" | "money" | "documents" | "operations";

const VIEWS: { key: View; label: string }[] = [
  { key: "list", label: "القائمة" },
  { key: "requests", label: "الطلبات" },
  { key: "money", label: "السلف والديون" },
  { key: "documents", label: "التذكير" },
  { key: "operations", label: "سجل العمليات" },
];

/** **الفرزُ الجاهز** (أمرُ المالك ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) */
const PRESETS: { key: CaptainPreset; label: string }[] = [
  { key: "founders", label: "المؤسسون" },
  { key: "not_founders", label: "معتمدون غير مؤسسين" },
  { key: "after_campaign", label: "اعتُمدوا بعد الحملة" },
  { key: "free_ending", label: "اشتراكهم المجاني ينتهي خلال 7 أيام" },
  { key: "expired", label: "انتهى اشتراكهم" },
];

const COLUMNS = "1.6fr 1.2fr 0.8fr 1fr 1.2fr 0.9fr auto";

const DOC_ICON: Record<string, { icon: string; tone: string; label: string }> = {
  approved: { icon: "check_circle", tone: "ad-tone-ok", label: "مقبولة" },
  pending: { icon: "timer", tone: "ad-tone-warn", label: "تنتظر" },
  rejected: { icon: "cancel", tone: "ad-tone-danger", label: "مرفوضة" },
  missing: { icon: "radio_button_unchecked", tone: "ad-tone-muted", label: "لم تُرفع" },
};

/** **صورةُ الكابتن** — تُجلب بالمفتاح حين يظهر الصفّ وحدَه (`IntersectionObserver`)، وتُغلق عند الخروج؛ وبلا صورةٍ أوّلُ حرفٍ من اسمه. */
function CaptainPhoto({ row }: { row: AdminDriverRow }) {
  const [url, setUrl] = useState<string | null>(null);
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  useEffect(() => {
    const documentId = row.photo_document_id;
    if (!documentId || node === null) return;
    let alive = true;
    let made: string | null = null;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      driverDocumentBlob(row.driver_id, documentId)
        .then((blob) => {
          if (!alive || !blob.type.startsWith("image/")) {
            URL.revokeObjectURL(blob.url);
            return;
          }
          made = blob.url;
          setUrl(blob.url);
        })
        .catch(() => undefined);
    });
    observer.observe(node);
    return () => {
      alive = false;
      observer.disconnect();
      if (made) URL.revokeObjectURL(made);
    };
  }, [node, row.driver_id, row.photo_document_id]);
  return (
    <span ref={setNode} className="ad-person-avatar ad-cap-photo" aria-hidden="true">
      {url ? <img src={url} alt="" /> : row.name.trim().slice(0, 1)}
    </span>
  );
}

/** **الحالُ من البثّ الحيّ** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة» §١) — «متّصل» في القاعدة بلا بثٍّ يظهر بلونٍ آخر لا «متّصلاً» */
function LiveBadge({ row }: { row: AdminDriverRow }) {
  if (row.live) return <Badge tone="ok">متّصل الآن</Badge>;
  if (row.is_online) return <Badge tone="muted">متّصل بلا بثّ</Badge>;
  return null;
}

const SUB_STATUS: Record<SubscriptionStatus, { label: string; tone: "ok" | "muted" | "danger" }> = {
  active: { label: "فعّال", tone: "ok" },
  expired: { label: "منتهٍ", tone: "muted" },
  cancelled: { label: "ملغى", tone: "danger" },
};

/** **قسمُ «الاشتراك»** (أمرُ المالك ١٩/١٢، بطاقةُ الوثائق) — الخطّةُ والحال، والبدايةُ والانتهاء، والأيامُ الباقية، وطريقةُ آخر دفعة. **عرضٌ وحدَه** */
function SubscriptionLine({ row }: { row: AdminDriverRow }) {
  const sub = row.subscription;
  // **متى ينتهي وكم يوماً مجّانيّاً أخذ** (SPEC §١٩٥) — النهايةُ نهايةُ التغطية كلِّها لا آخرِ صفٍّ اشتراه
  const gift = (
    <span className="ad-tone-muted">
      {row.covered_until ? `ينتهي ${shortDay(new Date(new Date(row.covered_until).getTime() - 60_000).toISOString())}` : "لا اشتراكَ ساري"}
      {` · أيام مجانية: ${digits(String(row.free_days_taken ?? 0))}`}
    </span>
  );
  if (!sub) return <span className="ad-cap-sub">{gift}</span>;
  const state = SUB_STATUS[sub.status];
  return (
    <span className="ad-cap-sub">
      <span className="ad-cap-sub-head">
        <b>{sub.plan_name}</b>
        <Badge tone={state.tone}>{state.label}</Badge>
      </span>
      <span className="ad-tone-muted">
        {shortDay(sub.starts_at)} ← {sub.is_permanent ? "دائم" : shortDay(sub.expires_at)}
        {sub.days_left !== null ? ` · باقٍ ${days(sub.days_left)}` : ""}
      </span>
      <span className="ad-tone-muted">آخر دفعة: {PAYMENT_METHOD_LABEL[sub.payment_method] ?? sub.payment_method}</span>
      {gift}
    </span>
  );
}

/** ثوانٍ ⇐ «س:دد» بأرقامٍ لاتينيّة */
function hm(seconds = 0): string {
  const minutes = Math.floor(seconds / 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** **ساعاتُ الاتصال** (§٣) — اليوم · الأسبوع · الشهر، من فترات البثّ (تُحسب من يوم الرفع) */
function OnlineHours({ row }: { row: AdminDriverRow }) {
  if (!row.online_seconds_month) return null;
  return (
    <span className="ad-cap-hours" title="ساعاتُ الاتصال — اليوم · هذا الأسبوع · هذا الشهر">
      <Icon name="timer" />
      <span>
        اليوم <b dir="ltr">{hm(row.online_seconds_today)}</b> · الأسبوع <b dir="ltr">{hm(row.online_seconds_week)}</b> · الشهر{" "}
        <b dir="ltr">{hm(row.online_seconds_month)}</b>
      </span>
    </span>
  );
}

function DocsProgress({ row }: { row: AdminDriverRow }) {
  const docs = row.documents ?? [];
  const done = docs.filter((doc) => doc.state === "approved").length;
  return (
    <span className="ad-cap-docs" title={docs.map((doc) => `${DOC_LABEL[doc.doc_type]}: ${DOC_ICON[doc.state].label}`).join("\n")}>
      <b className="ad-ltr" dir="ltr">
        {digits(`${done}/${docs.length}`)}
      </b>
      <span className="ad-cap-doc-icons">
        {docs.map((doc) => (
          <span key={doc.doc_type} className={DOC_ICON[doc.state].tone} aria-label={`${DOC_LABEL[doc.doc_type]}: ${DOC_ICON[doc.state].label}`}>
            <Icon name={DOC_ICON[doc.state].icon} />
          </span>
        ))}
      </span>
    </span>
  );
}

const COUNTRIES: CountryCode[] = ["JO", "LY", "DZ"];

/** المجموعُ وكلُّ دولةٍ — من عدّاد الألسنة نفسِه */
async function captainTotals() {
  const counts = await Promise.all(COUNTRIES.map((country) => driverTabCounts({ country_code: country })));
  return { total: counts.reduce((sum, row) => sum + row.all, 0), by_country: Object.fromEntries(COUNTRIES.map((country, index) => [country, counts[index].all])) };
}

export function CaptainsScreen() {
  const { country } = useCountry();
  const { isAdmin } = useSession();
  const owner = useActsAsOwner();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get("tab")) ? params.get("tab") : "all") as CaptainTab;
  const view = (VIEWS.some((v) => v.key === params.get("view")) ? params.get("view") : "list") as View;
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  // **وجهةُ البحث العامّ والخريطة الحيّة** (`/drivers?open=<id>`) — تُفتح شاشةُ مراجعته الواحدة
  const wanted = params.get("open");
  useEffect(() => {
    if (wanted) navigate(`/drivers/${wanted}/review`, { replace: true });
  }, [wanted, navigate]);

  const search = useSearch();
  const seeded = params.get("q");
  useEffect(() => {
    if (seeded) search.setText(seeded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seeded]);

  const [cityId, setCityId] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [preset, setPreset] = useState<CaptainPreset | "">("");
  const [approvedFrom, setApprovedFrom] = useState("");
  const [approvedTo, setApprovedTo] = useState("");
  const held = useMyPermissions();
  const canGift = held?.has(CAMPAIGNS_MONEY) === true;
  const [to, setTo] = useState("");
  const [showTest, setShowTest] = useState(false);
  const [unverifiedGender, setUnverifiedGender] = useState(false);
  const [exceptionalOnly, setExceptionalOnly] = useState(false);
  const [more, setMore] = useState(false);
  const [cities, setCities] = useState<AdminCity[]>([]);
  const [categories, setCategories] = useState<RideCategory[]>([]);
  useEffect(() => {
    setCityId("");
    setCategory("");
    if (!country) return;
    listAdminCities(country).then(setCities).catch(() => setCities([]));
    listRideCategories(country).then(setCategories).catch(() => setCategories([]));
  }, [country]);

  const base = useMemo<DriverListFilter>(
    () => ({
      country_code: country ?? undefined,
      city_id: cityId || undefined,
      category: category || undefined,
      signed_up_from: from || undefined,
      signed_up_to: to || undefined,
      q: search.term || undefined,
      include_test: owner && showTest ? true : undefined,
      gender_verified: unverifiedGender ? false : undefined,
      exceptional: exceptionalOnly ? true : undefined,
      preset: preset || undefined,
      approved_from: approvedFrom || undefined,
      approved_to: approvedTo || undefined,
    }),
    [country, cityId, category, from, to, search.term, owner, showTest, unverifiedGender, exceptionalOnly, preset, approvedFrom, approvedTo],
  );
  const filter = useMemo<DriverListFilter>(() => ({ ...base, ...tabFilter(tab) }), [base, tab]);

  const [rows, setRows] = useState<AdminDriverRow[] | null>(null);
  const [counts, setCounts] = useState<DriverTabCounts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [menu, setMenu] = useState<AdminDriverRow | null>(null);
  const [busy, setBusy] = useState(false);

  // **جوابُ فرزٍ سابقٍ لا يكتب فوق الحاليّ** — وصل متأخّراً فبقيت نتائجُه تحت الفرز الجديد (قِيس ٢/١/٢٠٢٧: ١٣ بدل ١١)، والمالكُ يختار منها
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    setRows(null);
    try {
      const [list, tally] = await Promise.all([listDrivers(filter), driverTabCounts(base)]);
      if (mine !== turn.current) return;
      setRows(list);
      setCounts(tally);
    } catch (caught) {
      if (mine !== turn.current) return;
      setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة القائمة");
      setRows([]);
    }
  }, [filter, base]);

  useEffect(() => {
    if (view !== "list") return;
    setPicked(new Set());
    setAllMatching(false);
    void load();
  }, [load, view]);

  const remind = async (ids: string[] | "all") => {
    setBusy(true);
    setError(null);
    try {
      const result = await remindMissingDocuments(
        ids === "all" ? { all_matching: true, filter } : { driver_ids: ids },
      );
      setDone(
        `أُرسل التذكيرُ إلى ${digits(String(result.sent))}` +
          (result.skipped ? ` — وتُخطّي ${digits(String(result.skipped))} لا ينقصه شيء` : ""),
      );
      setPicked(new Set());
      setAllMatching(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الإرسال");
    } finally {
      setBusy(false);
    }
  };

  const approve = async (row: AdminDriverRow) => {
    setError(null);
    try {
      await approveDriver(row.driver_id);
      setDone(`اعتُمد ${row.name}`);
      void load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الاعتماد");
    }
  };

  const cityName = useMemo(() => new Map(cities.map((city) => [city.id, city.name_ar])), [cities]);
  const total = counts ? counts[COUNT_KEY[tab]] : null;

  return (
    <Shell title="الكباتن" subtitle="المراجعةُ والوثائقُ والقائمة في صفحةٍ واحدة — افتح كابتناً لمراجعة وثائقه واعتماده">
      <div className="ad-cap-views" role="tablist" aria-label="أقسام الصفحة">
        {VIEWS.map((option) => (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={view === option.key}
            className={view === option.key ? "on" : undefined}
            onClick={() => setParam("view", option.key === "list" ? null : option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <ErrorNote message={error} />
      <SuccessNote message={done} />

      {view === "list" ? (
        <>
          <CountryTotals label="كلُّ الكباتن" read={captainTotals} />
          <Pills
            label="الحال"
            value={tab}
            onPick={(key) => setParam("tab", key === "all" ? null : key)}
            options={TABS.map((option) => ({
              key: option.key,
              label: counts ? `${option.label} (${digits(String(counts[COUNT_KEY[option.key]]))})` : option.label,
            }))}
          />

          <div className="ad-cap-filters">
            <Select aria-label="فرز جاهز" value={preset} onChange={(event) => setPreset(event.target.value as CaptainPreset | "")}>
              <option value="">فرز جاهز: بلا</option>
              {PRESETS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select aria-label="المدينة" value={cityId} onChange={(event) => setCityId(event.target.value)}>
              <option value="">كلُّ المدن</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name_ar}
                </option>
              ))}
            </Select>
            <Select aria-label="الفئة" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">كلُّ الفئات</option>
              {categories.map((option) => (
                <option key={option.id} value={option.key}>
                  {option.name}
                </option>
              ))}
            </Select>
            <button type="button" className="ad-filter-btn" aria-expanded={more} onClick={() => setMore((open) => !open)}>
              <Icon name="tune" />
              <span className="ad-filter-btn-text">مرشّحاتٌ أخرى</span>
              <Icon name={more ? "expand_less" : "expand_more"} />
            </button>
          </div>

          {more ? (
            <div className="ad-cap-more">
              <DateInput label="سجّل من" value={from} onChange={setFrom} />
              <DateInput label="إلى" value={to} onChange={setTo} />
              <DateInput label="اعتُمد من" value={approvedFrom} onChange={setApprovedFrom} />
              <DateInput label="اعتُمد إلى" value={approvedTo} onChange={setApprovedTo} />
              <Checkbox checked={unverifiedGender} onChange={setUnverifiedGender}>
                من لم يُثبَّت جنسُه بعد
              </Checkbox>
              <Checkbox checked={exceptionalOnly} onChange={setExceptionalOnly}>
                معتمد دون وثائق
              </Checkbox>
              {exceptionalOnly ? <RequestAllButton country={country} onDone={setDone} /> : null}
              {/* **مفتاحُ المالك وحدَه** (البند ٧) — والخادمُ يتجاهل طلبَ غيره */}
              {owner ? (
                <Checkbox checked={showTest} onChange={setShowTest}>
                  اعرض حسابات التجربة
                </Checkbox>
              ) : null}
            </div>
          ) : null}

          {/* **التحديدُ والهدايا فوق القائمة** (SPEC §١٩٥) — على الهاتف تحتها خمسون بطاقة */}
          {canGift && country && total ? (
            <div className="mt-8 flex flex-wrap items-center gap-8" data-testid="select-all-results">
              <Button size="sm" variant={allMatching ? undefined : "secondary"} onClick={() => setAllMatching((on) => !on)}>
                {allMatching ? `حُدّدت كل النتائج (${digits(String(total))}) — إلغاء` : `تحديد كل نتائج الفرز (${digits(String(total))})`}
              </Button>
              {picked.size > 0 && !allMatching ? <span className="text-12.5 text-muted">المحدَّدون: {digits(String(picked.size))}</span> : null}
            </div>
          ) : null}
          <div id="captain-operations">
          {canGift && country && (picked.size > 0 || allMatching) ? (
            <CaptainOperationsBar
              country={country}
              selected={[...picked]}
              all={allMatching}
              total={total ?? 0}
              filter={filter}
              onDone={(message) => {
                setDone(message);
                setPicked(new Set());
                setAllMatching(false);
                void load();
              }}
            />
          ) : null}
          </div>

          <Table
            toolbar={
              <TableSearch value={search.text} onChange={search.setText} placeholder="ابحث باسم الكابتن أو رقمه…" />
            }
            searching={search.searching || Boolean(cityId || category || from || to || preset || approvedFrom || approvedTo)}
            noResults={NO_RESULTS}
            columns={COLUMNS}
            headers={["الكابتن", "المدينة والمركبة", "الحال", "الوثائق", "الاشتراك", "آخر نشاط", ""]}
            rows={rows}
            keyOf={(row) => row.driver_id}
            selection={{
              selected: picked,
              onChange: (next) => {
                setAllMatching(false);
                setPicked(next);
              },
              actions: (selected, clear) => (
                <span className="ad-cap-bulk">
                  {total !== null && rows !== null && total > rows.length && !allMatching ? (
                    <Button size="sm" variant="secondary" onClick={() => setAllMatching(true)}>
                      اختر كلَّ النتائج ({digits(String(total))})
                    </Button>
                  ) : null}
                  {allMatching ? <span className="ad-tone-muted">كلُّ النتائج: {digits(String(total ?? 0))}</span> : null}
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => void remind(allMatching ? "all" : [...selected]).then(clear)}
                  >
                    <Icon name="forward_to_inbox" /> تذكير بالوثائق الناقصة
                  </Button>
                  {canGift ? (
                    <Button size="sm" onClick={() => document.getElementById("captain-operations")?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                      أيام مجانية وشارات
                    </Button>
                  ) : null}
                </span>
              ),
            }}
            empty={{ title: "لا كباتن في هذا اللسان", hint: "بدّل اللسان أو المرشّحات أو الدولة من الرأس." }}
            render={(row) => (
              <>
                <Link to={`/drivers/${row.driver_id}/review`} className="ad-person ad-cap-person" data-label="الكابتن">
                  <CaptainPhoto row={row} />
                  <span className="ad-person-text">
                    <span className="ad-person-name">{row.name}</span>
                    <span dir="ltr" className="ad-ltr ad-tone-muted ad-cap-phone">
                      {row.phone}
                    </span>
                  </span>
                </Link>

                <span className="ad-cap-where" data-label="المدينة والمركبة">
                  <span>{(row.city_id && cityName.get(row.city_id)) || "—"}</span>
                  <span className="ad-tone-muted">{row.vehicle_label ?? "بلا مركبة"}</span>
                </span>

                <span className="ad-chips" data-label="الحال">
                  <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
                  <TestAccountBadge isTest={row.is_test} />
                  <ExceptionalBadge exceptional={row.exceptional} deadline={row.documents_deadline_at} />
                  {row.ambassador ? <Badge tone="ink">سفير TAXO</Badge> : null}
                  {row.founder_number ? <Badge tone="ink">مؤسس رقم {digits(String(row.founder_number))}</Badge> : null}
                  <LiveBadge row={row} />
                </span>

                <span data-label="الوثائق">
                  <DocsProgress row={row} />
                </span>

                <span data-label="الاشتراك">
                  <SubscriptionLine row={row} />
                </span>

                <span className="ad-cap-seen" data-label="آخر نشاط">
                  <span className="ad-tone-muted">{row.last_seen_at ? sinceNow(row.last_seen_at) : "لم يظهر بعد"}</span>
                  <OnlineHours row={row} />
                </span>

                <span className="ad-row-end">
                  <button
                    type="button"
                    className="ad-round ad-round-sm"
                    aria-label={`أفعال: ${row.name}`}
                    aria-haspopup="dialog"
                    onClick={() => setMenu(row)}
                  >
                    <Icon name="more_vert" />
                  </button>
                </span>
              </>
            )}
          />

        </>
      ) : null}

      {view === "operations" && country ? (
        canGift ? (
          <>
            <OperationsLog country={country} />
            {/* **دفعاتُ الطريقة السابقة** (§١٣٢) — تُقرأ ويُتراجع عنها هنا */}
            {isAdmin ? (
              <details className="mt-12">
                <summary className="text-12.5 font-bold text-ink">دفعات أيام سابقة</summary>
                <BulkDaysCard country={country} selected={[]} visibleIds={[]} onSelectAll={() => undefined} onClear={() => undefined} />
              </details>
            ) : null}
          </>
        ) : (
          <p className="mt-12 text-12.5 text-muted">هذه الصفحة للمالك ومن يعطيه صلاحية «مال الحملات».</p>
        )
      ) : null}

      {view === "requests" ? (
        <>
          <PendingDeletions onError={setError} />
          <Deactivations onError={setError} />
        </>
      ) : null}

      {view === "money" ? (
        <>
          <Advances onError={setError} />
          <DriverDebts onError={setError} />
        </>
      ) : null}

      {view === "documents" && country ? (
        <>
          <ReminderCard country={country} />
          <ExpiringDocumentsCard
            country={country}
            onOpen={(driverId) => navigate(`/drivers/${driverId}/review`)}
          />
          <DocumentSettingsCard country={country} />
        </>
      ) : null}

      {menu ? (
        <Sheet title={menu.name} onClose={() => setMenu(null)}>
          {(
            [
              { label: "مراجعة", go: "" },
              { label: "الوثائق", go: "#documents" },
              { label: "هدية الحملة", go: "#gift" },
              { label: "أيّام مجّانيّة", go: "#days" },
            ] as const
          ).map((item) => (
            <SheetRow
              key={item.label}
              onClick={() => {
                setMenu(null);
                navigate(`/drivers/${menu.driver_id}/review${item.go}`);
              }}
            >
              {item.label}
            </SheetRow>
          ))}
          {isAdmin && menu.status === "pending" && menu.missing_required.length === 0 && menu.documents_pending === 0 ? (
            <SheetRow
              onClick={() => {
                const row = menu;
                setMenu(null);
                void approve(row);
              }}
            >
              اعتماد
            </SheetRow>
          ) : null}
          {(menu.documents ?? []).some((doc) => doc.state === "missing" || doc.state === "rejected") ? (
            <SheetRow
              onClick={() => {
                const id = menu.driver_id;
                setMenu(null);
                void remind([id]);
              }}
            >
              تذكير بالوثائق الناقصة
            </SheetRow>
          ) : null}
        </Sheet>
      ) : null}
    </Shell>
  );
}

/** **التذكيرُ اليوميُّ الآليّ** (البند ٩) — إعدادُ الدولة ونتائجُه: كم أُرسل وكم أكمل وثائقه بعده. */
function ReminderCard({ country }: { country: CountryCode }) {
  const { isAdmin } = useSession();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [summary, setSummary] = useState<ReminderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    setSettings(null);
    getReminderSettings(country).then(setSettings).catch(() => setError("تعذّر قراءة الإعداد"));
    getReminderSummary(country).then(setSummary).catch(() => undefined);
  }, [country]);
  if (settings === null) return <ErrorNote message={error} />;
  const time = `${String(settings.hour).padStart(2, "0")}:${String(settings.minute).padStart(2, "0")}`;
  return (
    <div className="card mt-16 p-16 ad-cap-reminder">
      <h3 className="ad-dh">التذكيرُ اليوميُّ بالوثائق الناقصة</h3>
      <p className="ad-box-hint">
        مرّةً في اليوم لمن ينتظر الاعتماد وتنقصه وثائق — يسمّي الناقصَ ويفتح شاشةَ الرفع، ويتوقّف حين تكتمل. لا يُرسَل ليلاً أبداً.
      </p>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <div className="ad-cap-reminder-grid">
        <Checkbox
          checked={settings.enabled}
          disabled={!isAdmin}
          onChange={(enabled) => setSettings({ ...settings, enabled })}
        >
          مُشغَّل
        </Checkbox>
        <label className="ad-cap-reminder-field">
          <span>الوقت (بتوقيت الدولة)</span>
          <input
            className="fld"
            type="time"
            min="09:00"
            max="20:59"
            value={time}
            disabled={!isAdmin}
            onChange={(event) => {
              const [hour, minute] = event.target.value.split(":").map(Number);
              if (Number.isFinite(hour) && Number.isFinite(minute)) setSettings({ ...settings, hour, minute });
            }}
          />
        </label>
        <label className="ad-cap-reminder-field">
          <span>أقصى الأيّام</span>
          <input
            className="fld"
            type="number"
            min={1}
            max={60}
            value={settings.max_days}
            disabled={!isAdmin}
            onChange={(event) => setSettings({ ...settings, max_days: Number(event.target.value) || 1 })}
          />
        </label>
        <Checkbox
          checked={settings.skip_if_manual}
          disabled={!isAdmin}
          onChange={(skip_if_manual) => setSettings({ ...settings, skip_if_manual })}
        >
          تخطَّ من ذُكِّر يدويّاً في اليوم نفسِه
        </Checkbox>
      </div>
      {isAdmin ? (
        <Button
          size="sm"
          onClick={() => {
            setError(null);
            saveReminderSettings(country, {
              enabled: settings.enabled,
              hour: settings.hour,
              minute: settings.minute,
              max_days: settings.max_days,
              skip_if_manual: settings.skip_if_manual,
            })
              .then((saved) => {
                setSettings(saved);
                setDone("حُفظ الإعداد");
              })
              .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ"));
          }}
        >
          احفظ
        </Button>
      ) : null}
      <p className="ad-box-hint">
        {settings.test_accounts_until
          ? `حساباتُ التجربة مشمولةٌ في التذكير الآليّ حتى ${settings.test_accounts_until}، ثم تُستثنى.`
          : "حساباتُ التجربة تُشمل أوّلَ ثلاثة أيّامٍ من أوّل تشغيلٍ آليّ، ثم تُستثنى."}
      </p>
      {summary ? (
        <dl className="ad-cap-reminder-stats">
          <div>
            <dt>يدويّ ({digits(String(summary.days))} يوماً)</dt>
            <dd>{digits(String(summary.sent_manual))}</dd>
          </div>
          <div>
            <dt>آليّ</dt>
            <dd>{digits(String(summary.sent_auto))}</dd>
          </div>
          <div>
            <dt>كباتن ذُكِّروا</dt>
            <dd>{digits(String(summary.drivers_reminded))}</dd>
          </div>
          <div>
            <dt>أكملوا وثائقهم بعده</dt>
            <dd>{digits(String(summary.completed_after))}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
