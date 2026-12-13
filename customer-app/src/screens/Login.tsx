/** الدخول — **R02 «أهلاً من جديد»** بلغة TAXO 2.0، **بالرقم والرمز وحدَهما**.
 *
 * **لا كلمةَ مرور منذ التاسع/A** (أمرُ المالك ٢٠٢٦-١٢-٠٩، SPEC §١٥٤، ويُسقط «كلمةُ مرورٍ دائماً» من §11.1 و§٦١-أ): الرقمُ ⇐
 * «أرسل الرمز» ⇐ `VerifyCode` (القناةُ وارتدادُها وعدّادُ الستّين ثانية) ⇐ `POST /auth/login/otp`. والبصمةُ باقيةٌ طريقاً ثانياً.
 *
 * **والسببُ تحت حقله** (§٦٢/٢٠): خطأٌ يسمّي حقلاً يُكتب تحته ويُنقل إليه التركيز، **وما لا حقلَ له** (حسابٌ موقوف، شبكة) سطرٌ
 * فوق الزرّ.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { enrollRole, loginWithCode, startLoginChallenge } from "@/api/endpoints";
import type { CountryCode, OtpChannel } from "@/api/types";
import { VerifyCode } from "@/components/t2/VerifyCode";
import { clearAddRole, pendingAddRole } from "@/lib/add-role";
import { reopenWelcome } from "@/components/welcome/gate";
import { biometryLabel } from "@/lib/biometric";
import { useCountryPick } from "@/components/t2/CountryPick";
import { useAuthCountry, useConfig, usePhoneCountry } from "@/lib/config";
import { looksComplete, toNational } from "@/lib/phone";
import { rememberedLogin } from "@/lib/remembered";
import { useSession } from "@/lib/session";
import {
  AuthBlock,
  AuthOr,
  AuthPage,
  AuthPhone,
  AuthTitle,
  AuthTop,
  Icon,
} from "@/taxo2"; import { tr } from "@/lib/i18n";

/** `retryAfter`: **قفلُ التحقّق بالثواني** (١٣/١٢) — يُعرض عدّاً حيّاً في خطوة الرمز */
type Failure = { field: "phone" | null; message: string; retryAfter?: number };

export function LoginScreen() {
  const { signIn, biometry, signInWithBiometry, signInAsAnother } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  // **مصدرٌ واحدٌ لدولة شاشات المصادقة** (`useAuthCountry`)
  const auth = useAuthCountry("login");
  const { country } = auth;
  // **مُختارُ الدولة في حقل الهاتف** (SPEC §٧٤-أ/٤) — في الدخول كلُّ دولة، فلا يُقفل أحدٌ خارج حسابه
  const pick = useCountryPick(auth, "login");
  const { dialCode, nationalLength } = usePhoneCountry(country);
  const [phone, setPhone] = useState("");
  // **خطوتان**: الرقمُ ثمّ الرمز — كالتسجيل حرفاً (`VerifyCode`)
  const [step, setStep] = useState<"phone" | "verify">("phone");
  const { config } = useConfig();
  const entry = config?.countries.find((item) => item.country_code === country);
  const verification = entry?.verification ?? config?.auth.verification ?? "none";
  const requestChallenge = useCallback(
    (channel?: OtpChannel) => startLoginChallenge(phone, country, channel),
    [phone, country],
  );
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // **الرقمُ نفسُه في التطبيق الآخر** (SPEC §21.6): كلمةُ المرور صحيحة، والخلفيةُ تعرض إضافةَ هذا الملفّ إلى الحساب نفسِه برمز
  const [offer, setOffer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);

  // **الرقمُ الذي جاء مع التنقّل** يُقرأ كلّما تغيّر — ولا نداءَ يتغيّر: الدخولُ هنا كما كان
  const handedPhone = (location.state as { phone?: string } | null)?.phone;
  useEffect(() => {
    if (handedPhone) setPhone(handedPhone);
  }, [handedPhone]);

  // **ومن جاء من «كن راكباً» في تطبيق الكبتن** (أمرُ المالك ٢٠٢٦-١١-٠٢): رقمُه ودولتُه معروفان، فيُكتبان له — وكلمةُ المرور وحدَها تبقى
  const [pending] = useState(pendingAddRole);
  const { setCountry, countries } = auth;
  // **ويُطبَّق مرّةً كالمتذكَّر** (عطبٌ مقيسٌ ٢٠٢٦-١١-٠٣): كان الأثرُ يعيد دولتَه كلَّما تغيّرت، **فمن ضغط «كن راكباً» لم يعد
  // يختار دولةً أخرى في شاشة الدخول أبداً** — المُختارُ يُفتح ويُضغط ولا يتغيّر شيء
  const pendingApplied = useRef(false);
  useEffect(() => {
    if (!pending || pendingApplied.current) return;
    if (country !== pending.country) {
      // **ودولةٌ لا تُختار هنا لا تُفرض** — وإلا دار الأثرُ على نفسه بلا نهاية
      if (countries.includes(pending.country as CountryCode)) setCountry(pending.country as CountryCode);
      else pendingApplied.current = true;
      return;
    }
    if (dialCode === null) return;
    pendingApplied.current = true;
    setPhone((held) => held || toNational(pending.phone, dialCode));
  }, [pending, country, countries, dialCode, setCountry]);

  // **الرقمُ المتذكَّر** (أمرُ المالك ٢٠٢٦-١١-٠٢، SPEC §60-ج): من خرج يجد رقمَه ودولتَه — وما جاء مع التنقّل أو من «كن راكباً»
  // يسبقه. **ويُطبَّق مرّةً**: من غيّر الدولةَ بعده لا تُعاد عليه
  const [remembered, setRemembered] = useState(() => (handedPhone || pendingAddRole() ? null : rememberedLogin()));
  const rememberedApplied = useRef(false);
  useEffect(() => {
    if (!remembered || rememberedApplied.current) return;
    if (country !== remembered.country) {
      if (countries.includes(remembered.country)) setCountry(remembered.country);
      else rememberedApplied.current = true;
      return;
    }
    if (dialCode === null) return;
    rememberedApplied.current = true;
    setPhone((held) => held || toNational(remembered.phone, dialCode));
  }, [remembered, country, countries, dialCode, setCountry]);

  function anotherAccount() {
    setFailure(null);
    void signInAsAnother().then(() => {
      setRemembered(null);
      setPhone("");
      setStep("phone");
    });
  }

  const complete = looksComplete(phone, nationalLength);
  const short =
    touched && phone.length > 0 && !complete && dialCode !== null
      ? tr("الرقم ناقص — {0} أرقام بعد +{1}.", { 0: nationalLength, 1: dialCode })
      : null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!complete || busy) {
      setTouched(true);
      return;
    }
    setFailure(null);
    // **بلا مُحقِّقٍ لا دخول** — الخلفيّةُ ترفض أيضاً (`VerificationUnavailable`)، والسببُ يُقال قبل أن يُضغط شيء
    if (dialCode === null || verification === "none") {
      setFailure({ field: null, message: tr("الدخولُ برمز التحقق غير متاح الآن — حاول بعد قليل أو تواصل مع الدعم.") });
      return;
    }
    setStep("verify");
  }

  async function signInWithCode(verificationToken: string) {
    setBusy(true);
    setFailure(null);
    try {
      const response = await loginWithCode(phone, verificationToken, country);
      // **جوابان لا جواب**: حسابُ طاقمٍ يحمل عاملاً ثانياً يعود بلا توكن (12-د) — ويُقال له ذلك صراحةً
      if (response.totp_required || !response.user || !response.tokens) {
        setFailure({ field: null, message: tr("هذا الحساب يحتاج تحقّقاً ثنائياً — وهو لحسابات لوحة الإدارة، فادخل من اللوحة.") });
        return;
      }
      clearAddRole(); // **دخولٌ تمّ بلا إضافة** — حسابٌ يملك الدورَ سلفاً، فلا نيّةَ تبقى معلّقةً لجلسةٍ تالية
      signIn({ user: response.user, tokens: response.tokens });
      navigate("/", { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "role_can_be_added" && typeof caught.extra.enroll_token === "string") {
        // **ومن ضغط «كن راكباً» قال نيّتَه سلفاً**: لا عرضَ ثانٍ — يُضاف الملفّ بالرمز الذي أصدرته كلمةُ المرور نفسُها
        if (pending) {
          await addProfile(caught.extra.enroll_token);
          return;
        }
        setOffer(caught.extra.enroll_token);
        return;
      }
      if (caught instanceof ApiError) {
        // **رمزٌ مرفوضٌ يبقى في خطوة الرمز**؛ وما عداه (لا حساب، موقوف) يعود إلى الرقم ويُقال تحته
        const codeError = caught.code === "invalid_otp" || caught.code === "rate_limited" || caught.field("field") === "verification_token";
        if (!codeError) setStep("phone");
        setFailure({
          field: codeError ? null : caught.field("field") === "phone" ? "phone" : null,
          message: caught.message,
          retryAfter: caught.status === 429 ? caught.retryAfter : undefined,
        });
      } else {
        setFailure({ field: null, message: tr("تعذّر الدخول — أعد المحاولة") });
      }
    } finally {
      setBusy(false);
    }
  }


  async function addProfile(token: string | null = offer) {
    if (!token) return;
    setBusy(true);
    setFailure(null);
    try {
      const added = await enrollRole(token);
      clearAddRole();
      signIn({ user: added.user, tokens: added.tokens });
      navigate("/", { replace: true });
    } catch (caught) {
      setOffer(null);
      setFailure({ field: null, message: caught instanceof ApiError ? caught.message : tr("تعذّرت إضافة الملف — أعد المحاولة") });
    } finally {
      setBusy(false);
    }
  }

  if (step === "verify") {
    return (
      <>
        <VerifyCode
          phone={phone}
          dialCode={dialCode}
          method={verification}
          otpLength={entry?.otp_length ?? null}
          requestChallenge={requestChallenge}
          onProven={(token) => void signInWithCode(token)}
          onBack={() => setStep("phone")}
          onLeave={() => setStep("phone")}
          step={2}
          total={2}
          submitLabel={tr("دخول")}
          outerError={failure?.field === null ? failure.message : null}
          outerRetryAfter={failure?.field === null ? failure.retryAfter ?? null : null}
          busy={busy}
        />
        {offer ? (
          <div className="t2-auth-banner t2-auth-banner--info" role="status">
            <Icon name="info" />
            <span>{tr("رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.")}</span>
            <button type="button" className="t2-tlink accent" onClick={() => void addProfile()} disabled={busy}>
              {tr("أضف ملفّ الراكب إلى حسابي")}
            </button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <AuthPage>
      {/* **الرجوعُ إلى الترحيب** (R02 ← R01) — شاشةُ دخولٍ لا تاريخَ قبلها في التطبيق، فيُطلب الترحيبُ ولا يُرجَع في التاريخ */}
      <AuthTop onBack={reopenWelcome} />
      {/* **كالصورة المرجعيّة** (الأمرُ الثالثَ عشر): «رقم الهاتف» وسطرُه، والحقلُ يقول تسميتَه */}
      <AuthTitle title={tr("رقم الهاتف")} sub={tr("أدخل رقم هاتفك لتسجيل الدخول")} />

      <form onSubmit={submit} className="t2-auth-form" noValidate>
        {/* **سوقان أو أكثر ⇒ يُختار السوق** — زرّان لا قائمة: سوقان اثنان، والقائمةُ تخفي أحدَهما خلف ضغطة */}

        <AuthBlock
          inside
          label={tr("رقم الهاتف")}
          htmlFor="phone"
          error={
            dialCode === null
              ? tr("مفتاحُ هذه الدولة غير متاح الآن — اختر دولةً أخرى أو أعد المحاولة.")
              : short ?? (failure?.field === "phone" ? failure.message : null)
          }
        >
          <AuthPhone
            id="phone"
            country={pick.trigger}
            name="phone"
            dial={dialCode}
            value={phone}
            maxLength={nationalLength}
            disabled={busy || dialCode === null}
            invalid={Boolean(short) || failure?.field === "phone"}
            onBlur={() => setTouched(true)}
            onChange={(event) => (dialCode === null ? undefined : setPhone(toNational(event.target.value, dialCode)))}
          />
          {pick.sheet}
        </AuthBlock>

        {pending && !offer ? (
          <div className="t2-auth-banner t2-auth-banner--info" role="status">
            <Icon name="info" />
            <span>{pending.reason === "registered" ? tr("هذا الرقمُ مسجّلٌ لديك في Taxo. ادخل برمزٍ يصل رقمك.") : tr("لك حسابٌ بهذا الرقم في تطبيق TAXO Driver. ادخل برمزٍ يصل رقمك لتضيف ملفّ الراكب إلى حسابك نفسِه.")}</span>
          </div>
        ) : null}

        {offer ? (
          <div className="t2-auth-banner t2-auth-banner--info" role="status">
            <Icon name="info" />
            <span>{tr("رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.")}</span>
            <button type="button" className="t2-tlink accent" onClick={() => void addProfile()} disabled={busy}>
              {tr("أضف ملفّ الراكب إلى حسابي")}
            </button>
          </div>
        ) : null}

        {failure && failure.field === null ? (
          <div className="t2-auth-banner" role="alert">
            <Icon name="error" />
            <span>{failure.message}</span>
          </div>
        ) : null}

        <div className="t2-auth-push" />

        <div className="t2-auth-actions">
          <button type="submit" className="t2-button primary" disabled={busy || dialCode === null || !complete}>
            {busy ? tr("لحظة…") : tr("أرسل رمز الدخول")}
          </button>

          {/* **ثلاثةٌ مجتمعة**: جهازٌ أصليّ · بصمةٌ متاحة · **ورمزٌ محفوظٌ فعلاً** (`armed`) */}
          {biometry?.available && biometry.armed ? (
            <>
              <AuthOr />
              <button
                type="button"
                className="t2-button secondary"
                disabled={bioBusy}
                onClick={() => {
                  setFailure(null);
                  setBioBusy(true);
                  void signInWithBiometry()
                    .catch((caught: unknown) =>
                      setFailure({ field: null, message: caught instanceof Error ? caught.message : tr("تعذّر الدخول بالبصمة") }),
                    )
                    .finally(() => setBioBusy(false));
                }}
              >
                <Icon name="fingerprint" />
                <span>{tr("الدخول بـ")}{biometryLabel(biometry.kind)}</span>
              </button>
            </>
          ) : null}

          {/* **«الدخول بحساب آخر»** (SPEC §60-ج) — يُبطل بيانَ البصمة على الخادم ويمحو الرقمَ المتذكَّر، فلا يُرسم بلا ما يمحوه */}
          {remembered || biometry?.armed ? (
            <button type="button" className="t2-auth-link t2-auth-another" disabled={busy || bioBusy} onClick={anotherAccount}>
              {tr("الدخول بحساب آخر")}
            </button>
          ) : null}
        </div>
      </form>

      <p className="t2-auth-foot">
        {tr("جديد على TAXO؟")}{" "}<Link to="/register">{tr("أنشئ حساباً")}</Link>
      </p>
    </AuthPage>
  );
}
