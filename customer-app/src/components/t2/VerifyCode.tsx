/** خطوةُ الرمز — **R04 «أدخل رمز التحقق»** بلغة TAXO 2.0، ومنطقُ `PhoneVerification` نفسُه حرفاً (SPEC القسم 11.1/15-أ).
 *
 * **الواجهة لا تفترض المُحقِّق**: تقرؤه من `/config` من صفِّ دولة الحساب، وترسم التدفّق المناسب — Firebase يرسل من جهاز
 * المستخدم ويُسلَّم رمزُ هويته، وSMS/واتساب ترسلهما الخلفيةُ ويُسلَّم الرمزُ نفسُه. **وفشلُ قناةٍ لا يترك صاحبَه عالقاً**: الخلفيةُ
 * تردّ `fallback_channel` فيُرسم زرُّ القناة التالية.
 *
 * **وما صحّحه المالكُ في اللوحة** (§٦١-أ): الرمزُ **بالطول الذي ينشره المُحقِّق** (ستُّ خانات اليوم) لا أربعٌ مرسومة. **ولوحةُ
 * المفاتيح في اللوحة لوحةُ النظام** (مفاتيحُ iOS الرقمية بعينها) — فيبقى الملءُ الآليُّ من الرسالة (`one-time-code`).
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/api/client";
import type { ChallengeResponse, OtpChannel, VerificationMethod } from "@/api/types";
import { firebaseConfigOf, useConfig } from "@/lib/config";
import { startPhoneVerification, type PhoneChallenge } from "@/lib/firebase";
import { toE164 } from "@/lib/phone";
import { smsAutofillFor, useSmsConsent } from "@/lib/sms-consent";
import { AuthCode, AuthError, AuthKeypad, AuthPage, AuthTitle, AuthTop, Icon } from "@/taxo2"; import { tr } from "@/lib/i18n";

const RECAPTCHA_CONTAINER = "taxo-recaptcha";

/** القناةُ التي وصل فيها الرمزُ فعلاً (12-هـ) — من الخلفية لا تُخمَّن. */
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

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface Props {
  phone: string;
  /** `null` حين لا تُنشر الدولةُ في `GET /config` — **ولا يُبنى رقمٌ حينها**. */
  dialCode: string | null;
  method: VerificationMethod;
  otpLength: number | null;
  requestChallenge: (channel?: OtpChannel) => Promise<ChallengeResponse>;
  /** يسلّم **إثباتاً** جاهزاً للإرسال مع بقية الطلب. */
  onProven: (verificationToken: string) => void;
  /** «تعديل الرقم» — يرجع إلى الخطوة السابقة ويبقى في التدفّق. */
  onBack: () => void;
  /** السهمُ أعلى الشاشة — **يغادر المصادقةَ** (مخرجان مختلفان، كما في `PhoneVerification`). */
  onLeave?: () => void;
  step?: number;
  total?: number;
  /** الزرُّ في آخرها — «تحقق» في التسجيل، و«تغيير كلمة المرور» في الاستعادة. */
  submitLabel?: string;
  /** خطأُ الخطوة التالية (الإنشاء أو التغيير) — يُعرض هنا لأنها هي التي تُرى. */
  outerError?: string | null;
  /** **قفلُ التحقّق بالثواني** (أمرُ المالك ١٣/١٢) — رموزٌ خاطئةٌ كثيرة: يُعرض العدُّ الحيّ («حاول بعد 04:59») بدل نصٍّ ثابت */
  outerRetryAfter?: number | null;
  busy?: boolean;
}

export function VerifyCode({
  phone,
  dialCode,
  method,
  otpLength,
  requestChallenge,
  onProven,
  onBack,
  onLeave,
  step,
  total,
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

  // **ولا رقمَ بلا مفتاحٍ منشور** — كما في `PhoneVerification`: الفراغُ يُعطّل الإرسالَ ويُقال سببُه
  const e164 = dialCode === null ? "" : toE164(phone, dialCode);
  const digits = otpLength ?? 6;
  // **ملءُ الرمز من الرسالة القصيرة** (SPEC §١٠٣ B/23) — حين يصل برسالةٍ نصّيّة (منّا أو من Firebase) ومفتاحُ دولة الرقم مشتعل
  useSmsConsent(
    smsAutofillFor(e164, config?.countries) && !sending && (channel === "sms_otp" || method === "firebase"),
    digits,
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
            console.error("firebase config missing in GET /config providers");
            throw new Error(tr("التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل."));
          }
          challenge.current = await startPhoneVerification(firebase, e164, RECAPTCHA_CONTAINER);
          setCooldown(60);
          return;
        }
        const response = await requestChallenge(pick);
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
        const next = caught instanceof ApiError ? caught.field("fallback_channel") : null;
        setFallback(next === "sms_otp" || next === "whatsapp_otp" ? next : null);
      } finally {
        setSending(false);
      }
    },
    [config, e164, method, requestChallenge],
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
    if (code.length < digits) autoSent.current = "";
    if (code.length === digits && code !== autoSent.current && !sending && !checking && !busy) {
      autoSent.current = code;
      void submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, digits, sending, checking, busy]);

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (code.length < digits || sending || checking || busy) return;
    setChecking(true);
    setError(null);
    try {
      if (method === "firebase") {
        if (!challenge.current) throw new Error(tr("أعد إرسال الرمز أولاً"));
        onProven(await challenge.current.confirm(code));
        return;
      }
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
    <AuthPage>
      <AuthTop onBack={onLeave ?? onBack} step={step} total={total} />
      <AuthTitle
        step
        title={tr("رمز التحقق")}
        sub={
          <>
            {channel && CHANNEL_LABEL[channel] ? tr("أرسلنا رمزاً {0} من {1} أرقام إلى ", { 0: CHANNEL_LABEL[channel], 1: digits }) : tr("أرسلنا رمزاً من {0} أرقام إلى ", { 0: digits })}
            <strong dir="ltr">{channel === "email_otp" && sentTo ? sentTo : e164}</strong> ·{" "}
            <button type="button" className="t2-auth-link" onClick={onBack}>
              {tr("تعديل الرقم")}
            </button>
          </>
        }
      />
      <form onSubmit={submit} className="t2-auth-form step code" noValidate>
        <AuthCode length={digits} value={code} onChange={setCode} invalid={Boolean(shown)} disabled={sending} keypad />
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

        {/* عنصرٌ فارغ يعلّق عليه reCAPTCHA نفسه — غير مرئي ولازم للحزمة */}
        <div id={RECAPTCHA_CONTAINER} />

        {/* **لوحةُ الأرقام داخل التطبيق** (الأمرُ الثالثَ عشر) — والملءُ الآليُّ باقٍ في `AuthCode` */}
        <AuthKeypad
          onDigit={(digit) => setCode((current) => (current + digit).slice(0, digits))}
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
          <button type="submit" className="t2-button primary" disabled={code.length < digits || sending || checking || busy}>
            {checking || busy ? tr("لحظة…") : submitLabel}
          </button>
          {fallback ? (
            <button type="button" className="t2-button secondary" onClick={() => void send(fallback)} disabled={sending}>
              {FALLBACK_LABEL[fallback]}
            </button>
          ) : null}
        </div>
      </form>
    </AuthPage>
  );
}
