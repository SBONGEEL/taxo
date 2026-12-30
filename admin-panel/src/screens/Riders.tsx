/** الركّاب — SPEC القسم 13/3، و`DESIGN.md` §3.3/3.5.
 *
 * ثلاثة أشياء يفعلها القسم 13/3 وثلاثةٌ فقط: **قائمة، حظر، تجميد محفظة**.
 * والاثنان الأخيران **بابان لا باب**، والخلط بينهما يفقد نصف المعنى:
 *
 * - **الحظر يغلق الحساب كلَّه**: يُقرأ في كل طلبٍ مُصادَق عليه، فلا دخولَ ولا
 *   رحلة ولا تجديدَ جلسة.
 * - **وتجميدُ المحفظة يوقف حركةَ المال وحدها** ويبقي صاحبَها راكباً يدفع
 *   نقداً (القسم 4/13.3). ذاك عقابٌ على السلوك وهذا احتواءٌ لمالٍ مشبوه،
 *   والدمجُ بينهما يعني إمّا أن يُغلق حسابٌ لأجل شكٍّ مالي أو أن يبقى مالٌ
 *   مشبوهٌ يتحرك لأن صاحبَه لم يستحق الإغلاق.
 *
 * **والحسابُ غير محقق الرقم موسومٌ وقابلٌ للفلترة** (القسم 13/3): حالةٌ لا تقع
 * إلا بإطفاء مفتاح الطوارئ، ولا تُعالَج إن لم تُرَ.
 *
 * **والرصيد يُقرأ في الدرج لا في الصف**: هو مجموعُ الدفتر لا عمود، فنداءٌ لكل
 * صفٍّ في صفحةٍ من خمسين يعني خمسين استعلامَ جمع — نفس السبب الذي جعل عدَّ
 * وثائق الكبتن يقع داخل استعلام القائمة.
 *
 * **ولا زرَّ إنشاء حساب**: الحسابُ يُنشأ بإثبات رقمٍ من التطبيق (القسم 15/أ)،
 * وحسابٌ تفتحه اللوحة حسابٌ بلا إثباتٍ لرقمه.
 */

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  blockUser,
  freezeWallet,
  getUser,
  getRiderStats,
  getUserCounts,
  getWallet,
  listUsers,
  listWalletTransactions,
  unblockUser,
  unfreezeWallet,
} from "@/api/endpoints";
import type { User, Wallet, WalletTransaction } from "@/api/types";
import {
  AccountSection,
  ChargesSection,
  ControlsPart,
  RidesTab,
  type ControlPart,
} from "@/components/profile/Sections";
import { ProfileShell, TabColumns, type ProfileAction, type ProfileTab } from "@/components/profile/ProfileShell";
import { AuditHistory, OverviewStats, RecentActivity, useAccount, useCityName, useUserPhoto } from "@/components/profile/ProfileData";
import { countryName } from "@/lib/founder-art";
import { BulkNotify } from "@/components/BulkNotify";
import { CountryTotals } from "@/components/CountryTotals";
import { Shell } from "@/components/Shell";
import { Pills, Table, TableSearch } from "@/components/Table";
import { Badge } from "@/components/ui/Badge";
import { TestAccountBadge } from "@/components/ui/TestAccountBadge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { FormErrors, useFormError } from "@/lib/form-errors";
import { currencyLabel, moment, day } from "@/lib/format";
import { NO_RESULTS, useSearch } from "@/lib/search";
import { useSession } from "@/lib/session";
import { useActsAsOwner } from "@/lib/permissions";
import { WALLET_TX_LABEL } from "@/lib/labels";
import { OPEN_PROFILE_LABEL, OpenProfile } from "@/components/profile/OpenProfile";
import { CityEditor } from "@/components/profile/CityEditor";
import { digits, cn } from "@/lib/utils";

/** فلترةُ عرضٍ خالصة لا مرآةَ تعدادٍ في الخلفية — ولا قيمةَ فيها تساوي قيمةَ
 * عمود. القيم مسبوقةٌ بـ`only_` عمداً كي لا تتصادم أسماؤها مع `active` في
 * `SubscriptionStatus` ونظائرها: `check:enums` يرفض اتحاداً يخلط قيمةَ تعدادٍ
 * حقيقيةً بقيمةٍ مخترعة — وهي بصمةُ الاتحاد المنسوخ ثم المزيد عليه. وإعفاءٌ
 * بالاسم كان سيُطفئ الحارسَ عن كل اتحادٍ يُسمّى `Filter` بعدها.
 */
type RiderFilter = "only_active" | "only_blocked" | "only_unverified" | "only_approved_captain" | "only_test";

// **من `lib/labels.ts`** — و**بمرآةِ التعداد لا `Record<string, string>`**:
// الشكلُ الفضفاضُ كان يمرّر نوعاً جديداً بلا ترجمةٍ فيُعرض خاماً في كشفٍ ماليّ
const TX_LABEL = WALLET_TX_LABEL;

const COLUMNS = "1.6fr 1.2fr 1fr 1fr 1.1fr 1fr";

type RiderStats = { user_id: string; rides: number; completed: number; peak_hour: number | null };

/** **رحلاتُه وساعةُ طلبه الغالبة** (أمرُ المالك ١٩/١٢ §٣) — بتوقيت دولته */
function RiderLine({ stats }: { stats: RiderStats | undefined }) {
  if (!stats) return <>لا رحلات بعد</>;
  const peak = stats.peak_hour === null ? "" : ` · يطلب غالباً ${digits(`${String(stats.peak_hour).padStart(2, "0")}:00`)}`;
  return (
    <>
      {digits(String(stats.rides))} رحلة ({digits(String(stats.completed))} اكتملت){peak}
    </>
  );
}

const riderTotals = () => getUserCounts("rider");

export function RidersScreen() {
  const { country } = useCountry();
  const { isAdmin } = useSession();
  const actsAsOwner = useActsAsOwner();

  const [filter, setFilter] = useState<RiderFilter | "all">("all");
  const search = useSearch();
  const [rows, setRows] = useState<User[] | null>(null);
  const [open, setOpen] = useState<User | null>(null);
  // **الدرجُ المفتوحُ يُحدَّث من القائمة الجديدة** (البند ٦) — بعد كلِّ فعلٍ فيه
  useEffect(() => {
    if (rows === null) return;
    setOpen((current) =>
      current === null ? current : rows.find((candidate) => candidate.id === current.id) ?? current,
    );
  }, [rows]);
  // **بطاقةُ الراكب** (أمرُ المالك ١٩/١٢ §٣): رحلاتُه وساعةُ طلبه الغالبة — نداءٌ واحدٌ للصفحة المعروضة لا لكلِّ صفّ
  const [riderStats, setRiderStats] = useState<Map<string, RiderStats>>(new Map());
  useEffect(() => {
    setRiderStats(new Map());
    if (!rows || rows.length === 0) return;
    let alive = true;
    getRiderStats(
      country,
      rows.slice(0, 200).map((row) => row.id),
    )
      .then((found) => alive && setRiderStats(new Map(found.map((row) => [row.user_id, row]))))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [rows, country]);
  // وما حُمّل بالتمرير تُقرأ رحلاتُه معه — صفحةً صفحة
  const moreStats = useCallback(
    (extra: User[]) => {
      if (extra.length === 0) return;
      getRiderStats(country, extra.map((row) => row.id))
        .then((found) => setRiderStats((current) => new Map([...current, ...found.map((row) => [row.user_id, row] as const)])))
        .catch(() => undefined);
    },
    [country],
  );
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // **الاختيارُ يُمسح كلَّما تغيّرت القائمة** (تحت، في `load`): من اختار
  // خمسةً ثمّ بدّل المرشِّح **لا يرى ما اختار**، وزرُّ فعلٍ يعمل على غائبٍ
  // عن الشاشة هو «لا يُعتمد ما لا يُرى» بعينه
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  // **يفتح ما يقوله العنوان** — وجهةُ البحث العامّ (§39٫١٢٫٤).
  //
  // **ويُقرأ بمعرّفه لا من الصفحة المعروضة**: `GET /admin/users/{id}` بابٌ
  // قائمٌ منذ §37، **وحسابٌ خارج الصفحة الأولى كان لا يُفتح أبداً** لو انتظرنا
  // القائمة. **وصفرُ بابٍ جديدٍ بُني لهذا.**
  const [params, setParams] = useSearchParams();
  const wanted = params.get("open");
  useEffect(() => {
    if (wanted === null) return;
    let alive = true;
    getUser(wanted)
      .then((user) => {
        if (alive) setOpen(user);
      })
      .catch((caught) =>
        setError(
          caught instanceof ApiError ? caught.message : "تعذّرت قراءةُ الحساب",
        ),
      )
      // **ويُمحى المُعامل بعد فتحه**: عنوانٌ يبقى يقول «افتح» يعيد فتحَ الدرج
      // كلَّما أُغلق — **فيصير الإغلاقُ لا يُغلق**
      .finally(() => {
        if (!alive) return;
        params.delete("open");
        setParams(params, { replace: true });
      });
    return () => {
      alive = false;
    };
  }, [wanted, params, setParams]);

  const load = useCallback(async () => {
    setRows(null);
    // **ولا يبقى اختيارٌ لصفوفٍ لم تعد معروضة** — لا فعلَ على ما لا يُرى
    setPicked(new Set());
    setRows(
      await listUsers({
        role: "rider",
        country_code: country,
        is_blocked:
          filter === "only_blocked"
            ? true
            : filter === "only_active"
              ? false
              : undefined,
        phone_verified: filter === "only_unverified" ? false : undefined,
        test_only: filter === "only_test" ? true : undefined,
        approved_captain: filter === "only_approved_captain" ? true : undefined,
        q: search.term,
      }),
    );
  }, [country, filter, search.term]);

  useEffect(() => {
    load().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : "تعذّر قراءة القائمة",
      ),
    );
  }, [load]);

  return (
    <Shell
      title="الركّاب"
      subtitle="حظرُ الحساب وتجميدُ المحفظة بابان مختلفان — والأول يغلق كل شيء والثاني يوقف المال وحده"
    >
      <CountryTotals label="كلُّ الركّاب" read={riderTotals} />
      <Pills
        value={filter}
        onPick={(key) => setFilter(key)}
        options={[
          { key: "all", label: "الكل" },
          { key: "only_active", label: "نشطون" },
          { key: "only_blocked", label: "محظورون" },
          { key: "only_unverified", label: "رقمٌ غير مُثبت" },
          // **المعتمدُ وحدَه** — لا بانتظارٍ ولا مرفوضٌ ولا موقوف (أمرُ المالك ٣١/١٢، ثالثاً)
          { key: "only_approved_captain", label: "لديهم حساب كابتن معتمد" },
          // **حساباتُ التجربة بمرشّحها المنفصل وحدَه** (أمرُ المالك ١٦/١٢، ٣ب) — لصاحب كلِّ الصلاحيّات؛ والقوائمُ الأخرى بلاها
          ...(actsAsOwner ? [{ key: "only_test" as const, label: "حسابات التجربة" }] : []),
        ]}
      />

      <ErrorNote message={error} />
      <SuccessNote message={done} />

      <div className={error || done ? "mt-12" : undefined}>
        <Table
          toolbar={
            <TableSearch
              value={search.text}
              onChange={search.setText}
              placeholder="ابحث باسم الراكب أو رقمه…"
            />
          }
          searching={search.searching}
          noResults={NO_RESULTS}
          columns={COLUMNS}
          headers={["الراكب", "الهاتف", "الحالة", "منذ", "رحلاته", ""]}
          rows={rows}
          onExtra={moreStats}
          keyOf={(row) => row.id}
          // **الاختيارُ للمشرف وحدَه**: الإرسالُ يحتاج `users.manage`،
          // **وعمودٌ يُرى ثمّ يرتدّ ٤٠٣ يعلّم إعادةَ المحاولة** بدل أن يقول
          // إن القرارَ ليس له (قاعدةُ `Drivers.tsx`)
          selection={
            isAdmin
              ? {
                  selected: picked,
                  onChange: setPicked,
                  actions: (selected, clear) => (
                    <BulkNotify
                      userIds={[...selected]}
                      onClear={clear}
                      onDone={setDone}
                    />
                  ),
                }
              : undefined
          }
          empty={{
            title: "لا ركّاب في هذه الحال",
            hint: "بدّل الفلترة أو الدولة، أو امسح نصّ البحث.",
          }}
          render={(row) => (
            <>
              <span className="ad-person">
                <span className="ad-person-avatar" aria-hidden="true">
                  {row.name.trim().slice(0, 1)}
                </span>
                <span className="ad-person-text">
                  <span className="ad-person-name">{row.name}</span>
                  {/* **الشارةُ بابٌ**: تفتح ملفَّ الكابتن نفسِه */}
                  {row.approved_driver_id ? (
                    <OpenProfile
                      kind="driver"
                      id={row.approved_driver_id}
                      search={row.phone}
                      label="كابتن معتمد"
                      className="t2-chip ad-chip ad-chip-link"
                    />
                  ) : null}
                </span>
              </span>

              <span dir="ltr" className="ad-ltr ad-tone-muted">
                {row.phone}
              </span>

              <span className="ad-chips">
                {row.is_blocked ? (
                  <Badge tone="danger">محظور</Badge>
                ) : (
                  <Badge tone="ok">نشط</Badge>
                )}
                {!row.phone_verified ? (
                  <Badge tone="warn">رقمٌ غير مُثبت</Badge>
                ) : null}
                {/* **راكبُ تجربة** (SPEC §٦٥-ج) */}
                <TestAccountBadge isTest={row.is_test} />
              </span>

              <span className="ad-tone-muted">{moment(row.created_at)}</span>

              <span className="ad-tone-muted" data-label="رحلاته">
                <RiderLine stats={riderStats.get(row.id)} />
              </span>

              {/* **زرٌّ ثانويٌّ لا رابط** (A06): الملفُّ هو فعلُ الصفّ الوحيد، وكذلك «الوثائق والقرار» في قائمة الكباتن */}
              <span className="ad-row-end">
                <Button size="sm" variant="secondary" onClick={() => setOpen(row)}>
                  {OPEN_PROFILE_LABEL}
                </Button>
              </span>
            </>
          )}
        />
      </div>

      {open ? (
        <RiderDrawer
          user={open}
          canDecide={isAdmin}
          onClose={() => setOpen(null)}
          // **الفعلُ لا يُغلق الدرج** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٦)
          onChanged={(message) => {
            setDone(message);
            void load();
          }}
        />
      ) : null}
    </Shell>
  );
}

/** الدرج — `DESIGN.md` §3.5. */
function RiderDrawer({
  user,
  canDecide,
  onClose,
  onChanged,
}: {
  user: User;
  canDecide: boolean;
  onClose: () => void;
  onChanged: (message: string) => void;
}) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ledger, setLedger] = useState<WalletTransaction[] | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useFormError();
  const error = form.message;
  const setError = form.setMessage;
  const [note, setNote] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    // **ويُعلَن الجانب** (§46٫٦): درجُ الراكب يعرض محفظتَه، **وحسابٌ يحمل
    // الدورين كان يرتدّ `409 wallet_owner_undecided` فتبقى البطاقةُ على
    // دوّارةٍ أبداً**. **والخلفيةُ كانت مُحقّة** — والناقصُ الإعلان.
    setWallet(await getWallet(user.id, "rider"));
    setLedger(await listWalletTransactions(user.id, 10, "rider"));
  }, [user.id]);

  useEffect(() => {
    loadWallet().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : "تعذّر قراءة المحفظة",
      ),
    );
  }, [loadWallet]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged(message);
      return true;
    } catch (caught) {
      form.capture(caught, "تعذّر التنفيذ");
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** التجميدُ لا يغلق الدرج: قرارٌ على المحفظة وحدها، والصفحةُ لا تتغيّر به. */
  async function toggleFreeze() {
    if (wallet === null) return;
    setBusy(true);
    setError(null);
    try {
      const written = reason.trim() || undefined;
      // **ومحفظةُ الراكب باسمها** (1-أ/6): هذا درجُ الراكب، والتجميدُ صار
      // صفةَ محفظةٍ — فمحفظةُ كبتنه (إن كان كبتناً) لا تتأثّر، **ولها زرُّها
      // في درجه**. وبلا الإعلان يرتدّ البابُ ٤٠٩ لحاملِ الدورين
      setWallet(
        wallet.frozen
          ? await unfreezeWallet(user.id, written, "rider")
          : await freezeWallet(user.id, written, "rider"),
      );
      setNote(
        wallet.frozen ? "رُفع تجميد محفظة الراكب" : "جُمّدت محفظة الراكب",
      );
    } catch (caught) {
      form.capture(caught, "تعذّر التنفيذ");
    }
    setBusy(false);
  }

  const [round, setRound] = useState(0);
  const account = useAccount(user.id, undefined, round);
  const live = account ?? user;
  const city = useCityName(user.country_code, user.city_id);
  // **صورتُه في الرأس** (أمرُ المالك ١٦/١٢ الثاني) — من الحساب الحيّ، فتتبع رفعَه وحذفَه عند كلِّ فتح
  const photo = useUserPhoto(user.id, live.photo_rev);
  /** فعلٌ وقع وأُبلغ به الأبُ: النافذةُ تُغلق وحدَها، ونتيجتُه في رأس الملفّ، والحسابُ يُعاد. */
  const settled = (message: string, close: () => void) => {
    setNote(message);
    setRound((value) => value + 1);
    close();
  };
  const acted = (message: string, close?: () => void) => {
    setNote(message);
    setRound((value) => value + 1);
    onChanged(message);
    close?.();
  };
  const part = (which: ControlPart) => (close: () => void) => (
    <ControlsPart userId={user.id} part={which} onChanged={(message) => acted(message, close)} />
  );
  const reasonField = (
    <Field
      label="السبب"
      name="reason"
      placeholder="يدخل سجل التدقيق ولا يصل صاحب الحساب — ويصحب الحظر والتجميد معاً"
      value={reason}
      maxLength={255}
      onChange={(event) => setReason(event.target.value)}
    />
  );

  // **الأفعالُ نفسُها بحرّاسها** (الأمرُ السادسَ عشر/A٢): الحظرُ والتجميدُ لـ`admin` وحدَه كما كانا، والرسالةُ والتعديلُ كما في «التحكّم والتواصل»
  const actions: ProfileAction[] = [
    { key: "message", label: "رسالة", icon: "forward_to_inbox", title: "رسالةٌ إلى الراكب", sheet: part("message") },
    ...(canDecide
      ? [
          {
            key: "block",
            label: live.is_blocked ? "رفع الحظر" : "حظر",
            icon: "lock",
            danger: !live.is_blocked,
            title: "حظرُ الحساب",
            sheet: (close: () => void) => (
              <div className="ad-drawer-reason">
                {reasonField}
                <ErrorNote message={error} />
            <div className="ad-decide">
              {live.is_blocked ? (
                <Button
                  size="md"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => unblockUser(user.id, reason.trim() || undefined),
                      "رُفع الحظر عن الحساب",
                    ).then((ok) => ok && settled("رُفع الحظر عن الحساب", close))
                  }
                >
                  رفع الحظر
                </Button>
              ) : (
                <Button
                  size="md"
                  variant="danger"
                  disabled={busy || reason.trim().length < 3}
                  onClick={() =>
                    void run(
                      () => blockUser(user.id, reason.trim()),
                      "حُظر الحساب — لا يدخل ولا يطلب رحلة",
                    ).then((ok) => ok && settled("حُظر الحساب — لا يدخل ولا يطلب رحلة", close))
                  }
                >
                  حظر الحساب
                </Button>
              )}
            </div>
                <p className="ad-hint">الحظرُ يسري على الجلسة القائمة فوراً: العمود يُقرأ في كل طلب، فلا ينتظر انتهاء التوكن.</p>
              </div>
            ),
          },
          { key: "signout", label: "إخراج", icon: "logout", danger: true, title: "الإخراجُ من كلِّ الأجهزة", sheet: part("signout") },
        ]
      : []),
    { key: "edit", label: "تعديل", icon: "edit_note", title: "تعديلُ البيانات", sheet: part("edit") },
  ];

  const tabs: ProfileTab[] = [
    {
      key: "overview",
      label: "نظرة عامة",
      content: (
        <TabColumns>
          <div className="ad-pf-span">
            <OverviewStats side="rider" userId={user.id} />
          </div>
          <RecentActivity ids={[user.id]} />
          <div>
            {/* **والصفُّ يُمرَّر لأن الشاشةَ تملكه**: `GET /admin/users` يردّ `UserOut` نفسَه */}
            <AccountSection userId={user.id} known={live} fallbackName={user.name} />
            <CityEditor scope="rider" id={user.id} country={user.country_code} current={user.city_id} canEdit={canDecide} />
          </div>
        </TabColumns>
      ),
    },
    {
      key: "finance",
      label: "المالية",
      content: (
        <TabColumns>
          <section>
            <h3 className="ad-dh">المحفظة</h3>
        {wallet === null ? (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        ) : (
          <div className="ad-box">
            {/* **الرصيدُ رقمُ الهوية** (Unbounded) وعملتُه بعده بالخافت — مصوغاً كما وصل من الدفتر */}
            <div className="ad-amount">
              <span className="ad-num ad-balance">{digits(wallet.balance)}</span>
              <span className="ad-cur">{currencyLabel(wallet.currency)}</span>
            </div>
            <p className="ad-box-hint">
              رصيدٌ محسوبٌ من الدفتر لا عمودٌ مخزَّن — ولا يُعدَّل قيدٌ بل يُكتب
              قيدٌ مضاد.
            </p>
            {canDecide ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleFreeze()}
                className={cn(
                  "ad-btn ad-btn-sm mt-12",
                  wallet.frozen ? "ad-btn-secondary" : "ad-btn-warn",
                )}
              >
                {wallet.frozen ? "رفع التجميد" : "تجميد محفظة الراكب"}
              </button>
            ) : null}
          </div>
        )}

        {ledger && ledger.length > 0 ? (
          <>
            <h3 className="ad-dh">آخر الحركات</h3>
            <div className="ad-box ad-box-list">
              <ul className="ad-mini">
                {ledger.map((entry) => (
                  <li key={entry.id}>
                    <div className="ad-mini-row">
                      <span className="ad-mini-main">
                        <span className="ad-mini-title">
                          {TX_LABEL[entry.type] ?? entry.type}
                        </span>
                        <span className="ad-mini-at">
                          {moment(entry.created_at)}
                          {/* **الرصيدُ بعدها من الدفتر** (§٧٦-ع/٥) — كان يصل ولا يُرسم، فيفصل المشرفُ في شكوى رصيدٍ
                              بحركاتٍ لا يرى أثرَها. نصّاً كما وصل، لا مجموعاً في الشاشة (§14) */}
                          {" · "}الرصيد بعدها{" "}
                          <span dir="ltr">{digits(entry.balance_after)}</span>
                        </span>
                      </span>
                      <span
                        className={cn(
                          "ad-ledger-amount",
                          entry.amount.startsWith("-")
                            ? "ad-tone-danger"
                            : "ad-tone-ok",
                        )}
                      >
                        {digits(entry.amount)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}
            {canDecide ? <div className="ad-drawer-reason">{reasonField}</div> : (
              <p className="ad-drawer-note">الحظرُ والتجميد لـ admin وحده — القسم 13/8 يعطي الدعمَ قراءةً ومعالجةَ نزاعات.</p>
            )}
          </section>
          <ChargesSection userId={user.id} country={user.country_code} />
        </TabColumns>
      ),
    },
    { key: "rides", label: "الرحلات", content: <RidesTab side="rider" id={user.id} /> },
    { key: "log", label: "السجل", content: <AuditHistory ids={[user.id]} /> },
  ];

  return (
    <FormErrors value={form.field}>
      <ProfileShell
        name={user.name}
        onClose={onClose}
        phone={user.phone}
        photo={photo}
        badges={
          <>
            {live.is_blocked ? <Badge tone="danger">محظور</Badge> : <Badge tone="ok">نشط</Badge>}
            {live.photo_rev && live.photo_hidden_at ? <Badge tone="warn">صورتُه محجوبةٌ ببلاغ</Badge> : null}
            {live.phone_verified ? <Badge tone="ok">موثَّق</Badge> : <Badge tone="warn">رقمٌ غير مُثبت</Badge>}
            {wallet?.frozen ? <Badge tone="warn">محفظةُ الراكب مجمّدة</Badge> : null}
            <TestAccountBadge isTest={user.is_test} />
          </>
        }
        facts={[
          { icon: "pin_drop", label: "الدولة والمدينة", text: city ? `${countryName(user.country_code)} · ${city}` : countryName(user.country_code) },
          { icon: "event", label: "الانضمام", text: `انضمّ ${day(user.created_at)}` },
        ]}
        actions={actions}
        tabs={tabs}
        notice={
          error || note ? (
            <div className="ad-stack mb-12">
              <ErrorNote message={error} />
              <SuccessNote message={note} />
            </div>
          ) : null
        }
      />
    </FormErrors>
  );
}
