/** حسابي — SPEC القسم 12، **بلغة TAXO 2.0** «C23» (`design/t2-new/captain/C23-account.dc.html`) في المظهرين والورديّ.
 *
 * صفحةُ عبورٍ لا صفحةُ تحرير: ما يملك الكبتن تغييرَه من ملفه حقلٌ واحد
 * (`cliq_alias` عبر `PATCH /drivers/me`)، ومكانُه الإعدادات مع بقية ما
 * يُحفظ. أما اسمُه ورقمُه فلا منفذَ لتعديلهما — ورقمُه بالذات **هوية الدخول
 * وقد أُثبتت مرةً** (`users.phone_verified_at`)، فتغييرُه من شاشةٍ بلا إعادة
 * إثبات بابٌ لسرقة حساب. فيُعرضان ولا يُحرَّران.
 *
 * ولا مبدّلَ لغةٍ في الرأس: التطبيق عربيٌّ وحده (`DESIGN-DECISIONS` بند 18).
 *
 * **والشكلُ من عائلة TAXO 2.0** (§٦٢/٦–٧): بنيةُ «R15» حسابِ الراكب — الحرفُ في دائرةٍ والاسمُ والرقمُ، ثمّ القائمةُ، ثمّ الخروج —
 * **بصفوف «C15»** (أيقونةٌ وعنوانٌ وتلميحٌ وسهم) وبطاقةِ حالٍ بمربّعات «C12». **والمنطقُ حرفاً**: النداءُ نفسُه (`GET
 * /subscriptions/me`)، والمفاتيحُ نفسُها تحجب صفوفَها، والجملُ نفسُها، وورقةُ تأكيدِ إنهاء الجلسات قبل أن يقع.
 */

import { REQUIRED_DOCUMENTS } from "@/lib/documents";
import { countOf, DAYS } from "@/lib/arabic-count";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { bumpMyPhoto } from "@/lib/my-photo";
import { deleteMyPhoto, getFounderSeats, getMyFounder, getMyLivePhoto, getMySavings, getMySubscription, listDocuments, uploadDocument } from "@/api/endpoints";
import { ProfilePhoto } from "@/components/ProfilePhoto";
import type { DriverStatus, FounderSeats, MyFounder, MySavings, MySubscription } from "@/api/types";
import { FounderMark, FounderSeatsLine } from "@/screens/t2/FounderT2";
import { useCountryConfig, useFeature } from "@/lib/config";
import { useDriver } from "@/lib/driver";
import { useGarage } from "@/lib/garage";
import { forDisplay } from "@/lib/phone";
import { BecomeRiderButton } from "@/components/t2/BecomeButton";
import { useSession } from "@/lib/session";
import { useSupportWhatsapp } from "@/lib/support";
import { AppLauncher } from "@capacitor/app-launcher";
import { DISPLAY_LOCALE, digits, ratedAverage } from "@/lib/utils";
import { Icon } from "@/taxo2";
import { LoadFailed } from "@/components/ui/LoadFailed";

import "@/screens/t2/t2.css";
import "@/screens/t2/account.css"; import { language, tr } from "@/lib/i18n";
import { useBackLayer } from "@/lib/back-layers";
import { legalPages, openLegal } from "@/lib/legal";
import { RATE_FLAG, googleReviewAvailable, rateNow } from "@/lib/rate-prompt";
import { FollowUs } from "@/components/FollowUs";

type Tone = "ok" | "warn" | "danger";

/** والنوعُ `DriverStatus` لا `string`: حالٌ جديدةٌ في الخلفية تكسر البناء
 * هنا بدل أن تخرج على الشاشة سطراً فارغاً. */
const STATUS_LINE: Record<DriverStatus, { text: string; tone: Tone; icon: string }> = {
  approved: { text: tr("حساب معتمد"), tone: "ok", icon: "verified" },
  pending: { text: tr("قيد المراجعة — لا تصلك طلبات بعد"), tone: "warn", icon: "hourglass_top" },
  rejected: { text: tr("طلبك مرفوض — راجع الدعم"), tone: "danger", icon: "error" },
  suspended: { text: tr("حسابك موقوف — راجع الدعم"), tone: "danger", icon: "error" },
  // **الإلغاءُ نهايةٌ لا إيقاف** — فنصُّه يقول ذلك ولا يَعِد بمراجعة
  deactivated: { text: tr("حسابك مُلغى"), tone: "danger", icon: "error" },
};

export function AccountScreen() {
  const navigate = useNavigate();
  const { profile, refresh, error: profileError, loading: profileLoading, retry: retryProfile } = useDriver();
  // **هل الصورةُ مطلوبةٌ منه؟** (§١٠٩-هـ/٢) — من بابها لا من تخمينٍ بالجنس هنا: المطلوبةُ لا تُحذف، والمُعفاةُ تحذفها
  const [photoRequired, setPhotoRequired] = useState(true);
  useEffect(() => {
    listDocuments()
      .then((answer) => setPhotoRequired(answer.required.includes("profile_photo")))
      .catch(() => undefined);
  }, []);
  const { signOut } = useSession();
  const country = useCountryConfig(profile?.user.country_code);
  const whatsapp = useSupportWhatsapp(profile?.user.country_code);
  const womenService = useFeature(
    profile?.user.country_code,
    "women_service_enabled",
  );
  // **والصفُّ صار بلا مفتاحٍ بعد التعميم**: الرمزُ واحدٌ ويعمل في برنامجين،
  // فإخفاؤه بمفتاح أحدهما يخفي الآخرَ معه — والإحالاتُ تُسجَّل على كل حال،
  // فمن دعا اليومَ يُحفظ أثرُه ليُكافأ يومَ يُحدَّد المبلغ. وما يُخفى داخل
  // الشاشة هو **المبلغُ** لا الرمز (`referrals.attach` لا تسأل عن المفتاح)

  // **والمهامُّ خلف مفتاحها** (البند ٥٣، §٧): مطفأً لا مستوىً يُحسب أصلاً،
  // فشاشةٌ تعرض «مستواك: مبتدئ» في سوقٍ لا مستوياتِ فيه تصف حالةً لا وجودَ لها
  const levelsOn = useFeature(
    profile?.user.country_code,
    "driver_levels_enabled",
  );
  // **والسلفةُ خلف مفتاحها كذلك** (البند ١٥): صفٌّ يَعِد بقرضٍ في سوقٍ لا
  // سلفَ فيه أسوأُ من غيابه — والخلفيةُ ترفض على كل حال، فالمنعُ ببابٍ
  // مغلقٍ لا برسالةِ رفض
  const advancesOn = useFeature(
    profile?.user.country_code,
    "driver_advances_enabled",
  );
  // **بيعُ بطاقات TAXO** (أمرُ المالك ٢٠٢٦-١١-٢٣) — خلف مفتاحه، والخادمُ يُغلقه أيضاً ما لم يُضبط خصمُ الكباتن
  const sellCardsOn = useFeature(profile?.user.country_code, "taxo_cards_captain_sales");
  // **«ساعدنا نتحسّن»** (SPEC §١٦٢) — مشتعلاً يحلّ القسمُ محلَّ «أرسل ملاحظة»، ومطفأً تبقى الصفحةُ كما كانت حرفاً
  const rateOn = useFeature(profile?.user.country_code, RATE_FLAG);
  // **من الكراج لا من `useFeature` هنا**: بيتٌ واحدٌ للسؤال، فلا يفتح صفٌّ
  // باباً يغلقه المزوّدُ نفسُه
  const { enabled: skinsOn } = useGarage();
  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  // **«كابتن مؤسِّس»** (§١٤٤/٥) — الشارةُ في رأس البطاقة لمن يحملها، **وبطاقةٌ نظيفةٌ بلا شارةٍ لغيره**
  const [founder, setFounder] = useState<MyFounder | null>(null);
  const [seats, setSeats] = useState<FounderSeats | null>(null);
  // **«حصّالة الكابتن»** (§١٤٦) — صفُّها حيث فُعّلت، أو بقي فيها مالٌ يُفكّ
  const [savings, setSavings] = useState<MySavings | null>(null);
  useEffect(() => {
    getMySavings().then(setSavings).catch(() => setSavings(null));
  }, []);
  useEffect(() => {
    getMyFounder().then(setFounder).catch(() => setFounder(null));
  }, []);
  const founderCountry = profile?.user.country_code ?? null;
  useEffect(() => {
    if (!founderCountry) return;
    getFounderSeats(founderCountry).then(setSeats).catch(() => setSeats(null));
  }, [founderCountry]);

  useEffect(() => {
    getMySubscription()
      .then(setSubscription)
      .catch(() => setSubscription(null));
  }, []);

  // **تعذّر الملفُّ ⇐ يُقال ذلك** لا دوّامةٌ بلا نهاية (قِيس ١٥/١٢)
  if (!profile && profileError && !profileLoading)
    return (
      <div className="t2 t2-acc">
        <LoadFailed message={profileError} onRetry={retryProfile} />
      </div>
    );
  if (!profile) {
    return (
      <div className="t2 t2-acc t2-acc-loading">
        <span className="t2-ax-spin" role="status" aria-label={tr("جارٍ التحميل")} />
      </div>
    );
  }

  const { driver, user, vehicles, documents } = profile;
  // **سطرُ حال الصورة** (§١٠٩-هـ/٢) — من مستندها: تنتظر ⇐ «يرى الركّابُ السابقة»، رُفضت ⇐ السببُ كما كتبه المشرف
  const photoDoc = documents.find((document) => document.doc_type === "profile_photo");
  const photoNote =
    photoDoc?.review_status === "pending"
      ? tr("صورتك الجديدة قيد المراجعة — يرى الركّابُ صورتك المعتمَدة حتى تُعتمد.")
      : photoDoc?.review_status === "rejected"
        ? tr("لم تُعتمد صورتك الجديدة: {0}", { 0: photoDoc.review_note ?? tr("راجع الإدارة") })
        : null;
  const status = STATUS_LINE[driver.status];
  const vehicle = vehicles[0];

  // سطرُ الاشتراك ونبرتُه — نفس الحالات الأربع في شاشة الاشتراك
  const subLine = !subscription
    ? "…"
    : subscription.is_active && subscription.ambassador
      ? tr("دائم · سفير TAXO")
      : subscription.is_active
      ? tr("ساري · باقٍ {0}", { 0: countOf(subscription.days_remaining, DAYS) })
      : subscription.coverage_until
        ? tr("منتهٍ — جدّد للعودة للتوزيع")
        : tr("لا اشتراك — اشترك للبدء");
  // **ولا لونَ قبل الجواب**: كان الشريطُ أحمرَ حتى يصل النداء، فيُقرأ «منتهٍ» عن اشتراكٍ ساري — والنبرةُ بعده كما كانت
  const subTone: Tone | "" = !subscription
    ? ""
    : !subscription.is_active
      ? "danger"
      : subscription.ambassador
      ? "ok"
      : subscription.days_remaining <= 1
        ? "warn"
        : "ok";

  // ولا يُقال «كل المستندات مقبولة» من حال الكبتن: من اعتُمد ثم رُفض مستندٌ
  // حدّثه يقرأ جملةً تكذّبها شاشةُ المستندات نفسها. والمرفوضُ ليس «بانتظار
  // المراجعة» — هو بانتظار **الكبتن**
  const rejectedDocs = documents.filter(
    (document) => document.review_status === "rejected",
  ).length;
  const pendingDocs = documents.filter(
    (document) => document.review_status === "pending",
  ).length;
  // **وصفرٌ مقروءٌ عطبٌ لا سلامة** (عطبٌ مقيسٌ ٢٠٢٦-٠٩-٠٩): العدّان أعلاه
  // صفران حين **لا مستندَ أصلاً**، فكانت الجملةُ تسقط إلى «كل المستندات
  // مقبولة» وشاشةُ المستندات تقول «لم يُرفع» في كلِّ سطر. **فالمطلوبُ يُسأل
  // لا المرفوعُ وحدَه** — والقائمةُ من بيتها الواحد لا مكتوبةً هنا ثانيةً.
  const missingDocs = REQUIRED_DOCUMENTS.filter(
    (docType) =>
      !documents.some(
        (document) =>
          document.doc_type === docType &&
          document.review_status !== "rejected",
      ),
  ).length;
  const docsNote =
    rejectedDocs > 0
      ? tr("{0} مستند مرفوض — يحتاج رفعاً جديداً", { 0: digits(String(rejectedDocs)) })
      : missingDocs > 0
        ? tr("{0} مستند لم يُرفع بعد", { 0: digits(String(missingDocs)) })
        : pendingDocs > 0
          ? tr("{0} مستند قيد المراجعة", { 0: digits(String(pendingDocs)) })
          : tr("كل المستندات مقبولة");
  // **المرفوضُ أحمرُ والناقصُ كهرمانيّ** — ما ينتظر الكبتنَ يُرى، وما ينتظر الإدارةَ خافت
  const docsTone = rejectedDocs > 0 ? "danger" : missingDocs > 0 ? "warn" : "";

  return (
    <div className="t2 t2-acc">
      <div className={founder?.founder ? "t2-acc-prof t2-acc-hero founder" : "t2-acc-prof t2-acc-hero"} data-testid="profile-hero">
        {/* **صورةُ الملفّ** (§١٠٩-هـ) — ما يراه الركّابُ الآن، وتغييرُها ينتظر المراجعةَ والسابقةُ باقيةٌ حتى تُعتمد */}
        <ProfilePhoto
          name={user.name}
          load={() => getMyLivePhoto().catch(() => null)}
          upload={async (file) => {
            await uploadDocument("profile_photo", file);
          }}
          remove={photoRequired ? null : async () => {
            await deleteMyPhoto();
          }}
          deleteNote={tr("صورتُك الشخصيّةُ مطلوبةٌ للعمل فلا تُحذف — يمكنك تغييرُها.")}
          note={photoNote}
          onChanged={() => {
            void refresh();
            // **ودائرةُ الرئيسيّة تتبعها فوراً** (أمرُ المالك ١٦/١٢ الثاني)
            bumpMyPhoto();
          }}
        />
        <div className="t2-acc-main">
          <div className="t2-acc-name">
            {user.name}
            {driver.status === "approved" ? <Icon name="verified" fill className="t2-acc-check" aria-label={tr("معتمد")} /> : null}
          </div>
          {founder?.founder && founder.number != null ? (
            <button type="button" className="t2-acc-founder" onClick={() => navigate("/account/founder")}>
              <FounderMark />
              {tr("كابتن مؤسِّس")} <bdi dir="ltr">#{digits(String(founder.number))}</bdi>
              {(founder.year ?? 1) >= 2 ? ` · ${tr("سنة {0}", { 0: digits(String(founder.year)) })}` : ""}
            </button>
          ) : null}
          {/* الرقم كما هو: معرّفٌ يُقارَن ويُملى، لا كمّيةٌ تُقرأ — نفس
              قاعدة `Cards.tsx` و`Vehicle.tsx` (`CLAUDE.md`) */}
          {/* **الرقمُ والتقييمُ سطرٌ واحدٌ تحت الاسم** (الأمرُ السادسَ عشر/B٧): كانت حبّةُ التقييم ثابتةَ العرض في طرف الرأس فتدفع شارةَ المؤسِّس خارج الشاشة على 360 */}
          <div className="t2-acc-meta">
            <div dir="ltr" className="t2-acc-phone">
              {/* `null` نظرياً (المشرف) ولا مشرفَ هنا — و«—» أصدقُ من
                  فراغٍ يُقرأ عطباً في الرسم */}
              {user.phone
                ? country
                  ? forDisplay(user.phone, country.dial_code)
                  : user.phone
                : "—"}
            </div>
          {/* **ولا «★ 0.00» لمن لم يُقيَّم بعد** (§٦٢-ب/٤٩) */}
          {ratedAverage(driver.rating_avg) ? (
            <span className="t2-acc-rate" aria-label={tr("تقييمك {0}", { 0: digits(driver.rating_avg) })}>
              <Icon name="star" fill />
              <span className="t2-acc-rate-num" dir="ltr">
                {digits(driver.rating_avg)}
              </span>
            </span>
          ) : null}
          </div>
        </div>
      </div>

      {/* **«كن راكباً» أعلى الصفحة تحت الاسم** (أمرُ المالك ٢٠٢٦-١١-٠٢) — حلّ محلَّ صفِّ التبديل الذي كان قبل الخروج (§23.2) */}
      <BecomeRiderButton />

      {/* **صفوفٌ مجمَّعةٌ بعناوين** (الأمرُ السادسَ عشر/B٧): بطاقاتُ المؤسِّس · الاشتراك · الحساب · المركبةُ والوثائق · البطاقاتُ والمدفوعات ·
          الإعدادات · الدعم — ثمّ حذفُ الحساب والخروج. **الصفوفُ نفسُها بمفاتيحها وأبوابها**، تغيّر ترتيبُها وحدَه.
          **وبطاقةُ المؤسِّس ثمّ الاشتراكُ أوّلاً** (أمرُ المالك ١٠/١٢ الثالث/أ/٤): قبل الجنس والمركبة والوثائق */}
      {founder?.founder ? <h2 className="t2-acc-group">{tr("بطاقات المؤسِّس")}</h2> : null}
      {/* **«كابتن مؤسِّس»** — بطاقتُه وشهادتُه وملصقُه، أو المقاعدُ الباقيةُ لغيره */}
      {founder?.founder ? (
        <div className="t2-list">
          <button type="button" onClick={() => navigate("/account/founder")} className="t2-acc-state">
            <span className="t2-ax-tile gold" aria-hidden="true">
              <Icon name="workspace_premium" fill />
            </span>
            <span className="t2-acc-state-main">
              <span className="t2-acc-state-title">{tr("بطاقة المؤسِّس")}</span>
              <span className="t2-acc-state-sub">{tr("البطاقة والشهادة وملصق السيارة")}</span>
            </span>
            <Icon name="chevron_left" className="t2-ax-chev" />
          </button>
        </div>
      ) : (
        <FounderSeatsLine seats={seats} />
      )}

      <h2 className="t2-acc-group">{tr("الاشتراك")}</h2>
      <div className="t2-list">
        <button
          type="button"
          onClick={() => navigate("/subscription")}
          className="t2-acc-state"
        >
          <span className={subTone ? `t2-ax-tile ${subTone}` : "t2-ax-tile"} aria-hidden="true">
            <Icon name="card_membership" />
          </span>
          <span className="t2-acc-state-main">
            <span className="t2-acc-state-title">{tr("الاشتراك")}</span>
            <span className="t2-acc-state-sub">{subLine}</span>
          </span>
          <Icon name="chevron_left" className="t2-ax-chev" />
        </button>
      </div>

      <h2 className="t2-acc-group">{tr("الحساب")}</h2>
      <div className="t2-list">
        <div className="t2-acc-state">
          <span className={`t2-ax-tile ${status.tone}`} aria-hidden="true">
            <Icon name={status.icon} />
          </span>
          <span className="t2-acc-state-main">
            <span className="t2-acc-state-title">{status.text}</span>
            <span className={docsTone ? `t2-acc-state-sub ${docsTone}` : "t2-acc-state-sub"}>
              {docsNote}
            </span>
          </span>
        </div>
        {/* **«المهامُّ والمكافآت»** (لوحةُ العروض ١٢/١٢) — والشاشةُ تقول «لا عروضَ الآن» حين لا يُشعل المالكُ شيئاً */}
        <Row
          icon="redeem"
          label={tr("المهامُّ والمكافآت")}
          sub={tr("أيّامٌ مجّانيّةٌ من عروض TAXO")}
          onClick={() => navigate("/account/offers")}
        />
        {levelsOn ? (
          <Row
            icon="flag"
            label={tr("مهامّي ومستواي")}
            sub={tr("مهامُّ الشهر وشاراتي")}
            onClick={() => navigate("/account/missions")}
          />
        ) : null}
        {/* **«ادعُ واربح» — مدخلُ الدعوة الوحيد** (قرارُ المالك ٢٢/١٢): رابطُك وQR وملصقُ السيارة ومن دعوتَهم */}
        <Row
          icon="redeem"
          label={tr("ادعُ واربح")}
          sub={tr("رابطك وملصق سيارتك ومن دعوتَهم")}
          onClick={() => navigate("/account/referrals")}
        />
      </div>

      {/* توثيقُ الجنس (المرحلة 10-ج): تقرؤه الكبتنة لتعرف أنه **مثبَّتٌ من
          الإدارة عن هويتها** ومتى — لا حقلٌ نسيت ملأه. وقبل التثبيت لا
          تصلها الطلبات المجنّسة أصلاً، وقولُ ذلك هنا يمنع سؤال «لماذا لا
          تصلني طلبات النساء». ولا يُعدَّل من التطبيق */}
      {womenService ? (
        <div className="t2-list">
          <div className="t2-acc-gender">
            <div className="t2-acc-gender-top">
              <span
                className={user.gender === "female" ? "t2-ax-tile women" : "t2-ax-tile"}
                aria-hidden="true"
              >
                <Icon name={user.gender === "female" ? "woman" : "person"} />
              </span>
              <span className="t2-acc-gender-label">{tr("الجنس")}</span>
              <span
                className={
                  user.gender === "female"
                    ? "t2-acc-gender-value women"
                    : "t2-acc-gender-value"
                }
              >
                {user.gender === "female"
                  ? tr("أنثى")
                  : user.gender === "male"
                    ? tr("ذكر")
                    : tr("غير مثبَّت")}
              </span>
            </div>
            <p className="t2-acc-gender-note">
              {user.gender_verified_at
                ? tr("موثّق من الهوية بواسطة الإدارة · {0}", { 0: new Date(
                    user.gender_verified_at,
                  ).toLocaleDateString(DISPLAY_LOCALE, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }) })
                : tr("قبل التثبيت لا تصلك الطلبات التي تحدّد جنساً — لا كطلباتٍ مرفوضة، بل لا تُعرض أصلاً.")}
            </p>
            <p className="t2-acc-gender-note">
              {tr("لا يُعدَّل من التطبيق. للتصحيح راسل الدعم.")}
            </p>
          </div>
        </div>
      ) : null}

      <h2 className="t2-acc-group">{tr("المركبة والوثائق")}</h2>
      <div className="t2-list">
        <Row
          icon="directions_car"
          label={tr("المركبة والمستندات")}
          sub={
            vehicle
              ? `${vehicle.make} ${vehicle.model}`
              : tr("لم تُسجّل مركبة بعد")
          }
          onClick={() => navigate("/account/vehicle")}
        />
        {/* **مركباتي قبل المهام**: كلاهما يُفتح عن قصد، وهذه يُفتح بابُها
            في كلِّ فتحةٍ للتطبيق (المفعَّلةُ على الخريطة أمام عينه).
            **وخلف مفتاحها**: صفٌّ يَعِد بمتجرٍ في سوقٍ لا متجرَ فيه أسوأُ
            من غيابه — والخلفيةُ ترفض على كلِّ حال */}
        {skinsOn ? (
          <Row
            icon="garage"
            label={tr("مركباتي")}
            sub={tr("مركبتك على الخريطة والمتجر")}
            onClick={() => navigate("/account/garage")}
          />
        ) : null}
      </div>

      <h2 className="t2-acc-group">{tr("البطاقات والمدفوعات")}</h2>
      <div className="t2-list">
        <Row
          icon="credit_card"
          label={tr("البطاقات المحفوظة")}
          sub={tr("بطاقاتُ الدفع التي حفظتَها")}
          onClick={() => navigate("/account/cards")}
        />
        {/* **بلا مفتاح**: الدَّينُ ينشأ من العمل نفسِه لا من ميزةٍ تُشغَّل،
            **ومن عليه مستحقٌّ يُمنع** — فبابٌ يظهر بشرطٍ يجعل الممنوعَ لا
            يجد أين يسدّد. والشاشةُ تعمل بصفر وتقول «لا مستحقّات عليك». */}
        <Row
          icon="toll"
          label={tr("المستحقّات")}
          sub={tr("ما عليك من عمولة رحلات قبضتَ أجرتها نقداً")}
          onClick={() => navigate("/account/debt")}
        />
        {savings && (savings.enabled || savings.goals.length > 0) ? (
          <Row
            icon="account_balance_wallet"
            label={tr("حصّالتي")}
            sub={tr("أهدافك ومالك المجمّد — تفكّه بأي وقت")}
            onClick={() => navigate("/account/savings")}
          />
        ) : null}
        {sellCardsOn ? (
          <Row
            icon="confirmation_number"
            label={tr("بيع بطاقات TAXO")}
            sub={tr("اشترِ بطاقاتٍ بخصمٍ وبِعها للركّاب نقداً")}
            onClick={() => navigate("/account/sell-cards")}
          />
        ) : null}
        {advancesOn ? (
          <Row
            icon="request_quote"
            label={tr("السلفة")}
            sub={tr("سلفةٌ تُقتطع من أرباح رحلاتك")}
            onClick={() => navigate("/account/advances")}
          />
        ) : null}
      </div>

      <h2 className="t2-acc-group">{tr("الإعدادات")}</h2>
      <div className="t2-list">
        <Row
          icon="settings"
          label={tr("الإعدادات")}
          sub={tr("الإشعارات · المظهر · اسم كليك المستعار")}
          onClick={() => navigate("/account/settings")}
        />
        {/* **بلا مفتاح ولا شرط**: شاشةُ حالٍ تُقرأ في أيِّ وقت — ومن
            سُحب إذنُه من إعدادات الهاتف لا يمرّ بنا ليُعرض له بابُها */}
        <Row
          icon="verified_user"
          label={tr("أذونات الجهاز")}
          sub={tr("ما يمنع وصول الطلبات إليك، وما يُضعفه")}
          onClick={() => navigate("/account/permissions")}
        />
        {/* **آخرُ الصفوف وأشدُّها أثراً** (البند ١٣): ما يخصّ الحساب يسكن هنا
            لا في «الإعدادات» — تلك للجهاز. ولا يُخفى خلف تحذير: من يريد
            الخروج يجد بابَه، والمراجعةُ هي ما يحمي لا صعوبةُ العثور */}
        {/* **سياسةُ الخصوصية والشروط** (SPEC §٧٦/٣) — قوقل تشترط بلوغَهما من داخل التطبيق، وصفحتا دولتك ولغتك على الموقع */}
        {legalPages(profile?.user.country_code, language).map((page) => (
          <Row
            key={page.key}
            icon={page.key === "privacy" ? "shield" : "gavel"}
            label={page.key === "privacy" ? tr("سياسة الخصوصية") : tr("شروط الاستخدام")}
            sub={page.key === "privacy" ? tr("ما نجمعه ولماذا — وموقعك في الخلفية") : tr("اتفاقُك مع TAXO")}
            onClick={() => openLegal(page.url)}
          />
        ))}
        <Row
          icon="info"
          label={tr("حول التطبيق والتراخيص")}
          sub={tr("نسبةُ بيانات الخرائط ورخصُها")}
          onClick={() => navigate("/account/licenses")}
        />
      </div>

      <h2 className="t2-acc-group">{tr("الدعم")}</h2>
      <div className="t2-list">
        {/* **طلباتي** (البندان ٨ و٩) — محادثةٌ مع فريق الدعم داخل التطبيق، ومعها خيوطُ المفقودات والشكاوى */}
        <Row icon="chat" label={tr("طلباتي")} sub={tr("محادثاتك مع الدعم والمفقودات والشكاوى")} onClick={() => navigate("/support")} />
        {/* **«تواصل معنا» على واتساب** (البند ٨، ٢٠٢٦-١١-١٠) — رقمُ دولتك من اللوحة، وبلا رقمٍ لا صفّ */}
        {whatsapp ? (
          <Row
            icon="chat"
            label={tr("تواصل معنا على واتساب")}
            sub={tr("فريقُ الدعم يردّ عليك هناك")}
            onClick={() => void AppLauncher.openUrl({ url: whatsapp }).catch(() => undefined)}
          />
        ) : null}
        {/* **«أرسل ملاحظة»** (SPEC §٧٦/٤) — رأيٌ أو خللٌ يصل الفريقَ مباشرةً، ومعه إصدارُ التطبيق */}
        {rateOn ? null : (
          <Row
            icon="rate_review"
            label={tr("أرسل ملاحظة")}
            sub={tr("رأيُك أو خللٌ رأيتَه — يصل فريقَ TAXO مباشرة")}
            onClick={() => navigate("/account/feedback")}
          />
        )}
      </div>

      {/* **«ساعدنا نتحسّن»** (لوحةُ W4M9، SPEC §١٦٢/٦–٧) — «قيّم التطبيق» يفتح بطاقةَ Google داخل التطبيق (لا المتجر) حيث تُمكن،
          و«شاركنا ملاحظاتك» النموذجُ الخاصّ إلى الدعم */}
      {rateOn ? (
        <>
          <h2 className="t2-acc-group">{tr("ساعدنا نتحسّن")}</h2>
          <div className="t2-list">
            {googleReviewAvailable() ? (
              <Row
                icon="star"
                label={tr("قيّم التطبيق")}
                sub={tr("بطاقة Google داخل التطبيق، بدون ما تطلع منه")}
                onClick={() => void rateNow("account")}
              />
            ) : null}
            <Row
              icon="rate_review"
              label={tr("شاركنا ملاحظاتك")}
              sub={tr("بتوصل للدعم مباشرة وبخصوصيّة")}
              onClick={() => navigate("/account/feedback")}
            />
          </div>
        </>
      ) : null}

      <div className="t2-list">
        <Row
          icon="delete"
          label={tr("حذف الحساب")}
          sub={tr("يُحذف نهائياً بعد 30 يوماً — واسحب رصيدك خلالها")}
          onClick={() => navigate("/account/delete")}
        />
      </div>

      {/* **«تابعنا»** (SPEC §١٦٣، لوحةُ UU7a) — حساباتُ دولة الكابتن وحدَها، ولا قسمَ في دولةٍ بلا حساب */}
      <FollowUs country={profile?.user.country_code} app="captain" />

      <button
        type="button"
        onClick={() => void signOut()}
        className="t2-acc-out"
      >
        {tr("تسجيل الخروج")}
      </button>

      <SignOutEverywhereRow />
    </div>
  );
}

/** **إنهاءُ كلِّ الجلسات** (SPEC §60-ب/١، قرارُ المالك ٢٠٢٦-١٠-٠٤) — لهاتفٍ أو
 *  حاسوبٍ ضاع. **ويُسأل قبل أن يقع** بورقةِ تأكيد (C23b): يُخرج الكبتنَ من هذا
 *  الجهاز أيضاً، وفعلٌ يُخرج من كلِّ مكانٍ لا يقع بلمسةٍ عابرة. */
function SignOutEverywhereRow() {
  const { signOutEverywhere } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // **وزرُّ الرجوع يغلقها** (SPEC §٩٣-ب) — وأثناء الإنهاء لا يُغلق
  useBackLayer(confirming && !busy, () => setConfirming(false));
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await signOutEverywhere();
    } catch (caught) {
      // نصُّ الخلفية كما هو (§17) — ولا عربيةَ ثانيةٌ هنا
      setError(caught instanceof Error ? caught.message : tr("تعذّر إنهاء الجلسات — أعد المحاولة"));
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="t2-acc-endall"
      >
        {tr("إنهاء كل الجلسات")}
      </button>
      {confirming ? (
        <div
          className="t2-ax-sheet"
          onClick={() => !busy && setConfirming(false)}
        >
          <div
            className="t2-ax-sheet-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="t2-acc-endall-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="t2-ax-grab" aria-hidden="true" />
            <h2 id="t2-acc-endall-title" className="t2-ax-sheet-title">
              {tr("إنهاء كل الجلسات")}
            </h2>
            <p className="t2-ax-sheet-body">
              {tr("تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك ولا طلباتُ الرحلات إلى أيٍّ منها. استعمله إن ضاع هاتفٌ أو حاسوب.")}


            </p>
            {error ? (
              <p className="t2-note danger" role="alert">
                <Icon name="error" />
                {error}
              </p>
            ) : null}
            <div className="t2-ax-sheet-actions">
              <button
                type="button"
                className="t2-ax-danger"
                disabled={busy}
                onClick={() => void confirm()}
              >
                {busy ? "…" : tr("إنهاء كل الجلسات")}
              </button>
              <button
                type="button"
                className="t2-ax-quiet"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                {tr("رجوع")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** صفٌّ في القائمة — **صفُّ «C15»** (`t2-srow`): أيقونةٌ وعنوانٌ وتلميحٌ وسهم. */
function Row({
  icon,
  label,
  sub,
  onClick,
}: {
  icon: string;
  label: string;
  sub: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="t2-srow">
      <Icon name={icon} className="t2-srow-icon" />
      <span className="t2-srow-main">
        <span className="t2-srow-title">{label}</span>
        <span className="t2-srow-hint">{sub}</span>
      </span>
      <Icon name="chevron_left" className="t2-ax-chev" />
    </button>
  );
}

