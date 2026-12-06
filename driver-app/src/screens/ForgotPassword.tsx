/** استعادة كلمة المرور — SPEC القسم 12/1 (وكما في 11/1)، **بلغة TAXO 2.0**: لا لوحةَ لها عند الكبتن، فرُسمت بلغة R03 · R04
 * (رجوعٌ دائريٌّ ومسارُ خطوات، وعنوانٌ وسطرُه، وحقولُ C01) **بخطواتها الثلاث كما كانت**: «استعادة كلمة المرور» ← «أدخل رمز
 * التحقق» ← «كلمة مرور جديدة».
 *
 * **ولا جلسةَ تُفتح بمجرد الإثبات**: الإثبات وحده لا يفتح شيئاً، والتوكن يُصدر بعد أن تُكتب الكلمة الجديدة فعلاً — ولذلك
 * يُحمل الإثبات في الحالة حتى الخطوة الأخيرة ويُرسل معها في طلبٍ واحد (`POST /auth/password-reset`). ولو انقطع الطلب بعد
 * الإثبات لم يبق للمهاجم شيء.
 *
 * **والتحقق مطلوبٌ هنا دائماً** ولا يعفيه `otp_verification_enabled`: عفوُه يجعل إطفاء المفتاح طريقاً للاستيلاء على أي حساب
 * بمعرفة رقمه (SPEC القسم 4) — فبلا مُحقِّقٍ مُهيأ لا استعادةَ أصلاً، وتُقال الحقيقةُ بدل رمزٍ لمُحقِّقٍ لا وجود له.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { resetPassword, startPasswordResetChallenge } from "@/api/endpoints";
import type { OtpChannel } from "@/api/types";
import { VerifyCode } from "@/components/t2/VerifyCode";
import { forgetDeviceSecret, setBiometricPreferred } from "@/lib/biometric";
import { useCountryPick } from "@/components/t2/CountryPick";
import { useAuthCountry, useConfig, usePhoneCountry } from "@/lib/config";
import { confirmError, passwordConditions, passwordError } from "@/lib/password";
import { looksComplete, toE164, toNational } from "@/lib/phone";
import { useSession } from "@/lib/session";
import {
  AuthBlock,
  AuthConditions,
  AuthInput,
  AuthPage,
  AuthPhone,
  AuthSecret,
  AuthTitle,
  AuthTop,
  Icon,
} from "@/taxo2";

import "@/components/t2/captain-auth.css"; import { tr } from "@/lib/i18n";

type Step = "phone" | "verify" | "password";
type Failure = { field: "phone" | "password" | null; message: string };

export function ForgotPasswordScreen() {
  const navigate = useNavigate();
  const { config } = useConfig();
  const { signIn } = useSession();
  // **منتقي الدولة في الثلاث لا في التسجيل وحدَه** (البند ١٠): من يحمل رقماً
  // ليبياً كان يرى مفتاحَ الأردن فيُرفض رقمُه بلا أن يفهم لماذا
  const auth = useAuthCountry("login");
  const { country } = auth;
  // **مُختارُ الدولة في حقل الهاتف** (SPEC §٧٤-أ/٤)
  const pick = useCountryPick(auth, "login");
  const { dialCode, nationalLength } = usePhoneCountry(country);

  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const page = useRef<HTMLDivElement>(null);

  // المُحقِّقُ وطولُ رمزه يتبعان الدولةَ المختارة لا الافتراضية (12-هـ)
  const entry = config?.countries.find((item) => item.country_code === country);
  const method = entry?.verification ?? config?.auth.verification ?? "none";
  const otpLength = entry?.otp_length ?? config?.auth.otp_length ?? null;

  // **ولا رقمَ بلا مفتاحٍ منشور** (`usePhoneCountry`): بمفتاحٍ فارغٍ يُبنى
  // رقمٌ بلا دولة، وبمفتاح سوقٍ آخرَ يُبنى رقمُ إنسانٍ آخر — فيُقال إن الرمز
  // أُرسل ولا يصل أحداً. والفراغُ هنا يُعطّل الإرسالَ ويُقال سببُه
  const e164 = dialCode === null ? "" : toE164(phone, dialCode);
  // القناةُ تُمرَّر لا تُهمَل — انظر `Register.tsx`
  const requestChallenge = useCallback(
    (channel?: OtpChannel) => startPasswordResetChallenge(e164, country, channel, email),
    [e164, country],
  );

  const complete = looksComplete(phone, nationalLength);
  const short =
    touched && phone.length > 0 && !complete && dialCode !== null
      ? tr("الرقم ناقص — {0} أرقام بعد +{1}.", { 0: nationalLength, 1: dialCode })
      : null;

  // الخطوةُ الجديدةُ تُفتح من أعلاها لا من حيث توقّف التمرير
  useEffect(() => {
    if (page.current) page.current.scrollTop = 0;
  }, [step]);

  function toVerification(event: FormEvent) {
    event.preventDefault();
    if (!complete) {
      setTouched(true);
      return;
    }
    setFailure(null);
    setStep("verify");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !password || !confirmation) return;
    if (password !== confirmation) {
      // **سببُه تحت حقله** (`confirmError`) ظاهرٌ منذ الكتابة — فيُنقل إليه التركيزُ ولا يُرسل شيء
      document.getElementById("confirm-password")?.focus();
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const response = await resetPassword({
        phone: e164,
        country_code: country,
        verification_token: proof ?? "",
        new_password: password,
      });
      // **استعادةُ كلمة المرور تمحو بيانَ البصمة والتفضيلَ معاً** (أمرُ المالك ٢٠٢٦-١١-٠٢) — والخلفيةُ أبطلت البيانَ وكلَّ الجلسات
      // (`set_password` ⇒ `revoke_all_for_user`، مقيس)؛ **ويُمحى هنا صراحةً** فلا يبقى زرٌّ يفشل، ومن أرادها بعدُ أشعلها من
      // الإعدادات بإصبعه
      await forgetDeviceSecret();
      setBiometricPreferred(false);
      signIn(response);
    } catch (caught) {
      if (caught instanceof ApiError) {
        const field = caught.field("field");
        if (caught.status === 401) {
          // إثباتٌ استُهلك لا يُعاد استعماله — يعود المستخدم لبدايةٍ نظيفة، والسببُ معه
          setFailure({ field: field === "phone" ? "phone" : null, message: caught.message });
          setProof(null);
          setStep("phone");
        } else {
          const at = field === "new_password" || field === "password" ? "password" : null;
          setFailure({ field: at, message: caught.message });
          if (at) document.getElementById("new-password")?.focus();
        }
      } else {
        setFailure({ field: null, message: tr("تعذّر تغيير كلمة المرور — أعد المحاولة") });
      }
    } finally {
      setBusy(false);
    }
  }

  const banner =
    failure && failure.field === null ? (
      <div className="t2-auth-banner" role="alert">
        <Icon name="error" />
        <span>{failure.message}</span>
      </div>
    ) : null;

  if (step === "verify") {
    return (
      <div ref={page} className="cap-auth scr">
        <AuthPage>
          <VerifyCode
            top={<AuthTop onBack={() => setStep("phone")} step={2} total={3} />}
            phone={e164}
            method={method}
            otpLength={otpLength}
            requestChallenge={requestChallenge}
            onProven={(token) => {
              setProof(token);
              setStep("password");
            }}
            onBack={() => setStep("phone")}
            note={tr("هذا إثبات ملكية الرقم لا دخولاً.")}
          />
        </AuthPage>
      </div>
    );
  }

  if (step === "password") {
    return (
      <div ref={page} className="cap-auth scr">
        <AuthPage>
          <AuthTop onBack={() => setStep("verify")} step={3} total={3} />
          <AuthTitle step title={tr("كلمة مرور جديدة")} sub={tr("بعد الحفظ تُبطل كل الجلسات الأخرى على أجهزتك.")} />

          <form onSubmit={save} className="t2-auth-form" noValidate>
            <AuthBlock
              label={tr("كلمة المرور")}
              htmlFor="new-password"
              error={passwordError(password) ?? (failure?.field === "password" ? failure.message : null)}
            >
              <AuthSecret
                id="new-password"
                name="new-password"
                autoComplete="new-password"
                value={password}
                invalid={Boolean(passwordError(password)) || failure?.field === "password"}
                onChange={(event) => setPassword(event.target.value)}
              />
              <AuthConditions items={passwordConditions(password)} />
            </AuthBlock>

            <AuthBlock
              label={tr("تأكيد كلمة المرور")}
              htmlFor="confirm-password"
              error={confirmError(password, confirmation)}
            >
              <AuthSecret
                id="confirm-password"
                name="confirm-password"
                autoComplete="new-password"
                value={confirmation}
                invalid={Boolean(confirmError(password, confirmation))}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </AuthBlock>

            {banner}

            <div className="t2-auth-push" />
            <div className="t2-auth-actions">
              <button type="submit" className="t2-button primary" disabled={busy || !password || !confirmation}>
                {busy ? tr("لحظة…") : tr("حفظ كلمة المرور")}
              </button>
            </div>
          </form>
        </AuthPage>
      </div>
    );
  }

  return (
    <div ref={page} className="cap-auth scr">
      <AuthPage>
        <AuthTop
          onBack={() => navigate("/login")}
          step={method === "none" ? undefined : 1}
          total={method === "none" ? undefined : 3}
        />
        <AuthTitle
          step
          title={tr("استعادة كلمة المرور")}
          sub={tr("سنرسل رمز تحقق إلى رقمك المسجّل — هذا إثبات ملكية الرقم لا دخولاً.")}
        />

        {/* **التحقق مطلوبٌ هنا دائماً** — بلا مُحقِّقٍ مُهيأ تُقال الحقيقة بدل أن يكتب الكبتن رمزاً لمُحقِّقٍ لا وجود له ثم يرتدّ بـ503 */}
        {method === "none" ? (
          <div className="t2-auth-banner" role="alert">
            <Icon name="error" />
            <span>{tr("استعادة كلمة المرور غير متاحة حالياً — لا مُحقِّق مُهيأ. راجع الدعم.")}</span>
          </div>
        ) : (
          <form onSubmit={toVerification} className="t2-auth-form" noValidate>

            <AuthBlock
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
                type="tel"
                inputMode="numeric"
                dial={dialCode}
                value={phone}
                maxLength={nationalLength}
                valid={complete}
                disabled={dialCode === null}
                invalid={Boolean(short) || failure?.field === "phone"}
                onBlur={() => setTouched(true)}
                onChange={(event) =>
                  dialCode === null ? undefined : setPhone(toNational(event.target.value, dialCode))
                }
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

            {banner}

            <div className="t2-auth-push" />
            <div className="t2-auth-actions">
              <button type="submit" className="t2-button primary" disabled={!complete}>
                {tr("إرسال الرمز")}
              </button>
            </div>
          </form>
        )}
      </AuthPage>
    </div>
  );
}
