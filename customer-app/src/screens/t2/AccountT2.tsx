/** حسابي — TAXO 2.0 «R15» (Claude Design «Rider»)، **في المظهرين** — رُسم نهاريّاً، **والليليُّ برموز إسفلت الهوية نفسِها** (§٦٢/٣).
 *
 * **لا طلبَ جديد**: الاسمُ والرقمُ من الجلسة، وعددُ الأماكن من `PlacesProvider` (محمَّلةٌ عند الإقلاع).
 * **والأبوابُ أبوابُ الشاشة القائمة كلُّها** (`screens/Account.tsx`) بمفاتيحها، وفعلا التبديلِ وإنهاءِ
 * الجلسات من بيتيهما (`BecomeDriverButton` · `SignOutEverywhereRow`) — فلا تفترق الشاشتان.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`TAXO2-DESIGN-CORRECTIONS.md` §١٦):
 * - ~~الأرقامُ الثلاثة~~ **بُنيت بقرار المالك** (§٦١-ط/٢): رحلاتُه وتقييمُه من `GET /rides/me/summary`، و«معنا منذ» سنةُ الحساب.
 * - ~~بطاقةُ الخدمة النسائية~~ **بُنيت** (§٦٢-ج/٢٣، `WomenServiceT2.tsx`): تعكس التفضيلَ الافتراضيَّ وتفتح RW1 — **و«كلما توفرت»
 *   لم تُكتب** (علّتُها هناك). ويبقى التفضيلُ بخياراته الثلاثة في «بياناتي».
 * - **«الأمان وجهات الطوارئ»**: تنتظر إقرارَ البيانات (§٦٢-ج/١٨) — **و«الشروط والخصوصية» بُنيت** (§٦١-ط/٣) صفّاً يفتح صفحتي
 *   الموقع، **و«المساعدة والدعم» بُنيت** (§٦٢-ج/١٦، R30) قبلها كما رُسمت.
 * - **«اللغة»**: محذوفةٌ بقرار المالك (§61) — التطبيقُ عربيٌّ وحدَه.
 * - **«VISA 4242» بجانب طرق الدفع**: تحتاج `GET /me/cards` هنا — طلبٌ جديد.
 *
 * **وما في الشاشة القائمة ولم يُرسم يبقى** بلغة القائمة: رحلاتي المجدولة (خلف مفتاحها) · **مشوارٌ ثابت واشتراكاتي** (§٦٣-ج/٦) ·
 * **بين المدن وحجوزاتُه** (§٦٣-ج/٧) · ادعُ صديقك ·
 * الإشعارات · الإعدادات · حذفُ الحساب (آخرَ القائمة بقصد) · إنهاءُ كلِّ الجلسات. **و«كن سائقاً» صار أعلى الصفحة** (٢٠٢٦-١١-٠٢).
 * **و«بياناتي» صار زرَّ القلم في الرأس** كما في اللوحة — البابُ نفسُه.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getRiderSummary } from "@/api/endpoints";
import type { RiderSummary } from "@/api/types";

import {
  useCommuteService,
  useHasCommutes,
  useHasIntercityBookings,
  useIntercityService,
  useScheduledRides,
} from "@/lib/bookings";
import { usePlaces } from "@/lib/places";
import { useFeature } from "@/lib/config";
import { centerAvailable } from "@/lib/permissions-center";
import { useSession } from "@/lib/session";
import { MyAvatarFace } from "@/lib/my-photo";
import { BecomeDriverButton } from "@/components/t2/BecomeButton";
import { openAppTour } from "@/lib/app-tour";
import { shareApp, shareNote } from "@/lib/share-app";
import { SignOutEverywhereRow } from "@/components/account/SignOutEverywhere";
import { HelpImproveSection } from "@/components/HelpImprove";
import { RATE_FLAG } from "@/lib/rate-prompt";

import { WomenServiceCardT2 } from "./WomenServiceT2";
import "@/taxo2";
import { Icon } from "@/taxo2";
import "./t2.css"; import { tr } from "@/lib/i18n";
import { FollowUs } from "@/components/FollowUs";
import { PackagesAccountCard } from "@/components/PackagesShortcut";

interface Row {
  to: string;
  icon: string;
  label: string;
  /** ما يُكتب في طرف الصفّ — **ممّا في الذاكرة لا من طلب**. */
  trailing?: string;
  /** **مجموعتُه** (الأمرُ السادسَ عشر/B٧) — الصفوفُ نفسُها تحت عناوين، والترتيبُ داخلها كما كان */
  group?: AccountRowGroup;
}

type AccountRowGroup = "account" | "rides" | "payments" | "settings" | "support";
const GROUPS: { key: AccountRowGroup; title: string }[] = [
  { key: "account", title: tr("الحساب") },
  { key: "rides", title: tr("رحلاتي") },
  { key: "payments", title: tr("البطاقات والمدفوعات") },
  { key: "settings", title: tr("الإعدادات") },
  { key: "support", title: tr("الدعم") },
];

export function AccountT2Screen() {
  const navigate = useNavigate();
  const { user, signOut } = useSession();
  const { places } = usePlaces();
  const scheduled = useScheduledRides();
  const commuteService = useCommuteService();
  const hasCommutes = useHasCommutes();
  const intercity = useIntercityService();
  // **«الأذونات»** (SPEC §١٠٣/٢٨) — خلف مفتاحه **وفي غلافٍ يحمل الملحق**: صفٌّ يفتح صفحةً لا تقرأ شيئاً يُقرأ عطباً
  const permissionsOn = useFeature(user?.country_code, "permissions_center") && centerAvailable();
  const hasIntercity = useHasIntercityBookings();
  // **«ساعدنا نتحسّن»** (SPEC §١٦٢) — مشتعلاً يحلّ القسمُ محلَّ «أرسل ملاحظة»، ومطفأً تبقى الصفحةُ كما كانت حرفاً
  const rateOn = useFeature(user?.country_code, RATE_FLAG);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  // **الأرقامُ من الخلفية** (§٦١-ط/٢) — وحتى تصل، أو إن تعثّرت، «—» لا صفرٌ يُقرأ خبراً
  const [summary, setSummary] = useState<RiderSummary | null>(null);
  useEffect(() => {
    let live = true;
    getRiderSummary()
      .then((value) => {
        if (live) setSummary(value);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const since = user ? new Date(user.created_at).getFullYear() : null;

  const rows: Row[] = [
    {
      to: "/account/places", group: "account" as AccountRowGroup,
      icon: "bookmark",
      label: tr("الأماكن المحفوظة"),
      trailing: places.length > 0 ? String(places.length) : undefined,
    },
    { to: "/account/cards", group: "payments" as AccountRowGroup, icon: "credit_card", label: tr("طرق الدفع") },
    // **خلف مفتاحه** (12-ط) كما في الشاشة القائمة: صفٌّ يفتح شاشةً فارغةً في سوقٍ مطفأٍ يُقرأ عطباً
    ...(scheduled ? [{ to: "/account/bookings", group: "rides" as AccountRowGroup, icon: "event_upcoming", label: tr("رحلاتي المجدولة") }] : []),
    // **المشوارُ الثابت** (§٦٣-ج/٦) — لا بلاطةَ له في الرئيسية (بلاطاتُها كما رُسمت، ومقاصدُ المتجر مسجَّلةٌ في الخلفية)، **فبيتُه هنا
    // بجوار أخيه المجدول**: بابُ الجديد خلف مفتاحه، **و«اشتراكاتي» لمن له اشتراكٌ ولو أُطفئ المفتاح** — مالُه مدفوعٌ ويُرى
    ...(commuteService ? [{ to: "/account/commute", group: "rides" as AccountRowGroup, icon: "event_repeat", label: tr("مشوارٌ ثابت") }] : []),
    ...(hasCommutes ? [{ to: "/account/commutes", group: "rides" as AccountRowGroup, icon: "card_membership", label: tr("اشتراكاتي") }] : []),
    // **بين المدن** (§٦٣-ج/٧) — بجوار أخويه وبحكمهما: التصفّحُ والحجزُ خلف مفتاحه (المالكُ يراجع القانونَ قبل إشعاله)، **و«حجوزاتي
    // بين المدن» لمن له حجزٌ ولو أُطفئ** — مقعدٌ دُفع ثمنُه لا يختفي بمفتاح
    ...(intercity ? [{ to: "/account/intercity", group: "rides" as AccountRowGroup, icon: "route", label: tr("بين المدن") }] : []),
    ...(hasIntercity ? [{ to: "/account/intercity/bookings", group: "rides" as AccountRowGroup, icon: "event_upcoming", label: tr("حجوزاتي بين المدن") }] : []),
    { to: "/account/referrals", group: "account" as AccountRowGroup, icon: "redeem", label: tr("ادعُ صديقك") },
    { to: "/account/notifications", group: "settings" as AccountRowGroup, icon: "notifications", label: tr("الإشعارات") },
    { to: "/account/settings", group: "settings" as AccountRowGroup, icon: "settings", label: tr("الإعدادات") },
    ...(permissionsOn ? [{ to: "/account/permissions", group: "settings" as AccountRowGroup, icon: "verified_user", label: tr("الأذونات") }] : []),
    // **«المساعدة والدعم» قبل «الشروط والخصوصية» كما رُسمتا في R15** (§٦٢-ج/١٦) — الأسئلةُ وبريدُ الدعم من إعدادات الموقع
    // **«أرسل ملاحظة»** (SPEC §٧٦/٤) — قبل المساعدة: رأيٌ أو خللٌ يصل الفريقَ مباشرةً، ومعه الإصدار
    ...(rateOn ? [] : [{ to: "/account/feedback", group: "support" as AccountRowGroup, icon: "rate_review", label: tr("أرسل ملاحظة") }]),
    { to: "/account/help", group: "support" as AccountRowGroup, icon: "help", label: tr("المساعدة والدعم") },
    // **قوقل تشترط بلوغَ السياسات من داخل التطبيق** (§٦١-و/٦) — قبل الحذف الذي يبقى آخرَ القائمة
    { to: "/account/legal", group: "settings" as AccountRowGroup, icon: "gavel", label: tr("الشروط والخصوصية") },
    { to: "/account/licenses", group: "settings" as AccountRowGroup, icon: "info", label: tr("حول التطبيق والتراخيص") },
    // **حذفُ الحساب آخرَ القائمة بقصد** (٢٠٢٦-٠٩-٠٧) — **وظاهرٌ لا مخفيّ**: شرطُ المتجر «an in-app path»
    { to: "/account/delete", icon: "delete", label: tr("حذف الحساب") },
  ];

  return (
    <div className="t2 t2-page t2-account pb-nav">
      <div className="t2-prof">
        {/* **صورتُه إن رفعها، وإلا الحرف** (أمرُ المالك ١٦/١٢ الثاني) — كانت تظهر في «بياناتي» وحدَها */}
        <span className="t2-avatar">
          <MyAvatarFace initial={user?.name.slice(0, 1) ?? tr("؟")} />
        </span>
        <div className="t2-prof-main">
          <div className="t2-prof-name">
            <span className="t2-prof-name-text">{user?.name}</span>
            {/* **شارةُ التوثيق** (الأمرُ السادسَ عشر/B٧) — رقمٌ مُثبَت */}
            {user?.phone_verified ? <Icon name="verified" fill className="t2-prof-check" aria-label={tr("موثَّق")} /> : null}
          </div>
          {/* **الرقمُ لا يُحرَّر ولا يُعرَّب** — معرَّفٌ يُقارَن ويُملى (الشاشةُ القائمة) */}
          <div dir="ltr" className="t2-prof-phone">
            {user?.phone}
          </div>
        </div>
        <button
          type="button"
          className="t2-back t2-edit"
          aria-label={tr("بياناتي")}
          onClick={() => navigate("/account/profile")}
        >
          <Icon name="edit" />
        </button>
      </div>

      {/* **«كن سائقاً» أعلى الصفحة تحت الاسم** (أمرُ المالك ٢٠٢٦-١١-٠٢) — حلّ محلَّ صفِّ التبديل الذي كان قبل الخروج (§23.2) */}
      <BecomeDriverButton />

      <div className="t2-stats">
        <div className="t2-stat">
          <div className="t2-stat-num" dir="ltr">{summary ? summary.completed_rides : "—"}</div>
          <div className="t2-stat-label">{tr("رحلة")}</div>
        </div>
        <div
          className="t2-stat"
          aria-label={summary && summary.ratings_count > 0 ? tr("تقييمك {0} من {1} تقييمات", { 0: summary.rating_avg, 1: summary.ratings_count }) : undefined}
        >
          <div className="t2-stat-num" dir="ltr">{summary?.rating_avg ?? "—"}</div>
          <div className="t2-stat-label">{tr("تقييمك")}</div>
        </div>
        <div className="t2-stat">
          <div className="t2-stat-num" dir="ltr">{since ?? "—"}</div>
          <div className="t2-stat-label">{tr("معنا منذ")}</div>
        </div>
      </div>

      {/* **بطاقةُ الخدمة النسائية بين الأرقام والصفوف كما رُسمت** (R15، §٦٢-ج/٢٣) — وبشرطها من `lib/women.ts` */}
      <WomenServiceCardT2 />

      {/* **اختصارُ «باقاتي»** (أمرُ المالك ١٥/١٢، ٦د) — بطاقةٌ لا صفّ، وتُرسم حيث الباقاتُ تعمل أو للراكب باقة */}
      <PackagesAccountCard />

      {/* **صفوفٌ مجمَّعةٌ بعناوين** (الأمرُ السادسَ عشر/B٧) — والصفُّ بلا مجموعةٍ (حذفُ الحساب) آخرَها وحدَه كما كان */}
      {[...GROUPS.map((group) => ({ title: group.title, rows: rows.filter((row) => row.group === group.key) })), { title: null, rows: rows.filter((row) => !row.group) }]
        .filter((block) => block.rows.length > 0)
        .map((block) => (
          <section key={block.title ?? "rest"} className="t2-acc-block">
            {block.title ? <h2 className="t2-acc-group">{block.title}</h2> : null}
            <div className="t2-list t2-arows">
              {block.rows.map((row) => (
                <button key={row.to} type="button" className="t2-arow" onClick={() => navigate(row.to)}>
                  <Icon name={row.icon} />
                  <span className="t2-arow-label">{row.label}</span>
                  {row.trailing ? <span className="t2-arow-trail">{row.trailing}</span> : null}
                  <Icon name="chevron_left" className="t2-chev" />
                </button>
              ))}
            </div>
          </section>
        ))}

      {rateOn ? <HelpImproveSection /> : null}

      {/* **«شارك التطبيق» و«جولة في التطبيق»** (اقتراحُ Testers Community وأمرُ المالك ٢٠٢٦-١٠-٢٧) — فعلان لا صفحتان، فصفّاهما
          خارج قائمة المسارات: المشاركةُ تفتح ورقةَ النظام، والجولةُ تُفتح فوق هذه الشاشة */}
      <div className="t2-list t2-arows">
        <button
          type="button"
          className="t2-arow"
          onClick={() => {
            setShareMessage(null);
            void shareApp("rider").then((outcome) => setShareMessage(shareNote(outcome)));
          }}
        >
          <Icon name="share" />
          <span className="t2-arow-label">{tr("شارك التطبيق")}</span>
          <Icon name="chevron_left" className="t2-chev" />
        </button>
        {shareMessage ? <p className="t2-arow-note" role="status">{shareMessage}</p> : null}
        <button type="button" className="t2-arow" onClick={openAppTour}>
          <Icon name="tour" />
          <span className="t2-arow-label">{tr("جولة في التطبيق")}</span>
          <Icon name="chevron_left" className="t2-chev" />
        </button>
      </div>

      {/* **«تابعنا»** (SPEC §١٦٣، لوحةُ UU7a) — حساباتُ دولة المستخدم وحدَها، ولا قسمَ في دولةٍ بلا حساب */}
      <FollowUs country={user?.country_code} app="rider" />

      <button type="button" className="t2-logout" onClick={() => void signOut()}>
        {tr("تسجيل الخروج")}
      </button>

      <SignOutEverywhereRow className="t2-endall" />
    </div>
  );
}
