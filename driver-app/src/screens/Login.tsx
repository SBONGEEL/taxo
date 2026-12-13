/** الدخول — **C01 «جاهز للطريق؟»** بلغة TAXO 2.0 (Claude Design «TAXO 2.0 - Captain»)، **بالرقم والرمز وحدَهما**.
 *
 * **لا كلمةَ مرور منذ التاسع/A** (أمرُ المالك ٢٠٢٦-١٢-٠٩، SPEC §١٥٤، ويُسقط «الدخولُ كلمةُ مرورٍ دائماً» من §11/1 و§٦١-أ):
 * الرقمُ ⇐ «أرسل الرمز» ⇐ `VerifyCode` (القناةُ وارتدادُها وعدّادُ الستّين ثانية) ⇐ `POST /auth/login/otp`. والبصمةُ باقيةٌ طريقاً ثانياً.
 *
 * **والمنطقُ حول الكلمة كما كان حرفاً**: الرقمُ بصيغة E.164 والدولةِ صراحةً، **ولا دخولَ برقمٍ بُني بمفتاحٍ غيرِ منشور**،
 * وجوابُ «عاملٍ ثانٍ» يُقال لصاحبه ولا تُفتح به جلسة، والبصمةُ بشروطها الثلاثة، ومنتقي الدولة حيث سوقان. **وما تغيّر طبقةُ
 * العرض**: الـX الكبير وعلامةُ TAXO بشارة «كبتن»، **والسببُ تحت حقله** (§٦٢/٢٠) — خطأٌ يسمّي حقلاً يُكتب تحته ويُنقل إليه
 * التركيز، وما لا حقلَ له (حسابٌ موقوف، شبكة) سطرٌ فوق الزرّ.
 *
 * **وما في اللوحة ولم يُبنَ كما هو — بعلّته:**
 * - **«سجّل وابدأ خلال 24 ساعة»** تحت «كبتن جديد؟»: لا شيءَ في التطبيق يَعِد بالبدء خلال مدّة — المراجعةُ «عادةً خلال 24 ساعة»
 *   (`PendingT2`) ثمّ فحصُ المركبة والاشتراك — فالسطرُ يقول خطواتِ التسجيل كما يقولها الترحيب («بياناتك، ثم مركبتك ووثائقك»).
 * - **زرُّ الرجوع** ليس في اللوحة: الدخولُ يعود إلى الترحيب (R02 ← R01 في الراكب) — فيقع في سطر العلامة بلغة رأس C02.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import type { CountryCode, LoginResponse, OtpChannel } from "@/api/types";
import { clearAddRole, pendingAddRole } from "@/lib/add-role";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { enrollRole, loginWithCode, startLoginChallenge } from "@/api/endpoints";
import { VerifyCode } from "@/components/t2/VerifyCode";
import { reopenWelcome } from "@/components/welcome/gate";
import { biometryLabel } from "@/lib/biometric";
import { useCountryPick } from "@/components/t2/CountryPick";
import { useAuthCountry, useConfig, usePhoneCountry } from "@/lib/config";
import { looksComplete, toE164, toNational } from "@/lib/phone";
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
  Wordmark,
} from "@/taxo2";

import "@/components/t2/captain-auth.css"; import { tr } from "@/lib/i18n";

/** `retryAfter`: **قفلُ التحقّق بالثواني** (١٣/١٢) — يُعرض عدّاً حيّاً في خطوة الرمز */
type Failure = { field: "phone" | null; message: string; retryAfter?: number };

export function LoginScreen() {
  const navigate = useNavigate();
  const { signIn, biometry, signInWithBiometry, signInAsAnother } = useSession();
  // **منتقي الدولة في الثلاث لا في التسجيل وحدَه** (البند ١٠): من يحمل رقماً
  // ليبياً كان يرى مفتاحَ الأردن فيُرفض رقمُه بلا أن يفهم لماذا
  const auth = useAuthCountry("login");
  const { country } = auth;
  // **مُختارُ الدولة في حقل الهاتف** (SPEC §٧٤-أ/٤)
  const pick = useCountryPick(auth, "login");
  const { dialCode, nationalLength } = usePhoneCountry(country);

  // **من جاء من «كن سائقاً» في تطبيق الراكب** (أمرُ المالك ٢٠٢٦-١١-٠٢): رقمُه ودولتُه معروفان، فيُكتبان له — وكلمةُ المرور وحدَها تبقى
  const [pending] = useState(pendingAddRole);
  const [phone, setPhone] = useState("");
  const { setCountry, countries } = auth;
  // **ويُطبَّق مرّةً كالمتذكَّر** (عطبٌ مقيسٌ ٢٠٢٦-١١-٠٣): كان الأثرُ يعيد دولتَه كلَّما تغيّرت، **فمن ضغط «كن سائقاً» لم يعد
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
  // **خطوتان**: الرقمُ ثمّ الرمز — كالتسجيل حرفاً (`VerifyCode`)
  const [step, setStep] = useState<"phone" | "verify">("phone");
  const { config } = useConfig();
  const entry = config?.countries.find((item) => item.country_code === country);
  const method = entry?.verification ?? config?.auth.verification ?? "none";
  const otpLength = entry?.otp_length ?? config?.auth.otp_length ?? null;
  const e164 = dialCode === null ? "" : toE164(phone, dialCode);
  const requestChallenge = useCallback(
    (channel?: OtpChannel) => startLoginChallenge(e164, country, channel),
    [e164, country],
  );
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // **الرقمُ نفسُه في التطبيق الآخر** (SPEC §21.6): كلمةُ المرور صحيحة، والخلفيةُ تعرض إضافةَ هذا الملفّ إلى الحساب نفسِه برمز
  const [offer, setOffer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);

  // **الرقمُ المتذكَّر** (أمرُ المالك ٢٠٢٦-١١-٠٢، SPEC §60-ج): من خرج يجد رقمَه ودولتَه — ومن جاء من «كن سائقاً» يسبقه.
  // **ويُطبَّق مرّةً**: من غيّر الدولةَ بعده لا تُعاد عليه
  const [remembered, setRemembered] = useState(() => (pending ? null : rememberedLogin()));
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

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !complete) {
      setTouched(true);
      return;
    }
    setFailure(null);
    // **بلا مُحقِّقٍ لا دخول** — الخلفيّةُ ترفض أيضاً (`VerificationUnavailable`)، والسببُ يُقال هنا قبل أن يُضغط شيء
    if (dialCode === null || method === "none") {
      setFailure({ field: null, message: tr("الدخولُ برمز التحقق غير متاح الآن — حاول بعد قليل أو تواصل مع الدعم.") });
      return;
    }
    setStep("verify");
  }

  async function signInWithCode(verificationToken: string) {
    setBusy(true);
    setFailure(null);
    try {
      // يُرسل E.164 ومعه الدولة صراحةً: لا استنتاجَ ولا التباس
      const response: LoginResponse = await loginWithCode(e164, verificationToken, country);
      // **جوابان لا جواب**: حسابٌ يحمل عاملاً ثانياً يعود بلا توكن (12-د).
      // ولا يُسجَّل عاملٌ إلا لحسابات اللوحة (`SecuritySelfUser`)، فهذا الجواب
      // هنا يعني حساب طاقمٍ يحاول الدخول من تطبيقٍ ليس له — ويُقال له ذلك
      // صراحةً بدل أن يُحفظ توكنٌ غائبٌ فتُفتح جلسةٌ فارغة
      if (response.totp_required || !response.user || !response.tokens) {
        setFailure({
          field: null,
          message: tr("هذا الحساب يحتاج تحقّقاً ثنائياً — وهو لحسابات لوحة الإدارة، فادخل من اللوحة."),
        });
        return;
      }
      clearAddRole(); // **دخولٌ تمّ بلا إضافة** — حسابٌ يملك الدورَ سلفاً، فلا نيّةَ تبقى معلّقةً لجلسةٍ تالية
      signIn({ user: response.user, tokens: response.tokens });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "role_can_be_added" && typeof caught.extra.enroll_token === "string") {
        // **ومن ضغط «كن سائقاً» قال نيّتَه سلفاً**: لا عرضَ ثانٍ — يُضاف الملفّ بالرمز الذي أصدرته كلمةُ المرور نفسُها
        if (pending) {
          await addProfile(caught.extra.enroll_token);
          return;
        }
        setOffer(caught.extra.enroll_token);
        return;
      }
      if (caught instanceof ApiError) {
        // **رمزٌ مرفوضٌ يبقى في خطوة الرمز** ويُقال فوق الخانات؛ وما عداه (لا حساب، موقوف) يعود إلى الرقم ويُقال تحته
        const codeError = caught.code === "invalid_otp" || caught.code === "rate_limited" || caught.field("field") === "verification_token";
        if (!codeError) setStep("phone");
        setFailure({
          field: codeError ? null : caught.field("field") === "phone" ? "phone" : null,
          message: caught.message,
          retryAfter: caught.status === 429 ? caught.retryAfter : undefined,
        });
      } else {
        setFailure({ field: null, message: tr("تعذّر تسجيل الدخول — أعد المحاولة") });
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
    } catch (caught) {
      setOffer(null);
      setFailure({ field: null, message: caught instanceof ApiError ? caught.message : tr("تعذّرت إضافة الملف — أعد المحاولة") });
    } finally {
      setBusy(false);
    }
  }

  if (step === "verify") {
    return (
      <div className="cap-auth cap-login scr">
        <AuthPage>
          <VerifyCode
            top={
              <div className="cap-brand">
                <button type="button" className="t2-auth-back" onClick={() => setStep("phone")} aria-label={tr("رجوع")}>
                  <Icon name="arrow_forward" />
                </button>
                <Wordmark size={26} />
                <span className="cap-pill">{tr("كابتن")}</span>
              </div>
            }
            phone={e164}
            method={method}
            otpLength={otpLength}
            requestChallenge={requestChallenge}
            onProven={(token) => void signInWithCode(token)}
            onBack={() => setStep("phone")}
            note={tr("رمزٌ لمرّةٍ واحدة — وتبقى داخلاً حتى تخرج بنفسك.")}
            outerError={failure?.field === null ? failure.message : null}
            outerRetryAfter={failure?.field === null ? failure.retryAfter ?? null : null}
            busy={busy}
          />
          {offer ? (
            <div className="t2-auth-banner t2-auth-banner--info" role="status">
              <Icon name="info" />
              <span>{tr("رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.")}</span>
              <button type="button" className="t2-tlink accent" onClick={() => void addProfile()} disabled={busy}>
                {tr("أضف ملفّ الكابتن إلى حسابي")}
              </button>
            </div>
          ) : null}
        </AuthPage>
      </div>
    );
  }

  return (
    <div className="cap-auth cap-login scr">
      <AuthPage>
        {/* **الـX الكبير خلف العنوان** — زينةٌ لا تُقرأ، **وجمرُه ينتهي قبل أوّل سطرٍ يُقرأ** (`captain-auth.css`) */}
        <div className="cap-x" aria-hidden="true">
          <div className="cap-x-cut">
            <span className="cap-x-ember" />
          </div>
          <span className="cap-x-paper" />
        </div>

        {/* **الرجوعُ إلى الترحيب** — شاشةُ دخولٍ لا تاريخَ قبلها في التطبيق، فيُطلب الترحيبُ ولا يُرجَع في التاريخ.
            **وكالصورة المرجعيّة** (الأمرُ الثالثَ عشر): شيفرونٌ وعنوانٌ وسطر، والحقلُ يقول تسميتَه */}
        <AuthTop onBack={() => reopenWelcome()} />

        <AuthTitle title={tr("رقم الهاتف")} sub={tr("أدخل رقم هاتفك لتسجيل الدخول")} />

        <form onSubmit={submit} className="t2-auth-form" noValidate>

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
            {/* **البادئةُ من `GET /config`** والرقمُ الوطنيُّ وحده يُكتب — والصفرُ البادئ يُحذف فور كتابته */}
            <AuthPhone
              id="phone"
              country={pick.trigger}
              name="phone"
              type="tel"
              inputMode="numeric"
              dial={dialCode}
              value={phone}
              maxLength={nationalLength}
              disabled={dialCode === null}
              invalid={Boolean(short) || failure?.field === "phone"}
              onBlur={() => setTouched(true)}
              onChange={(event) =>
                dialCode === null ? undefined : setPhone(toNational(event.target.value, dialCode))
              }
            />
            {pick.sheet}
          </AuthBlock>

          {pending && !offer ? (
            <div className="t2-auth-banner t2-auth-banner--info" role="status">
              <Icon name="info" />
              <span>{pending.reason === "registered" ? tr("هذا الرقمُ مسجّلٌ لديك في تطبيق الكابتن. ادخل برمزٍ يصل رقمك.") : tr("لك حسابٌ بهذا الرقم في تطبيق Taxo. ادخل برمزٍ يصل رقمك لتضيف ملفّ الكابتن إلى حسابك نفسِه.")}</span>
            </div>
          ) : null}

          {offer ? (
            <div className="t2-auth-banner t2-auth-banner--info" role="status">
              <Icon name="info" />
              <span>{tr("رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.")}</span>
              <button type="button" className="t2-tlink accent" onClick={() => void addProfile()} disabled={busy}>
                {tr("أضف ملفّ الكابتن إلى حسابي")}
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
            <button type="submit" className="t2-button primary" disabled={busy || !complete}>
              {busy ? tr("لحظة…") : tr("أرسل رمز الدخول")}
            </button>

            {/* **الزرُّ لا يُرسم إلا بثلاثة مجتمعة** (قرارُ المالك): جهازٌ أصليّ ·
                بصمةٌ متاحةٌ ومسجَّلة · **ورمزٌ محفوظٌ فعلاً**. و`armed` هو الثالث —
                فمن خرج مُحي رمزُه ويبقى تفضيلُه، **وزرٌّ يُرسم على التفضيل وحدَه
                زرٌّ يفشل عند الضغط**. وفي المتصفّح `available` كاذبةٌ دائماً بلا
                نداءِ ملحقٍ أصلاً. */}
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
                      .catch((caught: unknown) => {
                        // **يُقال ما وقع لا «تعذّر الدخول»**: بصمةٌ مرفوضةٌ غيرُ
                        // جلسةٍ منتهية، والثاني يعني «ادخل برمز» والأول «أعد إصبعك»
                        setFailure({
                          field: null,
                          message: caught instanceof Error ? caught.message : tr("تعذّر الدخول بالبصمة"),
                        });
                      })
                      .finally(() => setBioBusy(false));
                  }}
                >
                  <Icon name="fingerprint" />
                  <span>{bioBusy ? tr("لحظة…") : tr("الدخول بـ{0}", { 0: biometryLabel(biometry.kind) })}</span>
                </button>
              </>
            ) : null}

            {/* **«الدخول بحساب آخر»** (SPEC §60-ج) — يُبطل بيانَ البصمة على الخادم ويمحو الرقمَ المتذكَّر، فلا يُرسم بلا ما يمحوه */}
            {remembered || biometry?.armed ? (
              <button type="button" className="t2-auth-link t2-auth-another" disabled={busy || bioBusy} onClick={anotherAccount}>
                {tr("الدخول بحساب آخر")}
              </button>
            ) : null}

            <button type="button" className="cap-join" onClick={() => navigate("/register")}>
              <Icon name="person_add" className="cap-join-icon" />
              <span className="cap-join-main">
                <span className="cap-join-title">{tr("كابتن جديد؟")}</span>
                <span className="cap-join-sub">{tr("سجّل بياناتك، ثم مركبتك ووثائقك.")}</span>
              </span>
              <Icon name="arrow_back" className="cap-join-go" />
            </button>
          </div>
        </form>
      </AuthPage>
    </div>
  );
}
