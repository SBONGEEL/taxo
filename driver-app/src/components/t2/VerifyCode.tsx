/** خطوةُ الرمز — **R04 «أدخل رمز التحقق»** بلغة TAXO 2.0، **ومنطقُ `PhoneVerification` نفسُه حرفاً** (SPEC القسم 12/1 و15/أ).
 *
 * **الواجهة لا تفترض المُحقِّق**: تقرؤه الشاشةُ من صفِّ دولة الحساب في `/config` وتسلّمه هنا — Firebase يرسل من جهاز الكبتن
 * ويُسلَّم **رمزُ هويته**، وSMS/واتساب ترسلهما خلفيتُنا ويُسلَّم **الرمزُ نفسُه** كما كُتب. **ولا تعرف ترتيبَ المُحقِّقين ولا
 * تختار بينهم** — ذاك قرارُ `services/verification.py` وحده.
 *
 * **وفشلُ قناةٍ لا يترك صاحبَه عالقاً**: الخلفيةُ تردّ الخطأ ومعه `fallback_channel` فيُرسم زرُّ القناة التالية. **ولا ارتدادَ
 * صامت**: الرمزُ ربما وصل، وتبديلٌ لا يعلمه صاحبُه يجعله يكتب رمزاً من قناةٍ أخرى. **ولا جلسةَ هنا**: الإثباتُ يُسلَّم للشاشة
 * فترسله مع طلبها في طلبٍ واحد (التسجيلُ أو تغييرُ الكلمة — القسم 15/أ).
 *
 * **والرمزُ بالطول الذي ينشره المُحقِّق** (§٦١-أ — ستُّ خاناتٍ اليوم لا أربعٌ مرسومة)، **ولوحةُ المفاتيح لوحةُ النظام** فيبقى
 * الملءُ الآليُّ من الرسالة (`one-time-code`). **والرأسُ من الشاشة** (`top`): «إنشاء حساب كبتن» بخطواته في التسجيل، ورجوعٌ
 * بمسار خطواتٍ في الاستعادة.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { ApiError } from "@/api/client";
import type { ChallengeResponse, OtpChannel, VerificationMethod } from "@/api/types";
import { firebaseConfigOf, useConfig } from "@/lib/config";
import { startPhoneVerification, type PhoneChallenge } from "@/lib/firebase";
import { smsAutofillFor, useSmsConsent } from "@/lib/sms-consent";
import { AuthCode, AuthError, AuthKeypad, AuthTitle, Icon } from "@/taxo2"; import { tr } from "@/lib/i18n";

const RECAPTCHA_CONTAINER = "taxo-recaptcha";

/** القناةُ التي وصل فيها الرمزُ فعلاً (12-هـ) — **من الخلفية لا تُخمَّن**: من ينتظر رسالةً نصيةً وقد وصله واتساب يفتح تطبيقاً
 *  خطأً ثمّ يضغط «إعادة الإرسال» — وكلُّ إعادةٍ رسالةٌ مدفوعة. */
const CHANNEL_LABEL: Record<string, string> = {
  whatsapp_otp: tr("في واتساب"),
  sms_otp: tr("برسالة نصية"),
  // **ارتدادُ البريد** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٣): واتساب تعذّر فذهب رمزُ الرقم إلى البريد
  email_otp: tr("على بريدك الإلكتروني"),
};

const FALLBACK_LABEL: Record<string, string> = {
  whatsapp_otp: tr("أرسله في واتساب"),
  sms_otp: tr("أرسله برسالة نصية"),
};

/** «0:42» — بخاناتٍ لاتينية، **والدقائقُ تُحسب** فلا يُكتب «0:120» لمهلةٍ أطولَ من دقيقة. */
function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

interface Props {
  /** بصيغة E.164 جاهزةً — تبنيها الشاشةُ من بادئة `GET /config`، **وفارغةٌ حين لا مفتاحَ منشوراً**. */
  phone: string;
  method: VerificationMethod;
  otpLength: number | null;
  /** يبدأ التحدي عند قناةٍ نرسل منها — مسارُ الاستعادة غيرُ مسار التسجيل. */
  requestChallenge: (channel?: OtpChannel) => Promise<ChallengeResponse>;
  /** يسلّم **إثباتاً** جاهزاً للإرسال مع بقية الطلب. */
  onProven: (verificationToken: string) => void;
  /** «تعديل الرقم» — يرجع إلى الخطوة السابقة ويبقى في التدفّق. */
  onBack: () => void;
  /** الرأس — يرسمه المُنادي بلغة شاشته. */
  top: ReactNode;
  /** سطرُ السياق تحت الرمز — نصُّ الشاشة القائمة («التحقق من الرقم مرة واحدة عند التسجيل.»…). */
  note?: string;
  /** الزرُّ في آخرها. */
  submitLabel?: string;
  /** خطأُ الخطوة التالية (إنشاءُ الحساب) — يُعرض هنا لأنها هي التي تُرى. */
  outerError?: string | null;
  /** **قفلُ التحقّق بالثواني** (أمرُ المالك ١٣/١٢) — رموزٌ خاطئةٌ كثيرة: يُعرض العدُّ الحيّ («حاول بعد 04:59») بدل نصٍّ ثابت */
  outerRetryAfter?: number | null;
  /** الطلبُ الذي يحمل الإثباتَ جارٍ. */
  busy?: boolean;
}

export function VerifyCode({
  phone,
  method,
  otpLength,
  requestChallenge,
  onProven,
  onBack,
  top,
  note,
  submitLabel = tr("تحقق"),
  outerError,
  outerRetryAfter = null,
  busy = false,
}: Props) {
  const { config } = useConfig();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(true);
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // **القفلُ بعدٍّ حيّ** (أمرُ المالك ١٣/١٢): رفضٌ يحمل `retry_after` يُعرض «حاول بعد 04:59» يتناقص، ثمّ تعود «إعادة إرسال الرمز» وحدَها
  const [locked, setLocked] = useState<"long" | "short" | null>(null);
  const dismissedOuter = useRef<string | null>(null);
  const [channel, setChannel] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [fallback, setFallback] = useState<OtpChannel | null>(null);
  const challenge = useRef<PhoneChallenge | null>(null);

  const length = otpLength ?? 6;
  // **ملءُ الرمز من الرسالة القصيرة** (SPEC §١٠٣ B/23) — حين يصل برسالةٍ نصّيّة (منّا أو من Firebase) ومفتاحُ دولة الرقم مشتعل
  useSmsConsent(
    smsAutofillFor(phone, config?.countries) && !sending && (channel === "sms_otp" || method === "firebase"),
    length,
    setCode,
  );

  const send = useCallback(
    async (pick?: OtpChannel) => {
      setSending(true);
      setError(null);
      setFallback(null);
      try {
        if (method === "firebase") {
          const firebase = firebaseConfigOf(config?.providers.firebase_auth);
          if (!firebase) {
            // **جملةُ من يقرؤها لا جملةُ من يصلحها** (2026-08-14) — والسببُ الفنيُّ في `console` لمن يفتحه
            console.error("firebase config missing in GET /config providers");
            throw new Error(tr("التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل."));
          }
          challenge.current = await startPhoneVerification(firebase, phone, RECAPTCHA_CONTAINER);
          setCooldown(60);
          return;
        }
        const response = await requestChallenge(pick);
        // `sent=false` ليست خطأً: مُحقِّقٌ لا يحتاج تحدياً من عندنا
        setChannel(response.channel);
        setSentTo(response.sent_to ?? null);
        setCooldown(response.resend_after ?? 60);
      } catch (caught) {
        const wait = caught instanceof ApiError && caught.status === 429 ? Math.ceil(caught.retryAfter ?? 0) : 0;
        if (wait > 0) {
          setCooldown(wait);
          setLocked(wait > 60 ? "long" : "short");
          setError(null);
        } else {
          setError(caught instanceof ApiError || caught instanceof Error ? caught.message : tr("تعذّر إرسال رمز التحقق"));
        }
        // القناةُ التالية تأتي من الخلفية — وغيابُها يعني ألّا مخرجَ آخر، فلا يُرسم زرٌّ لا يعمل
        const next = caught instanceof ApiError ? caught.field("fallback_channel") : null;
        setFallback(next === "sms_otp" || next === "whatsapp_otp" ? next : null);
      } finally {
        setSending(false);
      }
    },
    [config, phone, method, requestChallenge],
  );

  useEffect(() => {
    void send();
    // مرةً واحدة عند فتح الخطوة؛ ما بعدها بـ«إعادة الإرسال»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // قفلُ التحقّق من الشاشة (رموزٌ خاطئةٌ كثيرة) يبدأ العدَّ نفسَه
  useEffect(() => {
    if (!outerRetryAfter || outerRetryAfter <= 0) return;
    setCooldown(Math.ceil(outerRetryAfter));
    setLocked(outerRetryAfter > 60 ? "long" : "short");
    dismissedOuter.current = null;
  }, [outerRetryAfter]);

  useEffect(() => {
    if (cooldown <= 0) {
      // **انتهى القفل**: يُزال نصُّه، ونصُّ الشاشة الثابتُ معه، فتبقى «إعادة إرسال الرمز» وحدَها
      if (locked) {
        setLocked(null);
        dismissedOuter.current = outerError ?? null;
      }
      return;
    }
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1_000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooldown]);

  // **يُرسل وحدَه حين يكتمل** (الأمرُ الثالثَ عشر: لا زرَّ تحت لوحة الأرقام في المرجع) — مرّةً لكلِّ رمزٍ مكتمل، فخطأٌ لا يعيد الإرسالَ نفسَه
  const autoSent = useRef("");
  useEffect(() => {
    if (code.length < length) autoSent.current = "";
    if (code.length === length && code !== autoSent.current && !sending && !checking && !busy) {
      autoSent.current = code;
      void submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, length, sending, checking, busy]);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (code.length < length || sending || checking || busy) return;
    setChecking(true);
    setError(null);
    try {
      if (method === "firebase") {
        if (!challenge.current) throw new Error(tr("أعد إرسال الرمز أولاً"));
        onProven(await challenge.current.confirm(code));
        return;
      }
      // مزوّد SMS/واتساب: الرمزُ نفسُه هو الإثبات، وتفحصه الخلفية
      onProven(code);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tr("رمز التحقق غير صحيح أو انتهت صلاحيته"));
    } finally {
      setChecking(false);
    }
  }

  const lockText =
    locked && cooldown > 0
      ? locked === "long"
        ? tr("محاولات كثيرة — حاول بعد {0}", { 0: clock(cooldown) })
        : tr("يمكنك طلب رمز جديد بعد {0}", { 0: clock(cooldown) })
      : null;
  const outer = outerError && outerError !== dismissedOuter.current && !lockText ? outerError : null;
  const shown = lockText ?? error ?? outer ?? null;

  return (
    <>
      {top}
      <AuthTitle
        step
        title={tr("رمز التحقق")}
        sub={
          <>
            {channel && CHANNEL_LABEL[channel]
              ? tr("أرسلنا رمزاً {0} من {1} أرقام إلى ", { 0: CHANNEL_LABEL[channel], 1: length })
              : tr("أرسلنا رمزاً من {0} أرقام إلى ", { 0: length })}
            <strong dir="ltr">{channel === "email_otp" && sentTo ? sentTo : phone}</strong> ·{" "}
            <button type="button" className="t2-auth-link" onClick={onBack}>
              {tr("تعديل الرقم")}
            </button>
          </>
        }
      />
      <form onSubmit={submit} className="t2-auth-form step code" noValidate>
        {/* **الخاناتُ تُقفل ما دام الرمزُ يُرسل، ويعود التركيزُ إليها حين يصل** — فلا يُكتب في رمزٍ لم يُرسل */}
        <AuthCode
          length={length}
          value={code}
          onChange={setCode}
          invalid={Boolean(shown)}
          disabled={sending}
          autoFocus={!sending}
          keypad
        />
        <AuthError message={shown} />

        <div className="t2-auth-resend">
          <Icon name="refresh" />
          {sending ? (
            <span>{tr("جارٍ إرسال الرمز…")}</span>
          ) : cooldown > 0 ? (
            <span>
              {tr("إعادة الإرسال خلال")}{" "}<strong>{clock(cooldown)}</strong>
            </span>
          ) : (
            <button type="button" onClick={() => void send()} disabled={sending}>
              {tr("إعادة إرسال الرمز")}
            </button>
          )}
        </div>
        {note ? <p className="t2-auth-hint">{note}</p> : null}

        {/* عنصرٌ فارغٌ يعلّق عليه reCAPTCHA نفسه — غيرُ مرئيٍّ ولازمٌ للحزمة */}
        <div id={RECAPTCHA_CONTAINER} />

        {/* **لوحةُ الأرقام داخل التطبيق** (الأمرُ الثالثَ عشر) — والملءُ الآليُّ باقٍ في `AuthCode` */}
        <AuthKeypad
          onDigit={(digit) => setCode((current) => (current + digit).slice(0, length))}
          onDelete={() => setCode((current) => current.slice(0, -1))}
          disabled={sending || checking || busy}
        />
        {checking || busy ? (
          <p className="t2-auth-hint t2-auth-checking" role="status">
            {tr("لحظة…")}
          </p>
        ) : null}

        <div className="t2-auth-actions">
          {/* **الإرسالُ وحدَه عند الاكتمال** — والزرُّ باقٍ لقارئ الشاشة ولـEnter، مخفيٌّ بصريّاً كالمرجع */}
          <button
            type="submit"
            className="t2-button primary"
            disabled={code.length < length || sending || checking || busy}
          >
            {checking || busy ? tr("لحظة…") : submitLabel}
          </button>
          {/* مخرجُ القناة التالية — يظهر عند فشل الإرسال وحده */}
          {fallback ? (
            <button type="button" className="t2-button secondary" onClick={() => void send(fallback)} disabled={sending}>
              {FALLBACK_LABEL[fallback]}
            </button>
          ) : null}
        </div>
      </form>
    </>
  );
}
