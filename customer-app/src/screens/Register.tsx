/** التسجيل — **R03 «أنشئ حسابك» ثمّ R04 «أدخل رمز التحقق»** بلغة TAXO 2.0، **وإثباتُ الرقم مرّةً ثمّ كلمةُ المرور في الطلب
 * نفسِه** (القسم 11.1).
 *
 * الترتيبُ في الشاشة يتبع الترتيبَ في الخلفية: تُجمع البياناتُ كلُّها أوّلاً، ثمّ يقع الإثبات، ثمّ يُرسل `POST /auth/register`
 * **مرّةً واحدة** حاملاً الإثباتَ وكلمةَ المرور معاً — فلا يبقى حسابٌ نصفُ مُنشأٍ لرمزٍ لم يُقبل.
 *
 * **وما صحّحه المالكُ في اللوحة** (§٦١-أ و§٦٢/١١) مرسومٌ بلغتها: **تأكيدُ كلمة المرور** · **اختيارُ السوق** · **الموافقةُ على
 * السياسات** · رمزٌ **بطول ما ينشره المُحقِّق** · وقاعدةُ الكلمة **كما تنشرها الخلفية** (٨–١٢٨ وقائمةُ المنع) — لا «بينها رقم».
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { checkSignupPhone, register, startChallenge } from "@/api/endpoints";
import { rememberAddRole } from "@/lib/add-role";
import { forgetInvite, forgetSource, INVITE_EVENT, pendingInvite, pendingSource } from "@/lib/invite";
import { deviceId } from "@/lib/device";
import { driverInstalled } from "@/lib/switch-app";
import { PolicyConsentT2 } from "@/components/t2/PolicyConsentT2";
import { VerifyCode } from "@/components/t2/VerifyCode";
import { reopenWelcome } from "@/components/welcome/gate";
import { useCountryPick } from "@/components/t2/CountryPick";
import { useAuthCountry, useConfig, useFeature, usePhoneCountry } from "@/lib/config";
import { confirmError, passwordConditions, passwordError, passwordsReady } from "@/lib/password";
import { looksComplete, toNational } from "@/lib/phone";
import { useSession } from "@/lib/session";
import {
  AuthBlock,
  AuthChoice,
  AuthConditions,
  AuthInput,
  AuthPage,
  AuthPhone,
  AuthSecret,
  AuthTitle,
  AuthTop,
  AuthWomenNote,
  Icon,
} from "@/taxo2"; import { tr } from "@/lib/i18n";

type Field = "name" | "phone" | "password" | "referral_code";
type Failure = { field: Field | null; message: string };

/** حقلُ الشاشة الذي يحمل اسمَ حقل الخلفية (SPEC ١٧.٧). */
const INPUT_ID: Record<Field, string> = { name: "name", phone: "phone", password: "new-password", referral_code: "referral-code" };

export function RegisterScreen() {
  const { config } = useConfig();
  const { signIn } = useSession();
  const navigate = useNavigate();

  const [step, setStep] = useState<"details" | "verify">("details");
  // **الدولةُ من `useAuthCountry`** — بيتٌ واحدٌ لشاشات المصادقة الثلاث
  const auth = useAuthCountry("signup");
  const { country } = auth;
  // المُحقِّقُ **وطولُ رمزه** يتبعان الدولةَ المختارة لا الافتراضية (12-هـ)
  const entry = config?.countries.find((item) => item.country_code === country);
  const verification = entry?.verification ?? config?.auth.verification ?? "none";
  const { dialCode, nationalLength } = usePhoneCountry(country);
  // الدولةُ تُختار في هذه الشاشة، فالمفتاحُ يُقرأ منها لا من حسابٍ لا وجودَ له
  const womenService = useFeature(country, "women_service_enabled");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [gender, setGender] = useState<"male" | "female" | null>(null);
  // **رمزُ الدعوة يُملأ ممّا جاء به** (رابطُ الدعوة أو مُحيلُ التثبيت، `lib/invite.ts`) — ويبقى حقلاً يُمحى ويُغيَّر باليد
  const [invite, setInvite] = useState(() => pendingInvite() ?? "");
  useEffect(() => {
    // مُحيلُ التثبيت غيرُ متزامن — قد يصل والشاشةُ مرسومة، **ولا يكتب فوق ما كتبه صاحبُ الحقل**
    const onInvite = (event: Event) => {
      const code = (event as CustomEvent<string>).detail;
      setInvite((current) => (current === "" ? code : current));
    };
    window.addEventListener(INVITE_EVENT, onInvite);
    return () => window.removeEventListener(INVITE_EVENT, onInvite);
  }, []);
  // **مُختارُ الدولة** (SPEC §٧٤-أ/٤) — المفتوحةُ تُختار، والمغلقةُ «قريباً» أو لا تُرسم؛ **والدولةُ تحدّد سوقَ الحساب مرّةً واحدة**
  const pick = useCountryPick(auth, "signup", { feminine: gender === "female" });
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);

  // **الموافقةُ شرطٌ في الزرّ لا في الرسالة** (البند ١٠) — والخلفيةُ ترفض أيضاً: حارسان لا واحد
  const [policyIds, setPolicyIds] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const consentOk = policyIds.length === 0 || agreed;
  const onPolicies = useCallback((ids: string[]) => setPolicyIds(ids), []);

  const driverLink = config?.app_links?.driver ?? null;
  const [driverHere, setDriverHere] = useState(false);
  useEffect(() => {
    if (!driverLink) return;
    let alive = true;
    void driverInstalled(driverLink).then((value) => alive && setDriverHere(value));
    return () => {
      alive = false;
    };
  }, [driverLink]);

  const complete = looksComplete(phone, nationalLength);
  const ready = useMemo(
    () => complete && name.trim().length >= 2 && passwordsReady(password, confirm) && consentOk,
    [complete, name, password, confirm, consentOk],
  );

  const errorOf = (field: Field) => (failure?.field === field ? failure.message : null);
  const nameShort = touched && name.length > 0 && name.trim().length < 2 ? tr("الاسم قصير — حرفان على الأقل.") : null;
  const phoneShort =
    touched && phone.length > 0 && !complete && dialCode !== null ? tr("الرقم ناقص — {0} أرقام بعد +{1}.", { 0: nationalLength, 1: dialCode }) : null;

  async function create(verificationToken?: string) {
    setBusy(true);
    setFailure(null);
    try {
      signIn(
        await register({
          phone,
          name: name.trim(),
          password,
          country_code: country,
          verification_token: verificationToken,
          gender: gender ?? undefined,
          // **ما وافق عليه بعينه** — لا `true` تستنتج منها الخلفيةُ شيئاً
          accepted_policy_ids: agreed ? policyIds : [],
          referral_code: invite.trim() ? invite.trim() : undefined,
          source: pendingSource(),
        }),
      );
      forgetInvite();
      forgetSource();
      navigate("/", { replace: true });
    } catch (caught) {
      // **رقمٌ له حسابُ كبتن** (أمرُ المالك ٢٠٢٦-١١-٠٢): لا حسابَ ثانٍ — يُقاد إلى الدخول ورقمُه مكتوب، وكلمةُ مروره تضيف ملفَّ الراكب (§21.6)
      if (caught instanceof ApiError && caught.code === "phone_has_other_role" && dialCode !== null) {
        rememberAddRole({ phone: `+${dialCode}${phone}`, country });
        navigate("/login", { replace: true });
        return;
      }
      if (caught instanceof ApiError) {
        const field = caught.field("field");
        const at =
          field === "name" || field === "phone" || field === "password" || field === "referral_code" ? field : null;
        setFailure({ field: at, message: caught.message });
        setStep("details");
        if (at) window.setTimeout(() => document.getElementById(INPUT_ID[at])?.focus(), 0);
      } else {
        setFailure({ field: null, message: tr("تعذّر الاتصال بالخادم — أعد المحاولة") });
        setStep("details");
      }
    } finally {
      setBusy(false);
    }
  }

  async function next(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!ready) {
      setTouched(true);
      return;
    }
    // **«ألهذا الرقم حسابٌ؟» قبل الرمز** (قرارُ المالك ٢٠٢٦-١١-٠٢، SPEC §٢٣.٢-أ): رقمٌ له حسابٌ يذهب إلى الدخول ورقمُه مكتوب —
    // **ولا رمزَ تحقّقٍ يُرسل له**. وسقوطُ الفحص (حدٌّ أو شبكة) يمضي إلى الرمز كما كان قبله: الحدُّ يمنع المعرفةَ لا التسجيل
    if (dialCode !== null) {
      setBusy(true);
      try {
        const e164 = `+${dialCode}${phone}`;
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
    }
    // لا مُحقِّقَ مُهيّأ: الحسابُ يُنشأ غيرَ محقَّقٍ ويبقى موسوماً حتى يُثبت رقمه (SPEC القسم 4) — تقرّره الخلفيةُ لا الواجهة
    if (verification === "none") {
      void create();
      return;
    }
    setStep("verify");
  }

  const total = verification === "none" ? 0 : 2;

  if (step === "verify") {
    return (
      <VerifyCode
        phone={phone}
        dialCode={dialCode}
        method={verification}
        otpLength={entry?.otp_length ?? null}
        requestChallenge={(channel) => startChallenge(phone, country, channel, email)}
        onProven={(token) => void create(token)}
        onBack={() => setStep("details")}
        onLeave={() => setStep("details")}
        step={2}
        total={2}
        outerError={failure?.field === null ? failure.message : null}
        busy={busy}
      />
    );
  }

  return (
    <AuthPage>
      <AuthTop onBack={reopenWelcome} step={total ? 1 : undefined} total={total || undefined} />
      <AuthTitle step title={tr("أنشئ حسابك")} sub={tr("رقمك هو هويتك في TAXO — نتحقق منه مرة واحدة.")} />

      <form onSubmit={(event) => void next(event)} className="t2-auth-form step" noValidate>
        {/* **تطبيقُ الكبتن على هذا الهاتف** (أمرُ المالك ٢٠٢٦-١١-٠٢): صاحبُه غالباً له حسابٌ فيه — فيُدلّ على الدخول قبل أن يملأ
            نموذجاً. **وإن ملأه** فـ«متابعة» تسأل الخادمَ عن الرقم قبل الرمز (`checkSignupPhone`) بحدودٍ تمنع المسح */}
        {driverHere ? (
          <div className="t2-auth-banner t2-auth-banner--info" role="status">
            <Icon name="info" />
            <span>{tr("لك حسابٌ في تطبيق TAXO Driver؟ ادخل برقمه وكلمة مروره، ويُضاف ملفّ الراكب إلى حسابك نفسِه — بلا رمز تحقّق.")}</span>
            <button type="button" className="t2-tlink accent" onClick={() => navigate("/login", { replace: true })}>
              {tr("ادخل بحسابي")}
            </button>
          </div>
        ) : null}

        <AuthBlock label={tr("الاسم الكامل")} htmlFor="name" error={nameShort ?? errorOf("name")}>
          <AuthInput
            id="name"
            name="name"
            autoComplete="name"
            value={name}
            placeholder={tr("اسمك كما يظهر للكابتن")}
            invalid={Boolean(nameShort ?? errorOf("name"))}
            onBlur={() => setTouched(true)}
            onChange={(event) => setName(event.target.value)}
          />
        </AuthBlock>

        <AuthBlock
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
            dial={dialCode}
            value={phone}
            maxLength={nationalLength}
            valid={complete}
            disabled={dialCode === null}
            invalid={Boolean(phoneShort ?? errorOf("phone"))}
            onBlur={() => setTouched(true)}
            onChange={(event) => (dialCode === null ? undefined : setPhone(toNational(event.target.value, dialCode)))}
          />
          {pick.sheet}
        </AuthBlock>

        {entry?.email_signup ? (
          /* **البريدُ اختياريّ** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البندان ٣ و٤): يظهر بمفتاح الدولة من اللوحة، وإليه يذهب رمزُ الرقم إن تعذّر واتساب */
          <AuthBlock label={tr("البريد الإلكتروني (اختياري)")} htmlFor="email" hint={tr("يصلك عليه رمزُ التحقق إن تعذّر واتساب")}>
            <AuthInput
              id="email"
              name="email"
              type="email"
              dir="ltr"
              inputMode="email"
              autoComplete="email"
              maxLength={320}
              value={email}
              placeholder="name@example.com"
              onChange={(event) => setEmail(event.target.value.trim())}
            />
          </AuthBlock>
        ) : null}

        <AuthBlock label={tr("كلمة المرور")} htmlFor="new-password" error={passwordError(password) ?? errorOf("password")}>
          <AuthSecret
            id="new-password"
            name="new-password"
            autoComplete="new-password"
            value={password}
            invalid={Boolean(passwordError(password) ?? errorOf("password"))}
            onChange={(event) => setPassword(event.target.value)}
          />
          <AuthConditions items={passwordConditions(password)} />
        </AuthBlock>

        <AuthBlock label={tr("تأكيد كلمة المرور")} htmlFor="confirm" error={confirmError(password, confirm)}>
          <AuthSecret
            id="confirm"
            name="confirm"
            autoComplete="new-password"
            value={confirm}
            invalid={Boolean(confirmError(password, confirm))}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </AuthBlock>

        {/* **رمزُ الدعوة — اختياريّ** (أمرُ المالك ٢٠٢٦-١١-٠٨): مملوءٌ إن جاء من رابط صديق، ويُكتب باليد إن قيل في مكالمة */}
        <AuthBlock label={tr("رمز الدعوة (اختياري)")} htmlFor="referral-code" error={errorOf("referral_code")}>
          <AuthInput
            id="referral-code"
            name="referral-code"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={16}
            value={invite}
            placeholder={tr("إن دعاك صديق")}
            invalid={Boolean(errorOf("referral_code"))}
            onChange={(event) => setInvite(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          />
        </AuthBlock>

        {/* إقرارٌ ذاتيٌّ بلا وثيقة (المرحلة 10-ج) — **اختياريّ**: من تركه لا يُخمَّن عنه. ويظهر حيث الخدمةُ مفتوحةٌ في الدولة وحدها */}
        {womenService ? (
          <AuthBlock label={tr("نخاطبك بصيغة")} hint={tr("اختياريّ — إقرارٌ ذاتيٌّ بلا وثيقة، لمطابقة تفضيلات الرحلات وحدها، ولا يظهر لأحد.")}>
            <AuthChoice
              label={tr("نخاطبك بصيغة")}
              value={gender}
              options={[
                { value: "male", label: tr("راكب") },
                { value: "female", label: tr("راكبة"), women: true },
              ]}
              onChange={(value) => setGender(gender === value ? null : value)}
            />
            {gender === "female" ? (
              <AuthWomenNote>{tr("يتيح لكِ هذا طلب كابتنة عبر الخدمة النسائية، ويمكن تغييره من الحساب.")}</AuthWomenNote>
            ) : null}
          </AuthBlock>
        ) : null}

        {/* **مربّعٌ يُضغط لا جملةٌ تفترض** (البند ١٠، ٢٠٢٦-٠٩-٠٥) */}
        <PolicyConsentT2 country={country} checked={agreed} onChange={setAgreed} onLoaded={onPolicies} />

        {failure && failure.field === null ? (
          <div className="t2-auth-banner" role="alert">
            <Icon name="error" />
            <span>{failure.message}</span>
          </div>
        ) : null}

        <div className="t2-auth-push" />
        <div className="t2-auth-actions">
          <button type="submit" className="t2-button primary" disabled={busy || dialCode === null || !ready}>
            {busy ? tr("لحظة…") : verification === "none" ? tr("إنشاء الحساب") : tr("متابعة")}
          </button>
        </div>
      </form>

      <p className="t2-auth-foot">
        {tr("لديك حساب؟")}{" "}<Link to="/login">{tr("ادخل")}</Link>
      </p>
    </AuthPage>
  );
}
