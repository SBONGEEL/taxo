/** الإعدادات — TAXO 2.0 «R23» (`design/t2-new/rider/R23-settings.dc.html`)، **في المظهرين والنسائيّ** — لوحةٌ جديدةٌ من عائلة R15
 *  ومن صفوف C15 (مجموعاتٌ بعناوينها، وصفٌّ بأيقونةٍ ومفتاحٍ بشكل الهوية).
 *
 * **وما يجمعها ليس التصنيف بل المالك**: كلُّ ما فيها يخصّ **الجهاز الذي بيدك**
 * — مظهرٌ، وسِمةٌ نسائية، وإشعاراتُ عروض — لا الحساب. أما الاسمُ والرقمُ والجنسُ
 * والتفضيلُ الافتراضي فتخصّ الحساب، ومكانُها «بياناتي». وشاشةٌ تجمعهما تجعل من
 * جاء يبدّل لوناً يقرأ بياناته الشخصية، ومن جاء يصحّح بياناته يبدّل لوناً.
 *
 * **وساعاتُ الهدوء تُقرأ من `GET /config` لا تُكتب هنا** (قرار 44): رقمٌ في
 * الواجهة يخالف الجدولَ أولَ مرةٍ يُعدَّل، والمنطقةُ الزمنيةُ معه — وإلا قُرئت
 * الساعةُ بتوقيت الجهاز لا بتوقيت الدولة.
 *
 * **والمنطقُ هو هو حرفاً** (الطلباتُ والمفاتيحُ وقواعدُها): `GET`/`PUT` تفضيلات الإشعارات، والبصمةُ والأصواتُ والتقاريرُ والمظهرُ
 * والسِمةُ على الجهاز. **وما تغيّر طبقةُ العرض**: المجموعاتُ الثلاث، و**الصفُّ كلُّه زرُّ مفتاحه** (هدفُ لمسٍ أعرض)، **وسببُ
 * فشل الحفظ تحت صفّه** لا أعلى الشاشة.
 */

import { useEffect, useState, type ReactNode } from "react";

import { ApiError } from "@/api/client";
import { getNotificationPreferences, setNotificationPreferences, updateMyLanguage } from "@/api/endpoints";
import { TestMarketSection } from "@/components/t2/TestMarket";
import { NotificationTones } from "@/components/NotificationTones";
import { useGoBack } from "@/lib/back";
import { useBrand } from "@/lib/brand";
import { useConfig, useFeature } from "@/lib/config";
import { AddWidgetCard } from "@/components/t2/AddWidgetCard";
import { biometryLabel } from "@/lib/biometric";
import { CitySetting } from "@/components/city/CityField";
import { setMyAccountCity } from "@/api/endpoints";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import {
  notificationSoundEnabled,
  play,
  setNotificationSoundEnabled,
  setSoundsEnabled,
  soundsEnabled,
} from "@/lib/sound";
import { crashReportsEnabled, setCrashReportsEnabled } from "@/lib/crash-reports";
import { useVolumeEmergencyShown, VolumeEmergencySetting } from "@/components/VolumeEmergencySetting";
import { RiderBubbleSetting, useRiderBubbleShown } from "@/components/RiderBubbleSetting";
import { DisplaySettings } from "@/components/DisplaySettings";
import { AuthChoice, Icon, Switch, ThemePicker } from "@/taxo2";
import { SubHeadT2 } from "@/screens/t2/KitT2";

import "@/screens/t2/t2.css";
import "@/screens/t2/account.css"; import { LANGUAGE_NAME, LANGUAGES, language, setLanguage, tr, type Language } from "@/lib/i18n";

/** المظاهرُ الثلاثة بترتيبها — **النظامُ أوّلاً** كما كانت. */
/** **المظهر** (U7، لوحةُ v43 المعتمدة): «تلقائي» هو النظامُ نفسُه — يتبع إعدادَ الهاتف */
const THEMES = [
  { value: "system" as const, label: tr("تلقائي"), icon: "contrast", caption: tr("يتبع إعداد هاتفك تلقائياً") },
  { value: "light" as const, label: tr("فاتح"), icon: "light_mode", caption: tr("فاتح دائماً") },
  { value: "dark" as const, label: tr("داكن"), icon: "dark_mode", caption: tr("داكن دائماً") },
];

/** **اللغة** (SPEC §٧٣-هـ المرحلة ٥) — اسمُ كلٍّ بلغته، فيعرفها من لا يقرأ الأخرى */
const LANGUAGE_OPTIONS = LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAME[value] }));

/** **تُحفظ في الحساب ثمّ يُعاد تحميلُ التطبيق** — وإن تعذّر الحفظُ تتغيّر على الجهاز، والحسابُ يلحقها عند الدخول التالي */
function changeLanguage(next: Language) {
  if (next === language) return;
  void updateMyLanguage(next)
    .catch(() => undefined)
    .finally(() => setLanguage(next));
}

export function SettingsScreen() {
  const goBack = useGoBack("/account");
  const { user, biometry, setBiometric, refreshUser } = useSession();
  const widgetsPlus = useFeature(user?.country_code, "rider_widgets_plus");
  const bubbleShown = useRiderBubbleShown(user?.country_code);
  const volumeShown = useVolumeEmergencyShown(user?.country_code);
  const [bioError, setBioError] = useState<string | null>(null);
  const { config } = useConfig();
  const { choice, setChoice } = useTheme();
  // **إقرارُها وحده يكفي للسِمة** (البند 6): عرضٌ بصريٌّ لا يَعِد بخدمة
  const { pink, available: themeAvailable, setPink } = useBrand();
  const [marketing, setMarketing] = useState<boolean | null>(null);
  const [sounds, setSounds] = useState(soundsEnabled);
  const [crashReports, setCrashReports] = useState(crashReportsEnabled);
  const [notifySound, setNotifySound] = useState(notificationSoundEnabled);
  const [error, setError] = useState<string | null>(null);

  const country = config?.countries.find(
    (entry) => entry.country_code === user?.country_code,
  );

  useEffect(() => {
    getNotificationPreferences()
      .then((preferences) => setMarketing(preferences.marketing_push_enabled))
      .catch(() => setMarketing(null));
  }, []);

  async function toggleMarketing(value: boolean) {
    setMarketing(value);
    setError(null);
    try {
      await setNotificationPreferences(value);
    } catch (caught) {
      setMarketing(!value);
      setError(
        caught instanceof ApiError ? caught.message : tr("تعذّر حفظ الإعداد"),
      );
    }
  }

  return (
    <div className="t2 t2-page pb-nav">
      <SubHeadT2 title={tr("الإعدادات")} onBack={goBack} />

      <TestMarketSection />

      {/* **ترتيبُ الإعدادات** (أمرُ المالك ١٥/١٢، لوحةُ https://claude.ai/artifact/CNo3CSUa2zfMAMriLjaRPq): ستُّ مجموعاتٍ بأسمائها
          وبترتيب الكابتن — الإشعاراتُ والأصوات · المظهرُ والعرض · اللغةُ والمدينة · الرحلةُ والأمان · الدخولُ والخصوصيّة. **لا بندَ حُذف
          ولا أُخفي، والمنطقُ هو هو حرفاً** — تغيّر مكانُ الصفّ وحدَه (الجردُ: design/OWNER-2026-12-15-SETTINGS-ADMIN-HOME-ORDER.md). */}
      <Group label={tr("الإشعارات والأصوات")}>
        <Toggle
          icon="campaign"
          title={tr("إشعارات العروض والكوبونات")}
          hint={tr("عروضٌ وتخفيضات. إشعارات رحلتك تصلك دائماً.")}
          on={marketing === true}
          disabled={marketing === null}
          onToggle={() => void toggleMarketing(!marketing)}
        />
        {/* **«نغمة الإشعارات»** (ج/١) — خلف مفتاح السوق، ومطفأً لا شيء */}
        <NotificationTones />
        {/* **سببُ فشل الحفظ تحت صفّه** (§٦٢/٢٠) — والمفتاحُ عاد إلى حاله */}
        {error ? (
          <p className="t2-srow-error" role="alert">
            {error}
          </p>
        ) : null}
        <Toggle
          icon="notifications"
          title={tr("صوت الإشعارات")}
          hint={tr("نغمةُ الإشعارات وحدها — مستقلّةٌ عن بقية الأصوات.")}
          on={notifySound}
          onToggle={() => {
            const next = !notifySound;
            setNotificationSoundEnabled(next);
            setNotifySound(next);
            if (next) play("notify");
          }}
        />
        {/* **أصواتُ التطبيق** (`DESIGN.md` §9) — **على الجهاز لا الحساب** كالسِمة: من يُسكت تطبيقه في اجتماعٍ لا يريد
            إسكاته على هاتفه في البيت. ومفعَّلةٌ افتراضياً، فالصوتُ ميزةٌ يُطفئها صاحبُها لا ميزةٌ تنتظر إشعالاً */}
        <Toggle
          icon="volume_up"
          title={tr("أصوات التطبيق")}
          hint={tr("نغماتٌ قصيرة عند قبول الكابتن ووصوله واكتمال الدفع.")}
          on={sounds}
          onToggle={() => {
            const next = !sounds;
            setSoundsEnabled(next);
            setSounds(next);
            // تُسمع النغمةُ عند الإشعال — فيعرف صاحبُها ما أشعل
            if (next) play("notify");
          }}
        />
        {/* ساعاتُ الهدوء — **تُعرض ولا تُحرَّر**: قاعدةٌ للحملات يضبطها المشرف
            per-country، ومكانُها هنا كي يعرف من ينتظر عرضاً متى لا يصله.
            و«إشعارات رحلتك تصلك في أي وقت» تُقال صريحةً: الهدوءُ للتسويق وحده.
            **وبلا سهمٍ يَعِد بتحرير** */}
        {country?.quiet_hours_start && country?.quiet_hours_end ? (
          <div className="t2-srow">
            <Icon name="bedtime" className="t2-srow-icon" />
            <span className="t2-srow-main">
              <span className="t2-srow-title">{tr("ساعات الهدوء")}</span>
              <span className="t2-srow-hint">{tr("تخصّ الحملات التسويقية وحدها — إشعارات رحلتك تصلك في أي وقت.")}</span>
            </span>
            <span dir="ltr" className="t2-srow-value">
              {country.quiet_hours_start} – {country.quiet_hours_end}
            </span>
          </div>
        ) : null}
      </Group>

      <Group label={tr("المظهر والعرض")}>
        <ThemePicker bare title={tr("المظهر")} value={choice} options={THEMES} onChange={setChoice} />
        {/* السِمة الوردية — **إقرارُها وحده يكفي** (البند 6): عرضٌ بصريٌّ لا
            يَعِد بخدمة، فلا يُعلَّق على مفتاحٍ قُطريٍّ ولا على ختمِ الإدارة.
            ومن ليست كذلك لا ترى مفتاحاً معطّلاً ولا رسالةَ اعتذار.
            **والسببُ مكتوبٌ لأنه ليس ذوقاً**: القرارُ عن المكان الذي أنتِ فيه لا عن جمال اللون */}
        {themeAvailable ? (
          <Toggle
            icon="woman"
            women
            title={tr("السِمة الوردية")}
            hint={tr("هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك.")}
            on={pink}
            onToggle={() => setPink(!pink)}
          />
        ) : null}
        {/* **النصُّ الكبير والتباينُ العالي** (SPEC §١٠٣ C/40) — حيث يشتعل مفتاحُ السوق */}
        <DisplaySettings country={user?.country_code} />
        <AddWidgetCard kind="request" enabled={widgetsPlus} body={tr("اطلب رحلتك من الشاشة الرئيسيّة بلمسة.")} variant="row" />
      </Group>

      <Group label={tr("اللغة والمدينة")}>
        <div className="t2-srow tall">
          <Icon name="translate" className="t2-srow-icon" />
          <span className="t2-srow-main">
            <span className="t2-srow-title">{tr("اللغة")}</span>
            <AuthChoice label={tr("اللغة")} value={language} options={LANGUAGE_OPTIONS} onChange={changeLanguage} />
          </span>
        </div>
        {/* **المدينة** (أعطالُ البند ١٩، ٥): تُعرض وتُغيَّر من قائمة دولته وتُحفظ — مكوّنُ المدينة الواحد */}
        {user ? (
          <div className="t2-srow tall">
            <Icon name="location_city" className="t2-srow-icon" />
            <span className="t2-srow-main">
              <CitySetting
                country={user.country_code}
                current={user.city_id}
                save={async (cityId) => {
                  await setMyAccountCity(cityId);
                  await refreshUser();
                }}
              />
            </span>
          </div>
        ) : null}
      </Group>

      {/* **فقاعةُ الرحلة وزرُّ الصوت للطوارئ** — مجموعةٌ واحدةٌ تظهر إن ظهر أحدُهما، بشرطيهما كما هما */}
      {bubbleShown || volumeShown ? (
        <Group label={tr("الرحلة والأمان")}>
          <RiderBubbleSetting country={user?.country_code} bare />
          {/* **زرُّ الصوت ثلاثاً للطوارئ** (SPEC §١٠٣ B/22) — يظهر حيث يشتعل مفتاحُ السوق، ويشعله الراكبُ بنفسه */}
          <VolumeEmergencySetting country={user?.country_code} bare />
        </Group>
      ) : null}

      {/* **الدخولُ السريع** (قرارُ المالك 2026-08-29) — **ولا يظهر إلا لمن يملكه**: `available` كاذبةٌ في المتصفّح وعلى جهازٍ
          بلا بصمةٍ مسجَّلة. **والغيابُ الصامتُ عائلةُ «الشبكة ضعيفة»** (تصحيحُ المالك 2026-08-29): سطرٌ يقول **ما يفعله
          القارئ** ولا يدّعي سبباً لا يعرفه. وفي المتصفّح لا سطرَ ولا مفتاح — `native` كاذبة؛ والمجموعةُ باقيةٌ بتقارير الأعطال. */}
      <Group label={tr("الدخول والخصوصيّة")}>
          {biometry?.native && !biometry.available ? (
            <div className="t2-srow">
              <Icon name="fingerprint" className="t2-srow-icon" />
              <span className="t2-srow-main">
                <span className="t2-srow-title">{tr("الدخول السريع")}</span>
                <span className="t2-srow-hint">
                  {tr("فعّل قفل الشاشة وبصمة إصبع في إعدادات جهازك. وبصمة الوجه في أجهزة سامسونج لا تفتح هذه الميزة.")}
                </span>
              </span>
            </div>
          ) : null}
          {biometry?.available ? (
            <Toggle
              icon="fingerprint"
              title={tr("الدخول بـ{0}", { 0: biometryLabel(biometry.kind) })}
              hint={tr("يفتح جلستك المحفوظة على هذا الجهاز. ويبقى بعد تسجيل الخروج، ويُمحى بـ«الدخول بحساب آخر».")}
              on={biometry.enabled}
              onToggle={() => {
                setBioError(null);
                void setBiometric(!biometry.enabled).catch((caught: unknown) => {
                  // **الرفضُ يُقال ولا يُقلب مفتاحاً**
                  setBioError(caught instanceof Error ? caught.message : tr("تعذّر تفعيل الدخول بالبصمة"));
                });
              }}
            />
          ) : null}
          {bioError ? (
            <p className="t2-srow-error" role="alert">
              {bioError}
            </p>
          ) : null}
          <Toggle
            icon="bug_report"
            title={tr("إرسال تقارير الأعطال")}
            hint={tr("تقريرٌ تقنيٌّ بلا رقمك ولا موقعك ولا رصيدك — يساعدنا نعرف أين توقّفت الشاشة. وزرُّ «أرسل تقريراً» يعمل ولو أطفأته.")}
            on={crashReports}
            onToggle={() => {
              const next = !crashReports;
              setCrashReportsEnabled(next);
              setCrashReports(next);
            }}
          />
      </Group>

      {/* **والحسّاسُ في مكانه** — تسجيلُ الخروج وحذفُ الحساب في «حسابي» بتأكيدهما، ويُقال ذلك هنا لمن يبحث عنهما */}
      <p className="t2-srow-hint" style={{ textAlign: "center", padding: "16px 22px 0" }}>
        {tr("تسجيلُ الخروج وحذفُ الحساب في «حسابي».")}
      </p>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <div className="t2-group">{label}</div>
      <div className="t2-list t2-sgroup">{children}</div>
    </section>
  );
}

/** **الصفُّ كلُّه زرُّ المفتاح** — `role="switch"` كمفاتيح الشاشة القائمة، والمفتاحُ المرئيُّ زينةٌ (`Switch` · `aria-hidden`). */
function Toggle({
  icon,
  title,
  hint,
  on,
  disabled,
  women = false,
  onToggle,
}: {
  icon: string;
  title: string;
  hint?: string;
  on: boolean;
  disabled?: boolean;
  /** أيقونةُ الخدمة النسائية بالبرقوق (الهوية) */
  women?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={title}
      disabled={disabled}
      onClick={onToggle}
      className="t2-srow"
    >
      <Icon name={icon} className={women ? "t2-srow-icon women" : "t2-srow-icon"} />
      <span className="t2-srow-main">
        <span className="t2-srow-title">{title}</span>
        {hint ? <span className="t2-srow-hint">{hint}</span> : null}
      </span>
      <Switch on={on} />
    </button>
  );
}
