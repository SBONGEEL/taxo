/** الإعدادات — TAXO 2.0 «C15» (Claude Design «Captain»)، **في الداكن المرسوم وحدَه** (افتراضُ الكبتن).
 *
 * **الحالُ والأفعالُ من بيتٍ واحدٍ للشاشتين** (`screens/Settings.tsx::useCaptainSettings`): كلُّ مفتاحٍ هنا هو مفتاحُ
 * الشاشة القائمة بقاعدته وطلبه — `GET`/`PUT` تفضيلات الإشعارات، و`PATCH /drivers/me` للتفضيل والـalias، والبصمةُ
 * والأصواتُ والتقاريرُ والمظهرُ والسِمةُ على الجهاز. **وما تغيّر طبقةُ العرض**: مجموعاتُ اللوحة بعناوينها، وصفوفٌ
 * بأيقونةٍ ومفتاحٍ بشكلها.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`TAXO2-DESIGN-CORRECTIONS.md` §١٩):
 * - **«قبول تلقائي للطلبات القريبة» و«تطبيق الملاحة» بُنيا بقرار المالك** (§٦١-ط/٦–٧) تفضيلين على الجهاز (`lib/driving-prefs`).
 * - **«صوت الإرشاد» بُني نغمةَ منعطف** (§٦٢-ج/٣٤، `lib/turn-cue`) **مطفأً افتراضاً** — **وحيث شريطُ الإرشاد مطفأٌ في السوق
 *   (`next_instruction_enabled`) يبقى «قريباً»**: لا تعليمةَ تُعزف لها نغمة، ومفتاحٌ يُحفظ ولا يفعل شيئاً يَعِد بما لا يقع.
 * - **و«طلبات المطار» بُنيت** (§٦٣-ج/٢) مفتاحاً على ملفّه (`accepts_airport`) **مطفأً حتى يُشعله** — **وحيث «المطار» مطفأٌ في
 *   السوق تبقى «قريباً»** كصوت الإرشاد: لا رحلةَ مطارٍ تُعرض عليه، ومفتاحٌ يُحفظ ولا يفعل شيئاً يَعِد بما لا يقع.
 * - **«الخدمة النسائية — للكبتنات، استقبال الراكبات فقط»** مفتاحاً: التفضيلُ في التطبيق **ثلاثيٌّ لكلِّ كبتن**
 *   (الجميع · النساء فقط · الرجال فقط) — فبقي ثلاثياً بشرحه. **وللكبتنة صفٌّ بالاسم المرسوم إلى صفحته «CW1»** (§٦٢-ج/٢٣،
 *   `WomenModeT2.tsx`) — بالاختيار الثلاثيّ نفسِه.
 * - **«اللغة»**: محذوفةٌ بقرار المالك (§61). **و«تسجيل الخروج»**: بابُه في «حسابي» — وبابان لفعلٍ واحدٍ يفترقان.
 * - **«ساعات الهدوء» بسهم**: تُقرأ من إعداد الدولة ولا تُحرَّر هنا — فبلا سهم.
 *
 * **وما فيها اليومَ ولم يُرسم يبقى** في مجموعاتها: البصمة، والأصواتُ الثلاثة (ونغمةُ الطلب مع «استقبال الطلبات»)،
 * وتقاريرُ الأعطال، وإشعاراتُ العروض، والسِمةُ الوردية.
 */

import { zoneNote } from "@/lib/zone";
import { DisplaySettings } from "@/components/DisplaySettings";
import { NotificationTones, TONES_FLAG } from "@/components/NotificationTones";
import { offerSpeechChosen, setOfferSpeech } from "@/lib/launcher";
import { useTheme } from "@/lib/theme";
import { alertsAvailable, permissionStatus, setNativeOfferTone, setSilentRing, testOfferTone } from "@/lib/offer-alert";
import { setOfferAlways } from "@/lib/sound";
import { hasCliqPayout } from "@/lib/payout";
import { useEffect, useState, type ReactNode } from "react";

import { TestMarketSection } from "@/components/t2/TestMarket";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { biometryLabel } from "@/lib/biometric";
import { NAV_APPS, autoAcceptEnabled, navApp, setAutoAccept, setNavApp, type NavApp } from "@/lib/driving-prefs";
import { guidanceSoundEnabled, play, setGuidanceSoundEnabled } from "@/lib/sound";
import { useCaptainSettings } from "@/screens/Settings";
import { openAppTour } from "@/lib/app-tour";
import { shareApp, shareNote } from "@/lib/share-app";

import { WomenModeRowT2 } from "./WomenModeT2";
import { BubbleSettingsT2 } from "@/components/t2/BubbleSettingsT2";
import "@/taxo2";
import "./t2.css"; import { LANGUAGE_NAME, language, setLanguage, tr } from "@/lib/i18n";
import { getServesLower, setMyCity, setServesLower, updateMyLanguage, type ServesLower } from "@/api/endpoints";
import { CitySetting } from "@/components/city/CityField";
import { useDriver } from "@/lib/driver";
import { useShellAllows } from "@/lib/shell-features";
import { Icon, ThemePicker } from "@/taxo2";
import { useFeature } from "@/lib/config";
import { AddWidgetCard } from "@/components/t2/AddWidgetCard";

/** مفتاحٌ بشكل اللوحة — **`role="switch"`** كمفاتيح الشاشة القائمة. */
/** **«رنين الطلب حتى في الوضع الصامت» و«جرّب النغمة»** (أمرُ المالك ٢٠٢٦-١١-٢٦) — **في التطبيق المثبَّت وحدَه**: الحزمةُ هي التي ترنّ
 *  على مجرى المنبّه، والمتصفّحُ لا يملك ذلك فلا يُعرض فيه مفتاحٌ لا يفعل شيئاً. **والحزمةُ مصدرُ الحال** (مشتعلٌ افتراضاً)، تُسأل عند الفتح. */
function SilentRingRows() {
  const [silentRing, setSilentRingState] = useState<boolean | null>(null);
  const [testing, setTesting] = useState(false);
  useEffect(() => {
    if (!alertsAvailable()) return;
    void permissionStatus().then((status) => setSilentRingState(status?.silentRing ?? null));
  }, []);
  if (!alertsAvailable() || silentRing === null) return null;
  return (
    <>
      <Toggle
        icon="notifications_active"
        title={tr("رنين الطلب حتى في الوضع الصامت")}
        hint={tr("وأنت متّصل يرنّ الطلبُ ولو كان الهاتفُ صامتاً أو على الاهتزاز. أطفئه ليتبع الطلبُ وضعَ هاتفك.")}
        on={silentRing}
        onToggle={() => {
          const next = !silentRing;
          setSilentRingState(next);
          void setSilentRing(next);
        }}
      />
      <button
        type="button"
        className="t2-srow"
        disabled={testing}
        onClick={() => {
          setTesting(true);
          void testOfferTone().finally(() => window.setTimeout(() => setTesting(false), 7_000));
        }}
      >
        <Icon name="volume_up" className="t2-srow-icon" />
        <span className="t2-srow-main">
          <span className="t2-srow-title">{tr("جرّب النغمة")}</span>
        </span>
      </button>
    </>
  );
}

/** **«استقبل طلبات الاقتصادي أيضاً»** (SPEC §١٢٠/١) — **في النمط أ وحدَه** («باختيار الكابتن»)، مفتاحٌ لكلِّ فئةٍ أدنى تصلح لها مركبتُه.
 *  وفي النمط ب (إلزامي) أو مطفأً لا يُرسم شيء: الاختيارُ ليس بيده. والنمطُ يُقرأ من الخلفية عند فتح الشاشة، فيسري تبديلُ اللوحة بلا إصدار. */
function ServesLowerRows() {
  const [state, setState] = useState<ServesLower | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void getServesLower()
      .then(setState)
      .catch(() => setState(null));
  }, []);
  if (state === null || state.mode !== "choice" || (state.choices ?? []).length === 0) return null;
  return (
    <>
      {state.choices.map((choice) => (
        <Toggle
          key={choice.key}
          icon="swap_horiz"
          title={tr("استقبل طلبات {0} أيضاً", { 0: choice.name })}
          hint={tr("بأجرة {0} كما سُعّرت للراكب، وتظهر الفئةُ والأجرة على بطاقة الطلب قبل القبول.", { 0: choice.name })}
          on={choice.enabled}
          disabled={saving !== null}
          onToggle={() => {
            setSaving(choice.key);
            setError(null);
            void setServesLower(choice.key, !choice.enabled)
              .then(setState)
              .catch(() => setError(tr("تعذّر حفظ الاختيار")))
              .finally(() => setSaving(null));
          }}
        />
      ))}
      {error ? <ErrorNote message={error} /> : null}
    </>
  );
}

function Toggle({
  icon,
  title,
  hint,
  on,
  disabled,
  pinkIcon,
  onToggle,
}: {
  icon: string;
  title: string;
  hint?: string;
  on: boolean;
  disabled?: boolean;
  pinkIcon?: boolean;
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
      <span className={pinkIcon ? "t2-icon t2-srow-icon pink" : "t2-icon t2-srow-icon"} aria-hidden="true">
        {icon}
      </span>
      <span className="t2-srow-main">
        <span className="t2-srow-title">{title}</span>
        {hint ? <span className="t2-srow-hint">{hint}</span> : null}
      </span>
      <span className={on ? "t2-switch on" : "t2-switch"} aria-hidden="true">
        <span className="t2-switch-knob" />
      </span>
    </button>
  );
}

/** صفٌّ لما يُرسم ولا يعمل بعد — **«قريباً» في موضع المفتاح**، فلا مفتاحَ يُحفظ ولا يفعل شيئاً. */
function Soon({ icon, title }: { icon: string; title: string }) {
  return (
    <div className="t2-srow" aria-disabled="true">
      <Icon name={icon} className="t2-srow-icon" />
      <span className="t2-srow-main">
        <span className="t2-srow-title">{title}</span>
      </span>
      <span className="t2-soon">{tr("قريباً")}</span>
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

function applyDriverTone(tone: string, on: boolean): void {
  setNativeOfferTone(tone === "vibrate" ? "default" : tone);
  setOfferAlways(on);
}

export function SettingsT2Screen() {
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const { refresh: refreshDriver } = useDriver();
  const {
    goBack,
    profile,
    choice,
    pink,
    available,
    setPink,
    biometry,
    bioError,
    toggleBiometric,
    country,
    womenService,
    preference,
    savingPreference,
    savePreference,
    airport,
    acceptsAirport,
    savingAirport,
    toggleAirport,
    quietHours,
    marketing,
    flipMarketing,
    sounds,
    toggleSounds,
    otherSounds,
    toggleOtherSounds,
    offerSound,
    toggleOfferSound,
    crashReports,
    toggleCrashReports,
    alias,
    setAlias,
    savingAlias,
    saveAlias,
    done,
    error,
  } = useCaptainSettings();
  // **«أضف ودجت TAXO لشاشتك»** (أمرُ المالك ٢١/١١ الثالث، البند ٣) — خلف `driver_widgets_plus`
  const widgetsPlus = useFeature(profile?.user.country_code, "driver_widgets_plus");
  // **تفضيلا القيادة على الجهاز** (§٦١-ط/٦–٧) — يُقرآن مرّةً ويُكتبان مع كلِّ تبديل
  const [autoAccept, setAutoAcceptState] = useState(autoAcceptEnabled);
  const [nav, setNavState] = useState<NavApp>(navApp);
  const [picking, setPicking] = useState(false);
  const [guidance, setGuidanceState] = useState(guidanceSoundEnabled);
  // **شريطُ الإرشاد مفتاحُ السوق** — مطفأً لا تعليمةَ ولا نغمة، فلا مفتاح
  const guidanceReady = country?.features.next_instruction_enabled === true;
  // **«نغمة الإشعارات»** (ج/١) — مفتاحُ السوق
  const tonesShell = useShellAllows(TONES_FLAG);
  const tonesOn = country?.features[TONES_FLAG] === true && tonesShell;
  // **«انطق الطلب»** (§١٠٣ B/14) — مفتاحُ السوق يُظهره، واختيارُ الكبتن يشعله
  const speechShell = useShellAllows("offer_tts");
  const speechReady = country?.features.offer_tts === true && speechShell;
  // **«تلقائي» في المظهر** (§١٠٣ B/16)
  const autoShell = useShellAllows("auto_night_keep_awake");
  const autoNight = country?.features.auto_night_keep_awake === true && autoShell;
  const theme = useTheme();
  const [speech, setSpeechState] = useState(offerSpeechChosen);

  return (
    <div className="t2 t2-settings scr">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={() => goBack()}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("الإعدادات")}</h1>
      </div>

      <TestMarketSection />

      <Group label={tr("استقبال الطلبات")}>
        <Toggle
          icon="bolt"
          title={tr("قبول تلقائي للطلبات القريبة")}
          hint={tr("أقل من 1 كم فقط — والتطبيقُ مفتوح")}
          on={autoAccept}
          onToggle={() => {
            setAutoAccept(!autoAccept);
            setAutoAcceptState(!autoAccept);
          }}
        />
        {/* **«الأعلى يأخذ الأدنى» باختيار الكابتن** (§١٢٠/١) — يظهر في النمط أ وحدَه */}
        <ServesLowerRows />
        {/* **«طلبات المطار»** (§٦٣-ج/٢) — مفتاحٌ على ملفّه حيث «المطار» مشتعلٌ في سوقه، و«قريباً» حيث لا */}
        {airport ? (
          <Toggle
            icon="flight_takeoff"
            title={tr("طلبات المطار")}
            hint={tr("تصلك رحلاتٌ من المطار وإليه، ومعها رسمُ المطار لك كاملاً. مطفأةٌ حتى تُشعلها.")}
            on={acceptsAirport}
            disabled={savingAirport}
            onToggle={() => void toggleAirport()}
          />
        ) : (
          <Soon icon="flight_takeoff" title={tr("طلبات المطار")} />
        )}
        {/* **وللكبتنة صفُّ «الخدمة النسائية» إلى CW1** (§٦٢-ج/٢٣) — والاختيارُ الثلاثيُّ نفسُه هناك */}
        {womenService && available ? <WomenModeRowT2 preference={preference} /> : null}
        {/* تفضيلُ جنس الركاب — **دائمٌ لا لكل رحلة، ولكلِّ كبتن**، ولا يظهر والخدمةُ مطفأةٌ في دولته (10-ج) */}
        {womenService && !available ? (
          <div className="t2-srow tall">
            <Icon name="person" className="t2-srow-icon" />
            <span className="t2-srow-main">
              <span className="t2-srow-title">{tr("من أُقلّ")}</span>
              <span className="t2-srow-hint">{tr("يسري على كل الطلبات حتى تغيّره. وتضييقُه يقلّل ما يصلك منها.")}</span>
              <span className="t2-seg">
                {(
                  [
                    { value: "any", label: tr("الجميع") },
                    { value: "female", label: tr("النساء فقط") },
                    { value: "male", label: tr("الرجال فقط") },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={savingPreference}
                    onClick={() => savePreference(option.value)}
                    className={preference === option.value ? "t2-seg-opt on" : "t2-seg-opt"}
                  >
                    {option.label}
                  </button>
                ))}
              </span>
              {/* **شرحُ المطابقة** — يجيب «لماذا قلّت طلباتي؟»، والشرطُ ثنائيُّ الاتجاه في الخلفية */}
              <span className="t2-explain">
                <span className="t2-explain-title">{tr("كيف تعمل المطابقة")}</span>
                {tr("تصلك الرحلة فقط إذا قبِل تفضيلُ الراكب جنسَك، وقبِل تفضيلُك جنسَه — الاتجاهان معاً. فراكبٌ اختار «الجميع» لن تصله رحلتُك إن كان تفضيلُك «النساء فقط».")}

              </span>
            </span>
          </div>
        ) : null}
      </Group>

      {/* **ترتيبُ الإعدادات** (أمرُ المالك ١٥/١٢، لوحةُ https://claude.ai/artifact/CNo3CSUa2zfMAMriLjaRPq): ما يخصّ العملَ أوّلاً — الاستقبال،
          فتنبيهُ الطلب، فالملاحة، فالفقاعة — ثمّ «التطبيق» المزدحمة مقسومةً بأسماءٍ واضحةٍ كالراكب. **لا بندَ حُذف ولا أُخفي، والمنطقُ هو هو** —
          تغيّر مكانُ الصفّ وحدَه (الجردُ: design/OWNER-2026-12-15-SETTINGS-ADMIN-HOME-ORDER.md). */}
      <Group label={tr("تنبيه الطلب الوارد")}>
        {/* **نغمةُ الطلب لا يُسكتها المفتاحُ العام** (قرارُ المالك §9.2) — ولذلك تسكن مع استقبال الطلبات.
            **ومع «نغمة الإشعارات» يرنّ الطلبُ دائماً** (ج/١/٤): يُختار صوتُه ولا يُسكت، فمفتاحُ إسكاته يُخفى */}
        {tonesOn ? (
          <NotificationTones
            applyNative={applyDriverTone}
            note={tr("طلبُ الرحلة يرنّ دائماً وأنت متّصل بنغمة «TAXO بيب بيب» — والنغمةُ التي تختارها لبقيّة الإشعارات.")}
          />
        ) : (
          <Toggle
            icon="notifications"
            title={tr("نغمة الطلب الوارد")}
            hint={tr("تعمل حتى لو أطفأت الأصوات العامة — إطفاؤها من هنا وحده، وقد تفوتك طلبات.")}
            on={offerSound}
            onToggle={toggleOfferSound}
          />
        )}
        <SilentRingRows />
        {speechReady ? (
          <Toggle
            icon="record_voice_over"
            title={tr("انطق الطلب")}
            hint={tr("يقرأ الهاتفُ الطلبَ بالعربيّة بعد الرنّة: الأجرة والمسافة ومكان الالتقاط.")}
            on={speech}
            onToggle={() => {
              setOfferSpeech(!speech);
              setSpeechState(!speech);
            }}
          />
        ) : null}
      </Group>

      <Group label={tr("الملاحة")}>
        <button
          type="button"
          className="t2-srow"
          aria-expanded={picking}
          onClick={() => setPicking(!picking)}
        >
          <Icon name="navigation" className="t2-srow-icon" />
          <span className="t2-srow-main">
            <span className="t2-srow-title">{tr("تطبيق الملاحة")}</span>
          </span>
          <span className="t2-srow-value">{NAV_APPS.find((app) => app.value === nav)?.label}</span>
          <Icon name={picking ? "expand_more" : "chevron_left"} className="t2-chev" />
        </button>
        {picking ? (
          <div className="t2-navpick" role="radiogroup" aria-label={tr("تطبيق الملاحة")}>
            {NAV_APPS.map((app) => (
              <button
                key={app.value}
                type="button"
                role="radio"
                aria-checked={nav === app.value}
                className={nav === app.value ? "t2-navpick-opt on" : "t2-navpick-opt"}
                onClick={() => {
                  setNavApp(app.value);
                  setNavState(app.value);
                  setPicking(false);
                }}
              >
                <span className="t2-navpick-dot" aria-hidden="true" />
                {app.label}
                {app.value === "system" ? <span className="t2-navpick-sub">{tr("كما اليوم — يسألك الهاتف")}</span> : null}
              </button>
            ))}
          </div>
        ) : null}
        {guidanceReady ? (
          <Toggle
            icon="record_voice_over"
            title={tr("صوت الإرشاد")}
            hint={tr("نغمة قصيرة قبل كل منعطف بنحو 150 م، وأنت تقود على خريطة TAXO.")}
            on={guidance}
            onToggle={() => {
              const next = !guidance;
              setGuidanceSoundEnabled(next);
              setGuidanceState(next);
              // **يسمعها مرّةً حين يُشعلها** كبقية مفاتيح الصوت — فيعرفها على الطريق
              if (next) play("turn");
            }}
          />
        ) : (
          <Soon icon="record_voice_over" title={tr("صوت الإرشاد")} />
        )}
      </Group>

      {/* **الفقاعة** (أمرُ المالك ٢٠/١١ الرابع، SPEC §١١٠) — تظهر بمفاتيحها وحدَها */}
      <BubbleSettingsT2 country={profile?.user.country_code} currencyLabel={null} />

      <Group label={tr("الإشعارات والأصوات")}>
        <Toggle
          icon="volume_up"
          title={tr("أصوات التطبيق")}
          hint={tr("المفتاحُ الأعلى — إطفاؤه يُسكت كلَّ شيءٍ عدا نغمة الطلب.")}
          on={sounds}
          onToggle={toggleSounds}
        />
        {/* **أيقونةٌ لها** — كانت «volume_up» كالتي فوقها فلا يُفرَّق بينهما (الجرد، ك٢٢) */}
        <Toggle
          icon="notifications_active"
          title={tr("أصوات الرحلة والإشعارات")}
          hint={tr("بدءُ الرحلة والوصولُ والإنهاءُ والتحصيلُ ودخولُ المال والإشعارات — دون نغمة الطلب.")}
          on={otherSounds}
          onToggle={toggleOtherSounds}
        />
        <Toggle
          icon="campaign"
          title={tr("إشعارات العروض والحملات")}
          hint={tr("إطفاؤها لا يمنع إشعارات الطلبات والرحلات إطلاقاً")}
          on={marketing === true}
          disabled={marketing === null}
          onToggle={() => void flipMarketing()}
        />
        {/* **ساعاتُ الهدوء تُقرأ من `/config` لا تُكتب هنا** — فبلا سهمٍ يَعِد بتحرير */}
        <div className="t2-srow">
          <Icon name="bedtime" className="t2-srow-icon" />
          <span className="t2-srow-main">
            <span className="t2-srow-title">{tr("ساعات الهدوء للعروض")}</span>
            <span className="t2-srow-hint">
              {zoneNote(country?.quiet_hours_timezone)}
              {tr("تخص الحملات التسويقية وحدها — بطاقة الطلب تصلك في أي وقت.")}
            </span>
          </span>
          {quietHours ? (
            <span dir="ltr" className="t2-srow-value">
              {quietHours}
            </span>
          ) : null}
        </div>
      </Group>

      <Group label={tr("المظهر والعرض")}>
        {/* **منتقي المظهر** (U7، لوحةُ v43 المعتمدة) — **و«تلقائي» خيارٌ ثالث** (§١٠٣ B/16) حين يشتعل مفتاحُ السوق وحدَه: ليليٌّ ليلاً */}
        <ThemePicker
          bare
          title={tr("المظهر")}
          value={choice}
          options={[
            ...(autoNight || choice === "auto"
              ? [{ value: "auto" as const, label: tr("تلقائي"), icon: "contrast", caption: tr("داكنٌ من السادسة مساءً إلى السادسة صباحاً") }]
              : []),
            { value: "light" as const, label: tr("فاتح"), icon: "light_mode", caption: tr("فاتح دائماً") },
            { value: "dark" as const, label: tr("داكن"), icon: "dark_mode", caption: tr("داكن دائماً") },
          ]}
          onChange={theme.setChoice}
        />
        {/* السِمةُ الوردية — **إقرارُها وحده يكفي**، ومن ليست كذلك لا ترى مفتاحاً معطّلاً */}
        {available ? (
          <Toggle
            icon="woman"
            pinkIcon
            title={tr("السِمة الوردية")}
            hint={tr("هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك.")}
            on={pink}
            onToggle={() => setPink(!pink)}
          />
        ) : null}
        {/* **النصُّ الكبير والتباينُ العالي** (SPEC §١٠٣ C/40) — حيث يشتعل مفتاحُ السوق */}
        <DisplaySettings country={profile?.user.country_code} />
        <AddWidgetCard kind="status" enabled={widgetsPlus} body={tr("حالتك واشتراكك على الشاشة الرئيسيّة بلمسة.")} variant="row" />
      </Group>

      <Group label={tr("اللغة والمدينة")}>
        {/* **اللغة** (SPEC §٧٣-هـ المرحلة ٥) — لغتان، فالضغطُ يقلب بينهما كالمظهر؛ وتُحفظ في الحساب ثمّ يُعاد تحميلُ التطبيق */}
        <button
          type="button"
          className="t2-srow"
          onClick={() => {
            const next = language === "ar" ? "fr" : "ar";
            void updateMyLanguage(next)
              .catch(() => undefined)
              .finally(() => setLanguage(next));
          }}
        >
          <Icon name="translate" className="t2-srow-icon" />
          <span className="t2-srow-main">
            <span className="t2-srow-title">{tr("اللغة")}</span>
          </span>
          <span className="t2-srow-value">{LANGUAGE_NAME[language]}</span>
        </button>
        {/* **مدينةُ العمل** (أعطالُ البند ١٩، ٥): تُعرض وتُغيَّر من قائمة دولته وتُحفظ — مكوّنُ المدينة الواحد */}
        {profile?.user.country_code ? (
          <div className="t2-srow tall">
            <Icon name="location_city" className="t2-srow-icon" />
            <span className="t2-srow-main">
              <CitySetting
                country={profile.user.country_code}
                current={profile.driver.city_id}
                save={async (cityId) => {
                  await setMyCity(cityId);
                  await refreshDriver();
                }}
              />
            </span>
          </div>
        ) : null}
      </Group>

      {/* **الحسابُ والدخول** — تُرسم المجموعةُ إن كان فيها صفّ (كانت تُرسم عنواناً بلا صفوفٍ في المتصفّح وخارج دول CliQ) */}
      {biometry?.native || biometry?.available || hasCliqPayout(profile?.user.country_code) ? (
      <Group label={tr("الحساب والدخول")}>
        {hasCliqPayout(profile?.user.country_code) ? (
        <div className="t2-srow tall">
          <Icon name="account_balance" className="t2-srow-icon" />
          <span className="t2-srow-main">
            <span className="t2-srow-title">{tr("حساب CliQ للسحب")}</span>
            <span className="t2-srow-hint">{tr("عليه تستلم تحويلات السحب — تأكد من مطابقته لبنكك.")}</span>
            <span className="t2-alias">
              <input
                dir="ltr"
                className="t2-input"
                placeholder="ABUMOHD"
                aria-label={tr("اسم كليك المستعار")}
                value={alias}
                onChange={(event) => setAlias(event.target.value)}
              />
              <button
                type="button"
                className="t2-save"
                disabled={savingAlias || alias.trim() === (profile?.driver.cliq_alias ?? "")}
                onClick={() => void saveAlias()}
              >
                {savingAlias ? "…" : tr("حفظ")}
              </button>
            </span>
          </span>
        </div>
        ) : null}
        {/* **الدخولُ السريع لمن يملكه**، وسطرٌ يقول ما يفعله من لا يملكه — **وفي المتصفّح لا سطرَ ولا مفتاح** */}
        {biometry?.native && !biometry.available ? (
          <div className="t2-srow">
            <Icon name="verified_user" className="t2-srow-icon" />
            <span className="t2-srow-main">
              <span className="t2-srow-title">{tr("الدخول السريع")}</span>
              <span className="t2-srow-hint">
                {tr("فعّل قفل الشاشة وبصمة إصبع في إعدادات جهازك. وبصمة الوجه في أجهزة سامسونج لا تفتح هذه الميزة.")}
              </span>
            </span>
          </div>
        ) : null}
        {biometry?.available ? (
          <>
            <Toggle
              icon="verified_user"
              title={tr("الدخول بـ{0}", { 0: biometryLabel(biometry.kind) })}
              hint={tr("يفتح جلستك المحفوظة على هذا الجهاز. ويبقى بعد تسجيل الخروج، ويُمحى بـ«الدخول بحساب آخر».")}
              on={biometry.enabled}
              onToggle={toggleBiometric}
            />
            {bioError ? <p className="t2-srow-error">{bioError}</p> : null}
          </>
        ) : null}
      </Group>
      ) : null}

      <Group label={tr("المساعدة والخصوصيّة")}>
        {/* **«جولة في التطبيق» و«شارك التطبيق»** (اقتراحُ Testers Community وأمرُ المالك ٢٠٢٦-١٠-٢٧) — فعلان يُطلبان */}
        <button type="button" className="t2-srow" onClick={openAppTour}>
          <Icon name="tour" className="t2-srow-icon" />
          <span className="t2-srow-main">
            <span className="t2-srow-title">{tr("جولة في التطبيق")}</span>
          </span>
        </button>
        <button
          type="button"
          className="t2-srow"
          onClick={() => {
            setShareMessage(null);
            void shareApp("driver").then((outcome) => setShareMessage(shareNote(outcome)));
          }}
        >
          <Icon name="share" className="t2-srow-icon" />
          <span className="t2-srow-main">
            <span className="t2-srow-title">{tr("شارك التطبيق")}</span>
            {shareMessage ? (
              <span className="t2-srow-hint" role="status">
                {shareMessage}
              </span>
            ) : null}
          </span>
        </button>
        <Toggle
          icon="bug_report"
          title={tr("إرسال تقارير الأعطال")}
          hint={tr("تقريرٌ تقنيٌّ بلا رقمك ولا موقعك ولا رصيدك — يقول أين توقّفت الشاشة. وزرُّ «أرسل تقريراً» يعمل ولو أطفأته.")}
          on={crashReports}
          onToggle={toggleCrashReports}
        />
      </Group>

      {/* **والحسّاسُ في مكانه** — تسجيلُ الخروج وحذفُ الحساب في «حسابي» بتأكيدهما، ويُقال ذلك هنا لمن يبحث عنهما */}
      <p className="t2-srow-hint" style={{ textAlign: "center", padding: "16px 22px 0" }}>
        {tr("تسجيلُ الخروج وحذفُ الحساب في «حسابي».")}
      </p>

      <div className="t2-settings-notes">
        <ErrorNote message={error} />
        <SuccessNote message={done} />
      </div>
    </div>
  );
}
