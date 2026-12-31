/** المستخدمون والصلاحيات — SPEC القسم 13/8.
 *
 * **وصارت المصفوفةُ جدولاً يُقرأ ويُكتب** (البند ٥، §39٫٥، قرارُ المالك
 * 2026-09-02) — **وكان هذا الملفُّ يقول عكسَه**: «ثابتةٌ في الكود لا في جدول».
 *
 * **وعلّةُ المنعِ القديمة كانت صحيحةً وزالت**: «خليةٌ تُنقر تعني جدولَ صلاحيات
 * يصير مصدرَ الحقيقة بدل الكود» — **والجدولُ اليومَ هو الحارسُ نفسُه**:
 * `require_permission` يقرأ الصفوفَ في كلِّ طلب، **فلا حالتان تختلفان**.
 * ومن أطفأ خليةً هنا أطفأ باباً حقيقياً.
 *
 * **والأربعَ عشرةَ مشتقّةٌ من الموجّهات لا مخترعة** (اثنتا عشرةَ بالدور، **واثنتان بالاسم وحدَه** — §٦٦)، **والغيابُ يُقرأ «افتراضُ
 * الدور»** لا «لا يملك شيئاً» — ولذلك يُعرض `explicit` صراحةً.
 *
 * **وصار لها زرُّ «موظّفٌ جديد»** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٠، SPEC §١٢٨) — **نقضٌ صريحٌ** لسطرٍ كان هنا يقول «ولا زرَّ دعوة
 * مستخدم»: حسابٌ للّوحة وتطبيقِ المشرف باسم مستخدمٍ ودورٍ وصلاحيّات، **بلا هاتف**، وكلمتُه المؤقّتةُ تُعرض مرّةً ويغيّرها عند أوّل دخول.
 */

import { useCallback, useEffect, useState } from "react";

import { StaffCreateCard } from "@/components/StaffCreateCard";
import { ApiError } from "@/api/client";
import {
  listAdminPermissions,
  listUsers,
  setAdminPermissions,
  suspendStaff,
  unsuspendStaff,
} from "@/api/endpoints";
import type { AdminPermissions, User, UserRole } from "@/api/types";
import { ReviewersCard } from "@/components/ReviewersCard";
import { Shell } from "@/components/Shell";
import { Table } from "@/components/Table";
import { Badge } from "@/components/ui/Badge";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { moment } from "@/lib/format";
import { CALL_RECORDINGS_LISTEN, COSMETIC_GIFTS_GRANT, FOUNDERS_EXPORT, TRIP_CHATS_READ, refreshMyPermissions, useActsAsOwner } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ROLE_LABEL: Record<UserRole, string> = {
  // **المالكُ دورٌ بعينه** (SPEC §٧٦-ك/١) — و`admin` لم يعد «صلاحياتٍ كاملة» منذ أُخرج الحسّاسُ من افتراضه (§٦٦)
  owner: "المالك · كلُّ الصلاحيات",
  admin: "مشرف",
  support: "دعم فني",
  rider: "راكب",
  driver: "سائق",
  // **مراجعُ تحويلات BaridiMob** (SPEC §٨٢-ب/٥) — صفحةٌ واحدة، الجزائر وحدَها
  payment_reviewer: "مراجع تحويلات BaridiMob",
  // **بائعُ بطاقات TAXO في محلّ** (SPEC §١٠٠-ب/٥) — صفحةُ البيع وحدَها
  card_seller: "بائع بطاقات TAXO",
};

/** **الدورُ المعروض**: المالكُ يحمل `admin` معه (فكلُّ بابٍ إداريٍّ يفتح له)، فيُقرأ من `roles` لا من `role` وحدَه. */
const shownRole = (row: { role: UserRole; roles?: UserRole[] }): UserRole =>
  row.roles?.includes("owner") ? "owner" : row.role;

/** ما تفرضه الخلفية فعلاً — كلُّ سطرٍ يقابل حارساً في `core/deps.py`. */
/** أسماءُ الصلاحيات الأربعَ عشرةَ كما يعرضها العربيُّ — **والمفاتيحُ من
 *  الخلفية**: قائمةٌ تُكتب هنا بيدٍ تفترق عن التعداد أوّلَ عضوٍ يُضاف. */
const PERMISSION_LABEL: Record<string, string> = {
  "settings.write": "الإعدادات — التسعيرة والخطط والمفاتيح",
  "users.manage": "الحسابات والكباتن — الاعتماد والإيقاف والوثائق",
  "finance.manage": "المالية — الشحن والصرف والتسويات والاشتراكات",
  "growth.manage": "النمو — الحملات، وإنشاءُ الكوبونات والعروض وقيمُها ومكافآتُ الإحالات (ما يمسّ المال)",
  "fleet.manage": "الأسطول — المهامّ والشارات ومركبات المتجر",
  "providers.manage": "العقود وقوالب الرسائل",
  "backups.manage": "النسخ الاحتياطية",
  "payments.resolve": "فصل النزاعات",
  "read.only": "قراءة القوائم والتقارير",
  "security.manage": "الأمان — سياسة الدخول والعامل الثاني",
  "permissions.manage": "منح الصلاحيات ونزعها",
  "errors.read": "شاشة الأعطال — قراءتها وحسمُها",
  // **لا تُعطى افتراضاً لأحد** (SPEC §٦٥-د/٧) — المشرفُ الكاملُ بلا صفوفٍ لا يملكها، فتُمنح هنا بالاسم
  "finance.summary": "الملخّصات المالية — قراءة المجاميع ومن وراءها وتصديرُها (لا تُعطى افتراضاً)",
  // **الدولُ والحدود** (SPEC §٧٤-أ/٢–٣) — «بصلاحية المالك»: فتحُ الأسواق وإغلاقُها ورفعُ الحدود وقائمةُ السماح
  "markets.manage": "الدول والحدود — فتحُ الأسواق وإغلاقُها والعملُ خارج الحدود (لا تُعطى افتراضاً)",
  // **A36 — الحسّاستان** (§٦٦-ب/١٠، §٦٦-ج/١٦): لا تأتيان بالدور (`permissions.SENSITIVE`)، فتُمنحان من هذه الخلايا بالاسم
  [TRIP_CHATS_READ]: "قراءة محادثات الرحلات وبلاغاتها",
  // **إشعاراتُ النشاط** (SPEC §٨١) — «دورُ المالك وحدَه افتراضاً، وغيرُه إن منحه»
  "activity_alerts.receive": "إشعارات النشاط — كلُّ حسابٍ ومالٍ ورحلةٍ وشكوى على الهاتف والحاسوب (لا تُعطى افتراضاً)",
  // **دفترُ وسيط الدفع** (SPEC §٨٧/٤) — «للمالك ومن يأذن له»
  "facebook.manage": "فيسبوك — مراجعةُ منشورات صفحة Taxo وجدولتُها وتقاريرُها (لا تُعطى افتراضاً)",
  "stats.view": "الإحصاءات — زياراتُ الموقع وتحميلاتُه وأرقامُ Google Play (لا تُعطى افتراضاً)",
  "drivers.exceptional": "الاعتماد الاستثنائي — اعتمادُ سائقٍ بلا وثائقه، وطلبُها ومهلتُها، والتجميدُ وإلغاؤه (لا تُعطى افتراضاً)",
  "drivers.launch_gift": "منح هدية الحملة — اشتراكٌ مجّانيٌّ حتى نهاية حملة الإطلاق من حساب الكبتن، كما يُمنح آليّاً (لا تُعطى افتراضاً)",
  "captain.send": "إرسال كابتن لراكب — الركّابُ المنتظرون بأسمائهم والكباتنُ حولهم، و«أرسل لهذا الكابتن»؛ وكلُّ إرسالٍ مُسجَّل (لا تُعطى افتراضاً)",
  "live_map.view": "الخريطة الحيّة — مواقعُ الكباتن بأسمائهم والطلباتُ والرحلاتُ الجارية والخريطةُ الحراريّة؛ فتحُها مُسجَّل (لا تُعطى افتراضاً)",
  "marketing.manage": "التسويق — الحملاتُ والإشعاراتُ الجماعيّةُ والجمهورُ (عددٌ بلا أسماء) واللافتاتُ والنتائج؛ وحدَها لا ترى غيرَ قسم التسويق، ولا تغيّر قيمةَ مال: مبلغُ كوبونٍ أو قيمةُ عرضٍ تحتاج صلاحيّةَ «النمو»",
  "campaigns.money": "مال الحملات — أيّامُ الحملات وعمولتُها وتواريخُها وتفعيلُها وإيقافُها ومنحُها؛ «التسويق» وحدَه يكتب النصوصَ والجمهورَ ولا يفعّل (لا تُعطى افتراضاً)",
  "country.jo": "دولة: الأردن — من مُنح دولاً لا يرى غيرَها، ومن لم يُمنح أيّاً يرى الكلّ",
  "country.ly": "دولة: ليبيا — من مُنح دولاً لا يرى غيرَها، ومن لم يُمنح أيّاً يرى الكلّ",
  "country.dz": "دولة: الجزائر — من مُنح دولاً لا يرى غيرَها، ومن لم يُمنح أيّاً يرى الكلّ",
  "gateway_ledger.read": "دفتر SofizPay — معاملاتُ حساب التاجر من Stellar وتصديرُها (لا تُعطى افتراضاً)",
  [CALL_RECORDINGS_LISTEN]: "الاستماع إلى تسجيلات المكالمات",
  // **كانت غائبةً عن المصفوفة** (أمرُ المالك ٢٠٢٦-١٢-١٢): فمن مُنح كلَّ ما فيها حمل ٢٨ من ٢٩ ولم يرَ بطاقةَ المؤسس ولا رقمَه ولا شارتَه
  [FOUNDERS_EXPORT]: "بطاقات المؤسس — رقمُ المؤسس وشارتُه وبطاقاتُه في ملفّ الكابتن، ومعاينتُها وتنزيلُها مُسجَّلاً (لا تُعطى افتراضاً)",
  [COSMETIC_GIFTS_GRANT]: "إعطاء هدايا التأثيرات والسيارات — لكابتنٍ أو مجموعة، دائمةً أو لمدّة، مُسجَّلاً في التدقيق؛ بلا مالٍ ولا رصيد (لا تُعطى افتراضاً)",
};

/** **ما لا يُعطى افتراضاً لأحد** — ولا للمشرف الكامل: يُرسم تحت اسمه سطرٌ يقول ذلك. */
const NAMED_ONLY: ReadonlySet<string> = new Set([TRIP_CHATS_READ, CALL_RECORDINGS_LISTEN]);

const COLUMNS = "1.6fr 1.2fr 1.2fr 1fr";

export function UsersScreen() {
  // **المالكُ ونظيرُه الكامل** (أمرُ المالك ٢٠٢٦-١٢-١٢) — وحسابُ المالك نفسُه يبقى محميّاً في كلِّ صفّ (`row.roles.includes("owner")`)
  const owner = useActsAsOwner();
  const [rows, setRows] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    // الدوران في نداءين: القائمةُ تُفلتر بدورٍ واحد، والموظفون دوران
    const [admins, support] = await Promise.all([
      listUsers({ role: "admin", limit: 100 }),
      listUsers({ role: "support", limit: 100 }),
    ]);
    setRows([...admins, ...support]);
  }, []);

  useEffect(() => {
    load().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : "تعذّر قراءة الحسابات",
      ),
    );
  }, [load]);

  return (
    <Shell
      title="المستخدمون والصلاحيات"
      subtitle="دوران تفرضهما الخلفية على كل مسار — وما تخفيه الشاشة راحةٌ لا حماية"
    >
      <ErrorNote message={error} />
      <SuccessNote message={done} />

      <Table search
        columns={COLUMNS}
        headers={["المستخدم", "الهاتف", "الدور", "منذ"]}
        rows={rows}
        keyOf={(row) => row.id}
        empty={{
          title: "لا حسابات إدارية",
          hint: "أوّلُ حسابٍ إداريٍّ يُنشأ من سكربت التهيئة لا من هذه الشاشة.",
        }}
        render={(row) => (
          <>
            <span className="flex items-center gap-9">
              <span className="flex size-30 flex-none items-center justify-center rounded-full border border-line bg-surface-2 text-11 font-bold text-ink">
                {row.name.trim().slice(0, 1)}
              </span>
              <span className="min-w-0 truncate font-semibold text-ink">
                {row.name}
              </span>
            </span>

            <span dir="ltr" className="text-start text-muted">
              {row.phone}
            </span>

            <span>
              <Badge tone={row.role === "admin" ? "ink" : "muted"}>
                {ROLE_LABEL[shownRole(row)]}
              </Badge>
            </span>

            <span className="text-muted">{moment(row.created_at)}</span>
          </>
        )}
      />

      {/* **موظّفٌ جديد** (البند ١٠) — للمالك وحدَه، والخادمُ يحرسه (`OwnerUser`) */}
      {owner ? <StaffCreateCard labels={PERMISSION_LABEL} onDone={(message) => { setDone(message); void load(); }} /> : null}
      <PermissionsMatrix onError={setError} onDone={setDone} owner={owner} />
      {/* **حسابُ المراجع ينشئه المالكُ بيده** (SPEC §٨٢-ب/٥) — والخادمُ يحرسه (`OwnerUser`) */}
      {owner ? <ReviewersCard onDone={setDone} /> : null}
    </Shell>
  );
}



/** مصفوفةُ الصلاحيات — **تُقرأ من الحارس نفسِه وتُكتب فيه** (§39٫٥).
 *
 * **ولا تُخفى الخلايا عمّن لا يملك المنح**: `permissions.manage` يحرسه الخادم،
 * **وإخفاءُ الواجهة راحةٌ لا حماية** (§21) — فالجدولُ يُقرأ، والكتابةُ تُردّ
 * بنصِّها إن لم تُملك.
 *
 * **و«افتراضُ الدور» يُقال صراحةً**: مشرفٌ بلا صفوفٍ ليس بلا صلاحيات — **وهو
 * ما يجعل الجدولَ الفارغَ اليومَ مقروءاً على حقيقته**.
 */
function PermissionsMatrix({
  onError,
  onDone,
  owner,
}: {
  onError: (message: string) => void;
  onDone: (message: string) => void;
  /** **زرُّ الإيقاف للمالك وحدَه** — والخادمُ يحرسه (`OwnerUser`)، فإخفاؤه عن غيره راحةٌ لا حماية */
  owner: boolean;
}) {
  const [rows, setRows] = useState<AdminPermissions[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listAdminPermissions());
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : "تعذّر قراءة المصفوفة");
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(row: AdminPermissions, permission: string) {
    const next = row.permissions.includes(permission)
      ? row.permissions.filter((p) => p !== permission)
      : [...row.permissions, permission];
    setBusy(row.user_id);
    try {
      await setAdminPermissions(row.user_id, next);
      onDone(`حُدِّثت صلاحياتُ ${row.name}`);
      // **وما يرسمه الإطارُ يُقرأ من جديد** — تبويبُ المحادثة وصفحةُ البلاغات لا تبقى لمن نُزعت عنه للتوّ
      refreshMyPermissions();
      await load();
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(null);
    }
  }

  /** **إيقافُ موظّفٍ أو إعادتُه** — بسببٍ مكتوبٍ يُسأل عنه قبل النداء، ولا يُرسل بلا سبب */
  async function suspend(row: AdminPermissions) {
    const next = !row.blocked;
    const reason = window.prompt(
      next ? `سببُ إيقاف ${row.name} (يُكتب في سجلّ التدقيق):` : `سببُ إعادة ${row.name}:`,
    );
    if (!reason || reason.trim().length < 3) return;
    setBusy(row.user_id);
    try {
      await (next ? suspendStaff : unsuspendStaff)(row.user_id, reason.trim());
      onDone(next ? `أُوقف ${row.name} — لا يدخل اللوحة من الآن` : `أُعيد ${row.name} بصلاحيّاته كما كانت`);
      await load();
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(null);
    }
  }

  const keys = Object.keys(PERMISSION_LABEL);

  return (
    <section className="mt-22">
      <h2 className="mb-4 text-16 font-bold text-ink">مصفوفة الصلاحيات</h2>
      <p className="mb-12 max-w-prose text-11.5 leading-note text-muted">
        خليةٌ تُنقر هنا تفتح باباً أو تغلقه فعلاً — <b className="text-ink">هذا
        الجدولُ هو الحارسُ نفسُه</b>، يقرؤه الخادمُ في كلِّ طلب. ومشرفٌ بلا
        صفوفٍ ليس بلا صلاحيات: يُقرأ بافتراض دوره، ويقول العمودُ ذلك.
      </p>

      {rows === null ? (
        <Spinner className="mx-auto my-24" />
      ) : (
        <div className="overflow-x-auto rounded-16 border border-line bg-surface">
          <table className="w-full min-w-[52rem] text-12.5">
            <thead>
              <tr className="bg-surface-2 text-11 text-muted">
                <th className="p-12 text-start font-semibold">الصلاحية</th>
                {rows.map((row) => (
                  <th key={row.user_id} className="p-12 text-center font-semibold">
                    <span className="block text-ink">{row.name}</span>
                    <span className="block text-10.5">
                      {row.explicit ? "صفوفٌ ممنوحة" : "افتراضُ الدور"}
                    </span>
                    {row.blocked ? <span className="block text-10.5 font-bold text-danger">موقوف</span> : null}
                    {row.owner_like && !row.roles.includes("owner") ? (
                      <span className="block text-10.5 font-semibold text-ink" title="يحمل الصلاحيّاتِ كلَّها فيرى ما يراه المالك ويفعل ما يفعل؛ ولتضييقه انزع واحدةً منها">
                        نظيرُ المالك
                      </span>
                    ) : null}
                    {owner && !row.roles.includes("owner") ? (
                      <button
                        type="button"
                        disabled={busy === row.user_id}
                        onClick={() => void suspend(row)}
                        className="mt-6 rounded-8 border border-line px-8 py-2 text-10.5 font-semibold text-ink disabled:opacity-60"
                      >
                        {row.blocked ? "إعادة" : "إيقاف"}
                      </button>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key} className="border-t border-line">
                  <td className="p-12 text-ink">
                    {PERMISSION_LABEL[key]}
                    {NAMED_ONLY.has(key) ? (
                      <span className="block text-10.5 text-muted">
                        لا تُعطى افتراضاً لأيِّ مشرف ولا للمشرف الكامل — تُمنح بالاسم، وكلُّ فتحٍ أو استماعٍ يُسجَّل باسم صاحبه
                      </span>
                    ) : null}
                  </td>
                  {rows.map((row) => (
                    <td key={row.user_id} className="p-12">
                      <span className="flex justify-center">
                        <button
                          type="button"
                          disabled={busy === row.user_id}
                          aria-label={
                            row.permissions.includes(key) ? "مسموح" : "ممنوع"
                          }
                          onClick={() => void toggle(row, key)}
                          className={cn(
                            "flex size-28 items-center justify-center rounded-8 text-12 font-bold disabled:opacity-60",
                            row.permissions.includes(key)
                              ? "bg-accent text-accent-ink"
                              : "border border-line text-muted",
                          )}
                        >
                          {row.permissions.includes(key) ? "✓" : "—"}
                        </button>
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
