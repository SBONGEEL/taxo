/** التسجيل — **الخطوةُ الأولى «الحساب» ثمّ إثباتُ الرقم** (SPEC القسم 12/1)، **بلغة C02** (Claude Design «TAXO 2.0 - Captain»):
 * رأسُ «إنشاء حساب كبتن» بخطواته الثلاث، وحقولُ C01. **و«الحساب» لم تُرسم في اللوحة** — فرُسمت بلغة أختها (`RegisterTop`).
 *
 * ترتيبُ الخطوات مطابقٌ للمواصفات حرفياً وليس صدفة: **الرقم يُثبت قبل أن ينتظر المراجعة** — رقمُ الكبتن هو ما تصل عليه حوالات
 * كليك (القسم 6/9)، فالإثبات شرطُ الاعتماد لا تفصيلٌ يُؤجَّل.
 *
 * والإثبات وكلمةُ المرور يُرسلان في **طلبٍ واحد** (`POST /auth/register`): حسابٌ يُفتح بالإثبات وحده حسابٌ بلا كلمة مرور،
 * وإثباتٌ يفتح جلسةً قبل أن تُكتب الكلمة يترك للمهاجم شيئاً إن انقطع الطلب بعده (القسم 15/أ).
 *
 * **وما صحّحه المالكُ في اللوحة** (§٦١-أ و§٦٢/١١): رمزٌ **بطول ما ينشره المُحقِّق** · قاعدةُ الكلمة **كما تنشرها الخلفية** (لا «بينها
 * رقم») · **تأكيدُ الكلمة** · **الدولةُ حين يُنشر سوقان** · **والموافقةُ على السياسات شرطٌ في الزرّ**.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { checkSignupPhone, registerAccount, startSignupChallenge, uploadDocument } from "@/api/endpoints";
import { forgetSource, pendingSource } from "@/lib/source";
import { rememberAddRole } from "@/lib/add-role";
import { CityField, useCities, useDetectedCity } from "@/components/city/CityField";
import { deviceId } from "@/lib/device";
import { riderInstalled } from "@/lib/switch-app";
import type { OtpChannel } from "@/api/types";
import { PolicyConsentT2 } from "@/components/t2/PolicyConsentT2";
import { RegisterTop } from "@/components/t2/RegisterTop";
import { VerifyCode } from "@/components/t2/VerifyCode";
import { reopenWelcome } from "@/components/welcome/gate";
import { useCountryPick } from "@/components/t2/CountryPick";
import { useAuthCountry, useConfig, usePhoneCountry } from "@/lib/config";
import { looksComplete, toE164, toNational } from "@/lib/phone";
import { useSession } from "@/lib/session";
import {
  AuthAvatar,
  AuthBirth,
  AuthBlock,
  AuthInput,
  AuthPage,
  AuthPhone,
  AuthTitle,
  Icon,
} from "@/taxo2";

import "@/components/t2/captain-auth.css"; import { tr } from "@/lib/i18n";
import { getFounderSeats } from "@/api/endpoints";
import type { FounderSeats } from "@/api/types";
import { FounderSeatsLine } from "@/screens/t2/FounderT2";

type Field = "name" | "phone" | "password" | "referral_code" | "date_of_birth";
type Failure = { field: Field | null; message: string };

/** يوجّه خطأَ حقلٍ من الخلفية إلى حقله في الشاشة (SPEC ١٧.٧).
 *
 * **والخريطةُ لأن اسمَ الحقل في الشاشة ليس دائماً اسمَه في المخطط**: حقلُ كلمة المرور هنا `new-password` (لدلالة الإكمال
 * التلقائي)، والخلفيةُ تسمّيه `password`. وبغير التوجيه يُعلَّم لا شيء وينتقل التركيزُ إلى لا مكان.
 */
const INPUT_ID: Record<Field, string> = {
  name: "name",
  phone: "phone",
  password: "new-password",
  referral_code: "referral-code",
  date_of_birth: "birth",
};

export function RegisterScreen() {
  const navigate = useNavigate();
  const { config } = useConfig();
  const { signIn } = useSession();

  // **الاختيارُ محفوظٌ على الجهاز** (البند ١٠): نسخةٌ محليةٌ هنا تعني اختياراً
  // يُنسى بين التسجيل والدخول، فيعيده صاحبُ الرقم الليبيّ في كل شاشة
  const auth = useAuthCountry("signup");
  const { country } = auth;
  // **مُختارُ الدولة في حقل الهاتف** (SPEC §٧٤-أ/٤)
  const pick = useCountryPick(auth, "signup");
  const { dialCode, nationalLength } = usePhoneCountry(country);

  // **ترتيبُ الصورة المرجعيّة** (الأمرُ الثالثَ عشر، SPEC §١٦١): الرقمُ ⇐ الرمزُ ⇐ البياناتُ الشخصيّة ⇐ (المركبةُ والوثائق بعد فتح الحساب).
  // **والإثباتُ يُحمل إلى «البيانات»** ويُرسل معها في الطلب الواحد كما كان (`POST /auth/register`) — لا حسابَ يُفتح بنصف بيانات
  const [step, setStep] = useState<"phone" | "verify" | "details">("phone");
  const [token, setToken] = useState<string | undefined>(undefined);
  // **الصورةُ الشخصيّةُ وثيقةُ `profile_photo`** (§١٠٩) — تُختار هنا وتُرفع لحظةَ فتح الحساب، وإن تعذّر رفعُها بقيت في شبكة الوثائق
  const [photo, setPhoto] = useState<File | null>(null);
  const [birth, setBirth] = useState("");
  // **مَن ضغط «التالي» في البيانات** — الرمزُ يُفحص عند فتح الحساب وحده (لا بابَ يفحصه دون أن يستهلكه)، فإن رُفض عاد إلى شاشة الرمز
  // **وبياناتُه محفوظة**، والرمزُ الصحيحُ بعدها يفتح الحسابَ فوراً
  const submitted = useRef(false);
  // **«لُمس» لكلِّ خطوةٍ وحدَها** — لمسُ حقل الرقم لا يجعل حقولَ «البيانات» حمراءَ قبل أن تُرى
  useEffect(() => {
    if (step === "details" && !submitted.current) setTouched(false);
  }, [step]);
  // **«باقي X مقعد مؤسِّس»** (§١٤٤/٨) — من الإعداد، ولا يُرسم بلا حدٍّ مضبوط
  const [founderSeats, setFounderSeats] = useState<FounderSeats | null>(null);
  useEffect(() => {
    getFounderSeats(country).then(setFounderSeats).catch(() => setFounderSeats(null));
  }, [country]);
  const [name, setName] = useState("");
  // **الرقمُ الذي كُتب في بطاقة «سجّل كشريك»** (TAXO 2.0) — يصل مع التنقّل فلا
  // يُكتب مرّتين، **ويُطبَّع كما يُطبَّع ما يُكتب في الحقل** (الصفرُ البادئ والبادئةُ المكرَّرة)
  // فيُقرأ مكتملاً حين يكون. **ولا نداءَ يتغيّر**: التسجيلُ هنا بطلبه وترتيبه كما كان
  const location = useLocation();
  const [phone, setPhone] = useState(() => {
    const handed = (location.state as { phone?: string } | null)?.phone ?? "";
    return handed && dialCode !== null ? toNational(handed, dialCode) : handed;
  });
  const [email, setEmail] = useState("");
  // **المدينةُ مطلوبة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢) — حين للدولة قائمة؛ وبلا قائمةٍ (خادمٌ أقدم) لا يُشترط ما لا يُعرض
  const [city, setCity] = useState("");
  // **رمزُ الدعوة — اختياريّ** (أمرُ المالك ٢٠٢٦-١١-١٠): بلا حقلٍ لا تُسند دعوةُ كبتنٍ لأحد، ومكافأةُ الداعي وعدٌ لا يُستحقّ
  const [invite, setInvite] = useState("");
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const page = useRef<HTMLDivElement>(null);

  // المُحقِّقُ **وطولُ رمزه** يتبعان الدولةَ المختارة لا الافتراضية (12-هـ) — والطولُ من صفِّ
  // الدولة أوّلاً ثمّ من `auth` كما كان يُقرأ، فلا يتغيّر عددُ الخانات حيث يتّفقان
  const entry = config?.countries.find((item) => item.country_code === country);
  const cityState = useCities(country);
  const cities = cityState.cities;
  // **من موقع الجهاز إن كان الإذنُ ممنوحاً** (أ/٢-ب) — يملأ الفارغَ وحدَه ويبقى يُغيَّر باليد
  const cityLocating = useDetectedCity(country, cityState, !city, setCity);
  const method = entry?.verification ?? config?.auth.verification ?? "none";
  const otpLength = entry?.otp_length ?? config?.auth.otp_length ?? null;
  // **ولا رقمَ بلا مفتاحٍ منشور** (`usePhoneCountry`): بمفتاحٍ فارغٍ يُبنى
  // رقمٌ بلا دولة، وبمفتاح سوقٍ آخرَ يُبنى رقمُ إنسانٍ آخر — فيُقال إن الرمز
  // أُرسل ولا يصل أحداً. والفراغُ هنا يُعطّل الإرسالَ ويُقال سببُه
  const e164 = dialCode === null ? "" : toE164(phone, dialCode);

  // **والقناةُ تُمرَّر لا تُهمَل**: زرُّ الارتداد يعطي القناةَ التالية، فمُغلَّفٌ
  // يتجاهلها يعيد الإرسال في القناة الفاشلة نفسها — زرٌّ يعمل ولا يفعل شيئاً
  const requestChallenge = useCallback(
    (channel?: OtpChannel) => startSignupChallenge(e164, country, channel, email),
    [e164, country, email],
  );

  // **الموافقةُ شرطٌ في الزرِّ لا في الرسالة** (البند ١٠): مربّعٌ غيرُ
  // مؤشَّرٍ يقول **قبل** الضغط ما ينقص، وزرٌّ يُضغط ثمّ يُردّ يعلّم أن الرفضَ
  // عقبةٌ تُحاوَل. **والخلفيةُ ترفض أيضاً** — حارسان لا واحد (§21).
  const [policyIds, setPolicyIds] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const consentOk = policyIds.length === 0 || agreed;

  const complete = looksComplete(phone, nationalLength);
  const phoneReady = complete && dialCode !== null;
  const ready =
    name.trim().length >= 2 &&
    Boolean(photo) &&
    Boolean(birth) &&
    (cities === null ? false : cities.length === 0 || Boolean(city)) &&
    consentOk;

  const errorOf = (field: Field) => (failure?.field === field ? failure.message : null);
  const nameShort =
    touched && name.length > 0 && name.trim().length < 2 ? tr("الاسم قصير — حرفان على الأقل.") : null;
  const phoneShort =
    touched && phone.length > 0 && !complete && dialCode !== null
      ? tr("الرقم ناقص — {0} أرقام بعد +{1}.", { 0: nationalLength, 1: dialCode })
      : null;

  const riderLink = config?.app_links?.rider ?? null;
  const [riderHere, setRiderHere] = useState(false);
  useEffect(() => {
    if (!riderLink) return;
    let alive = true;
    void riderInstalled(riderLink).then((value) => alive && setRiderHere(value));
    return () => {
      alive = false;
    };
  }, [riderLink]);

  // الخطوةُ الجديدةُ تُفتح من أعلاها لا من حيث توقّف التمرير
  useEffect(() => {
    if (page.current) page.current.scrollTop = 0;
  }, [step]);

  async function next(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!phoneReady) {
      setTouched(true);
      return;
    }
    setFailure(null);
    // **«ألهذا الرقم حسابٌ؟» قبل الرمز** (قرارُ المالك ٢٠٢٦-١١-٠٢، SPEC §٢٣.٢-أ): رقمٌ له حسابٌ يذهب إلى الدخول ورقمُه مكتوب —
    // **ولا رمزَ تحقّقٍ يُرسل له**. وسقوطُ الفحص (حدٌّ أو شبكة) يمضي إلى الرمز كما كان قبله: الحدُّ يمنع المعرفةَ لا التسجيل
    setBusy(true);
    try {
      const { status } = await checkSignupPhone(e164, country, deviceId());
      if (status !== "new") {
        rememberAddRole({ phone: e164, country, ...(status === "registered" ? { reason: "registered" as const } : {}) });
        navigate("/login", { replace: true });
        return;
      }
    } catch {
      /* يمضي إلى الرمز كما كان */
    } finally {
      setBusy(false);
    }
    // مُحقِّقٌ مطفأ للطوارئ: الخلفية تقبل التسجيل بلا إثبات وتَسِم الحساب
    // (SPEC القسم 4)، فلا خطوةَ إثباتٍ تُعرض على أحد
    if (method === "none") {
      setStep("details");
      return;
    }
    setStep("verify");
  }

  function finish(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!ready) {
      setTouched(true);
      return;
    }
    submitted.current = true;
    void create(token);
  }

  async function create(verificationToken?: string) {
    setBusy(true);
    setFailure(null);
    try {
      signIn(
        await registerAccount({
          phone: e164,
          name: name.trim(),
          country_code: country,
          verification_token: verificationToken,
          // **ما وافق عليه بعينه** — لا `true` تستنتج منها الخلفيةُ شيئاً
          accepted_policy_ids: agreed ? policyIds : [],
          referral_code: invite.trim() ? invite.trim() : undefined,
          city_id: city || undefined,
          source: pendingSource(),
          date_of_birth: birth || undefined,
        }),
      );
      forgetSource();
      // **الصورةُ بعد فتح الحساب** — وثيقةٌ كغيرها تُراجَع؛ وفشلُ رفعها لا يُسقط التسجيل: تبقى «مطلوبة» في شبكة الوثائق
      if (photo) {
        try {
          await uploadDocument("profile_photo", photo);
        } catch {
          /* تُرفع من شبكة الوثائق */
        }
      }
      navigate("/register/documents", { replace: true });
    } catch (caught) {
      // **رقمٌ له حسابُ راكب** (أمرُ المالك ٢٠٢٦-١١-٠٢): لا حسابَ ثانٍ — يُقاد إلى الدخول ورقمُه مكتوب، وكلمةُ مروره تضيف ملفَّ الكبتن (§21.6)
      if (caught instanceof ApiError && caught.code === "phone_has_other_role") {
        rememberAddRole({ phone: e164, country });
        navigate("/login", { replace: true });
        return;
      }
      if (caught instanceof ApiError) {
        const field = caught.field("field");
        const at: Field | null =
          field === "name" ||
          field === "phone" ||
          field === "password" ||
          field === "referral_code" ||
          field === "date_of_birth"
            ? field
            : null;
        setFailure({ field: at, message: caught.message });
        // **الحقلُ المرفوض يُعلَّم ويُنتقل إليه** — الرقمُ في خطوته، وما عداه في «البيانات».
        // **وإثباتٌ استُهلك أو انتهى لا يُعاد استعماله** (401): من الرقم من جديد
        if (caught.code === "invalid_otp") {
          setToken(undefined);
          setStep("verify");
        } else if (at === "phone" || caught.status === 401) {
          setToken(undefined);
          setStep("phone");
        } else if (at) setStep("details");
        if (at) window.setTimeout(() => document.getElementById(INPUT_ID[at])?.focus(), 0);
      } else {
        setFailure({ field: null, message: tr("تعذّر الاتصال بالخادم — أعد المحاولة") });
      }
    } finally {
      setBusy(false);
    }
  }

  if (step === "verify") {
    return (
      <div ref={page} className="cap-auth cap-reg scr">
        <AuthPage>
          <VerifyCode
            top={<RegisterTop n={2} onBack={() => setStep("phone")} />}
            phone={e164}
            method={method}
            otpLength={otpLength}
            requestChallenge={requestChallenge}
            onProven={(proof) => {
              setToken(proof);
              setFailure(null);
              if (submitted.current) void create(proof);
              else setStep("details");
            }}
            onBack={() => setStep("phone")}
            note={tr("التحقق من الرقم مرة واحدة عند التسجيل.")}
            outerError={failure?.field === null ? failure.message : null}
            busy={busy}
          />
        </AuthPage>
      </div>
    );
  }

  if (step === "details") {
    const birthMissing = touched && !birth;
    return (
      <div ref={page} className="cap-auth cap-reg scr">
        <AuthPage>
          <RegisterTop n={3} onBack={() => setStep(method === "none" ? "phone" : "verify")} />
          <AuthTitle title={tr("بياناتك الشخصية")} sub={tr("أدخل معلوماتك الشخصية")} />

          <form onSubmit={finish} className="t2-auth-form" noValidate>
            {/* **الصورةُ إلزاميّةٌ للكبتن** (الأمرُ الثالثَ عشر) — يراها الراكبُ قبل الرحلة، وتُراجَع كوثيقة */}
            <AuthAvatar file={photo} onPick={setPhoto} required invalid={touched && !photo} />

            <AuthBlock inside label={tr("الاسم الكامل")} htmlFor="name" error={nameShort ?? errorOf("name")}>
              <AuthInput
                id="name"
                name="name"
                icon="person"
                autoComplete="name"
                placeholder={tr("الاسم الكامل")}
                value={name}
                invalid={Boolean(nameShort ?? errorOf("name"))}
                onBlur={() => setTouched(true)}
                onChange={(event) => setName(event.target.value)}
              />
            </AuthBlock>

            {/* **البريدُ اختياريٌّ بعد إثبات الرقم** (التاسع/D ١٢) — يُتخطّى ولا يُطلب أبداً */}
            <AuthBlock inside label={tr("البريد الإلكتروني (اختياري)")} htmlFor="email">
              <AuthInput
                id="email"
                name="email"
                type="email"
                icon="mail"
                inputMode="email"
                autoComplete="email"
                maxLength={320}
                value={email}
                placeholder={tr("البريد الإلكتروني (اختياري)")}
                onChange={(event) => setEmail(event.target.value.trim())}
              />
            </AuthBlock>

            {/* **تاريخُ الميلاد إلزاميٌّ للكبتن الجديد** — والحدُّ الأدنى للعمر من دولته (فارغٌ افتراضاً)، تقوله الخلفيّةُ بحقله */}
            <AuthBlock
              inside
              label={tr("تاريخ الميلاد")}
              htmlFor="birth"
              error={errorOf("date_of_birth") ?? (birthMissing ? tr("اختر تاريخ ميلادك.") : null)}
            >
              <AuthBirth id="birth" value={birth} onChange={setBirth} optional={false} invalid={Boolean(errorOf("date_of_birth")) || birthMissing} />
            </AuthBlock>

            {/* **مكوّنُ المدينة الواحد** (أعطالُ البند ١٩) — وقائمةٌ غائبةٌ تُعرض رسالةً وإعادةً، **ولا تمنع التسجيل** */}
            <AuthBlock
              inside
              label={tr("المدينة")}
              htmlFor="city"
              error={touched && !city && !cityState.failed ? tr("اختر مدينتك من القائمة.") : null}
            >
              <CityField id="city" state={cityState} value={city || null} locating={cityLocating} invalid={touched && !city && !cityState.failed} onChange={setCity} />
            </AuthBlock>

            {/* **رمزُ الدعوة — اختياريّ**: من دعاه زميلٌ يكتب رمزَه، فتُسند الدعوةُ وتُستحقّ مكافأتُها */}
            <AuthBlock inside label={tr("رمز الدعوة (اختياري)")} htmlFor="referral-code" error={errorOf("referral_code")}>
              <AuthInput
                id="referral-code"
                name="referral-code"
                icon="redeem"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={16}
                value={invite}
                placeholder={tr("رمز الدعوة (اختياري)")}
                invalid={Boolean(errorOf("referral_code"))}
                onChange={(event) => setInvite(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              />
            </AuthBlock>

            {/* **مربّعٌ يُضغط لا جملةٌ تفترض** (البند ١٠) — **ونصُّ الكبتن غيرُ نصِّ الراكب** (§34-٢) */}
            <PolicyConsentT2 country={country} checked={agreed} onChange={setAgreed} onLoaded={setPolicyIds} />

            {failure && failure.field === null ? (
              <div className="t2-auth-banner" role="alert">
                <Icon name="error" />
                <span>{failure.message}</span>
              </div>
            ) : null}

            <div className="t2-auth-push" />
            <div className="t2-auth-actions">
              <button type="submit" className="t2-button primary" disabled={busy || !ready} aria-busy={busy || undefined}>
                {busy ? tr("لحظة…") : tr("التالي")}
              </button>
            </div>
          </form>
        </AuthPage>
      </div>
    );
  }

  return (
    <div ref={page} className="cap-auth cap-reg scr">
      <AuthPage>
        {/* **الرجوعُ إلى الترحيب** — كالدخول: لا تاريخَ قبل التسجيل في التطبيق، فيُطلب الترحيبُ ولا يُرجَع في التاريخ */}
        <RegisterTop
          n={1}
          onBack={() => reopenWelcome()}
          aside={
            <button type="button" className="t2-auth-aside" onClick={() => navigate("/login", { replace: true })}>
              {tr("تسجيل الدخول")}
            </button>
          }
        />
        <AuthTitle title={tr("رقم الهاتف")} sub={tr("أدخل رقم هاتفك للبدء بالتسجيل")} />

        <FounderSeatsLine seats={founderSeats} />
        <form onSubmit={(event) => void next(event)} className="t2-auth-form" noValidate>
          {/* **تطبيقُ الراكب على هذا الهاتف** (أمرُ المالك ٢٠٢٦-١١-٠٢): صاحبُه غالباً له حسابٌ فيه — فيُدلّ على الدخول قبل الرمز */}
          {riderHere ? (
            <div className="t2-auth-banner t2-auth-banner--info" role="status">
              <Icon name="info" />
              <span>{tr("لك حسابٌ في تطبيق Taxo؟ ادخل برقم هاتفك ورمزٍ يصلك، ويُضاف ملفّ الكابتن إلى حسابك نفسِه.")}</span>
              <button type="button" className="t2-tlink accent" onClick={() => navigate("/login", { replace: true })}>
                {tr("ادخل بحسابي")}
              </button>
            </div>
          ) : null}

          <AuthBlock
            inside
            label={tr("رقم الهاتف")}
            htmlFor="phone"
            error={
              dialCode === null
                ? tr("مفتاحُ هذه الدولة غير متاح الآن — اختر دولةً أخرى أو أعد المحاولة.")
                : phoneShort ?? errorOf("phone")
            }
          >
            <AuthPhone
              id="phone"
              country={pick.trigger}
              name="phone"
              type="tel"
              inputMode="numeric"
              dial={dialCode}
              value={phone}
              maxLength={nationalLength}
              valid={complete}
              disabled={dialCode === null}
              invalid={Boolean(phoneShort ?? errorOf("phone"))}
              onBlur={() => setTouched(true)}
              onChange={(event) =>
                dialCode === null ? undefined : setPhone(toNational(event.target.value, dialCode))
              }
            />
            {pick.sheet}
          </AuthBlock>

          {failure && failure.field === null ? (
            <div className="t2-auth-banner" role="alert">
              <Icon name="error" />
              <span>{failure.message}</span>
            </div>
          ) : null}

          <div className="t2-auth-push" />
          <div className="t2-auth-actions">
            <button type="submit" className="t2-button primary" disabled={busy || !phoneReady} aria-busy={busy || undefined}>
              {busy ? tr("لحظة…") : tr("متابعة")}
            </button>
          </div>
        </form>

        <p className="t2-auth-foot">
          {tr("لديك حساب؟")}{" "}<Link to="/login">{tr("ادخل")}</Link>
        </p>
      </AuthPage>
    </div>
  );
}
