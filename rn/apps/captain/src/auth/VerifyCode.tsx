// **خطوةُ الرمز** — بمنطق `components/t2/VerifyCode.tsx` ونصوصِها حرفاً: الرمزُ ترسله الخلفيّةُ (واتساب · رسالة · بريد) ويُسلَّم كما كُتب،
// والقناةُ التي وصل فيها تُقال من جوابها لا تُخمَّن، وفشلُ قناةٍ يرسم زرَّ القناة التالية، والقفلُ بعدٍّ حيّ، والإرسالُ وحدَه حين يكتمل الرمز.
// **ولا جلسةَ هنا**: الإثباتُ يُسلَّم للشاشة فترسله مع طلبها في طلبٍ واحد.
//
// **ما لم يُبنَ ويُقال**: مُحقِّقُ Firebase (يرسل من الجهاز ويحتاج مكتبتَه) — الأسواقُ الثلاثةُ اليوم على رمزٍ ترسله الخلفيّة؛ وإن نُشر
// Firebase لدولةٍ قيل «غير متاح حالياً» ولم يُرسَل شيء. وملءُ الرمز من الرسالة القصيرة (`useSmsConsent`) — يُكتب باليد.

import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, space } from '@taxo/core';
import { Button, Field, LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import type { ChallengeResponse, OtpChannel, VerificationMethod } from '@/api/types';
import { tr } from '@/lib/i18n';

import { Banner, CodeBoxes, Keypad } from './parts';

const CHANNEL_LABEL: Record<string, string> = {
  whatsapp_otp: tr('في واتساب'),
  sms_otp: tr('برسالة نصية'),
  email_otp: tr('على بريدك الإلكتروني'),
};

const FALLBACK_LABEL: Record<string, string> = {
  whatsapp_otp: tr('أرسله في واتساب'),
  sms_otp: tr('أرسله برسالة نصية'),
};

/** «00:42» — بخاناتٍ لاتينيّة، والدقائقُ تُحسب */
function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

interface Props {
  /** E.164 جاهزةً */
  phone: string;
  method: VerificationMethod;
  otpLength: number | null;
  /** `email` حين يتعذّر واتساب ويكتب صاحبُ الرقم بريدَه — الخلفيّةُ ترسل رمزَ الرقم نفسَه إليه */
  requestChallenge: (channel?: OtpChannel, email?: string) => Promise<ChallengeResponse>;
  /** يسلّم **إثباتاً** جاهزاً للإرسال مع بقيّة الطلب */
  onProven: (verificationToken: string) => void;
  /** «تعديل الرقم» */
  onBack: () => void;
  note?: string;
  /** خطأُ الخطوة التالية (إنشاءُ الحساب) — يُعرض هنا لأنها هي التي تُرى */
  outerError?: string | null;
  busy?: boolean;
}

export function VerifyCode({ phone, method, otpLength, requestChallenge, onProven, onBack, note, outerError, busy = false }: Props) {
  const ui = useUi();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(true);
  const [cooldown, setCooldown] = useState(0);
  const [locked, setLocked] = useState<'long' | 'short' | null>(null);
  const dismissedOuter = useRef<string | null>(null);
  const [channel, setChannel] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [fallback, setFallback] = useState<OtpChannel | null>(null);
  // **واتساب لا يعمل الآن ⇒ البريدُ مخرجٌ في الشاشة نفسِها** (أمرُ المالك ٣١/١٢) — الخلفيّةُ تقول أيَنفع قبل أن يُعرض
  const [mailOffered, setMailOffered] = useState(false);
  const [mail, setMail] = useState('');
  const length = otpLength ?? 6;

  const send = useCallback(
    async (pick?: OtpChannel, address?: string) => {
      setSending(true);
      setError(null);
      setFallback(null);
      try {
        if (method === 'firebase') throw new Error(tr('التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل.'));
        const response = await requestChallenge(pick, address);
        setMailOffered(false);
        setChannel(response.channel);
        setSentTo(response.sent_to ?? null);
        setCooldown(response.resend_after ?? 60);
      } catch (caught) {
        const wait = caught instanceof ApiError && caught.status === 429 ? Math.ceil(caught.retryAfter ?? 0) : 0;
        if (wait > 0) {
          setCooldown(wait);
          setLocked(wait > 60 ? 'long' : 'short');
          setError(null);
        } else {
          setError(caught instanceof ApiError || caught instanceof Error ? caught.message : tr('تعذّر إرسال رمز التحقق'));
          // **القناةُ لا ترسل الآن ⇒ مهلةٌ قبل المحاولة التالية** (١/١/٢٠٢٧، واتساب مقطوعٌ ٩٥ دقيقة): كان الزرُّ يبقى مفتوحاً فضُغط أربعين مرّةً بلا فائدة.
          // والبريدُ — إن عُرض — مفتوحٌ فوراً لا ينتظر المهلة
          if (caught instanceof ApiError && caught.status === 502) setCooldown(45);
        }
        // القناةُ التالية تأتي من الخلفيّة — وغيابُها يعني ألّا مخرجَ آخر، فلا يُرسم زرٌّ لا يعمل
        const next = caught instanceof ApiError ? caught.field('fallback_channel') : null;
        if (caught instanceof ApiError && caught.field('email_possible') === 'yes') setMailOffered(true);
        setFallback(next === 'sms_otp' || next === 'whatsapp_otp' ? next : null);
      } finally {
        setSending(false);
      }
    },
    [method, requestChallenge],
  );

  useEffect(() => {
    void send();
    // مرّةً واحدةً عند فتح الخطوة؛ ما بعدها بـ«إعادة الإرسال»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (cooldown <= 0) {
      // انتهى القفل: يُزال نصُّه ونصُّ الشاشة الثابتُ معه، فتبقى «إعادة إرسال الرمز» وحدَها
      if (locked) {
        setLocked(null);
        dismissedOuter.current = outerError ?? null;
      }
      return;
    }
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1_000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooldown]);

  // **يُرسل وحدَه حين يكتمل** — مرّةً لكلِّ رمزٍ مكتمل، فخطأٌ لا يعيد الإرسالَ نفسَه
  const autoSent = useRef('');
  useEffect(() => {
    if (code.length < length) autoSent.current = '';
    if (code.length === length && code !== autoSent.current && !sending && !busy) {
      autoSent.current = code;
      setError(null);
      // رمزُ الخلفيّة هو الإثباتُ نفسُه، وتفحصه هي عند فتح الحساب
      onProven(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, length, sending, busy]);

  // رمزٌ رفضته الخطوةُ التالية ⇒ الخاناتُ تُفرَّغ ليُكتب غيرُه
  useEffect(() => {
    if (outerError) setCode('');
  }, [outerError]);

  const lockText =
    locked && cooldown > 0
      ? locked === 'long'
        ? tr('محاولات كثيرة — حاول بعد {0}', { 0: clock(cooldown) })
        : tr('يمكنك طلب رمز جديد بعد {0}', { 0: clock(cooldown) })
      : null;
  const outer = outerError && outerError !== dismissedOuter.current && !lockText ? outerError : null;
  const shown = lockText ?? error ?? outer ?? null;
  const sentLine =
    channel && CHANNEL_LABEL[channel]
      ? tr('أرسلنا رمزاً {0} من {1} أرقام إلى ', { 0: CHANNEL_LABEL[channel], 1: length })
      : tr('أرسلنا رمزاً من {0} أرقام إلى ', { 0: length });

  return (
    <View style={styles.stack} testID="verify-code">
      <View style={styles.sent}>
        <Txt v="label" color={ui.c.muted} style={styles.center} testID="verify-sent">
          {/* **لا يُقال «أرسلنا» قبل أن يُرسل** (٢٨/١٢): كان يبقى فوق سبب الفشل، فيقرأ من لا واتسابَ له أنّ رمزاً في الطريق */}
          {channel ? sentLine : null}
          {/* الرقمُ من اليسار كما يُكتب */}
          <Txt v="label" color={ui.c.text} style={styles.strong}>{`‪${channel === 'email_otp' && sentTo ? sentTo : phone}‬`}</Txt>
        </Txt>
        <Press testID="verify-edit" label={tr('تعديل الرقم')} onPress={onBack} style={styles.link}>
          <Txt v="label" color={ui.c.accent} style={styles.strong}>
            {tr('تعديل الرقم')}
          </Txt>
        </Press>
      </View>

      <CodeBoxes length={length} value={code} invalid={Boolean(shown)} testID="verify-boxes" />
      {shown ? <Banner text={shown} testID="verify-error" /> : null}

      {mailOffered ? (
        <View style={styles.mail} testID="verify-mail">
          <Txt v="label" color={ui.c.text} style={styles.center}>
            {ui.pick('اكتب بريدك الإلكتروني ونرسل الرمز إليه الآن.', 'Saisissez votre e-mail, nous y envoyons le code maintenant.')}
          </Txt>
          <Field
            testID="verify-mail-field"
            label={ui.pick('البريد الإلكتروني', 'E-mail')}
            value={mail}
            onChangeText={(text) => setMail(text.trim())}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={320}
            textAlign="left"
          />
          <Button
            testID="verify-mail-send"
            label={ui.pick('أرسل الرمز إلى بريدي', 'Envoyer le code par e-mail')}
            kind="primary"
            disabled={sending || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)}
            onPress={() => void send(undefined, mail)}
          />
        </View>
      ) : null}

      <View style={styles.resend}>
        <LineIcon name="retry" size={16} color={ui.c.muted} />
        {sending ? (
          <Txt v="label" color={ui.c.muted} testID="verify-sending">
            {tr('جارٍ إرسال الرمز…')}
          </Txt>
        ) : cooldown > 0 ? (
          <Txt v="label" color={ui.c.muted} testID="verify-cooldown">
            {`${tr('إعادة الإرسال خلال')} ${clock(cooldown)}`}
          </Txt>
        ) : (
          <Press testID="verify-resend" label={tr('إعادة إرسال الرمز')} onPress={() => void send()} style={styles.link}>
            <Txt v="label" color={ui.c.accent} style={styles.strong}>
              {tr('إعادة إرسال الرمز')}
            </Txt>
          </Press>
        )}
      </View>
      {note ? (
        <Txt v="caption" color={ui.c.muted} style={styles.center}>
          {note}
        </Txt>
      ) : null}

      <Keypad
        onDigit={(digit) => setCode((current) => (current + digit).slice(0, length))}
        onDelete={() => setCode((current) => current.slice(0, -1))}
        disabled={sending || busy}
      />
      {busy ? (
        <Txt v="label" color={ui.c.muted} style={styles.center} testID="verify-busy">
          {tr('لحظة…')}
        </Txt>
      ) : null}

      {/* مخرجُ القناة التالية — يظهر عند فشل الإرسال وحدَه */}
      {fallback ? <Button testID="verify-fallback" label={FALLBACK_LABEL[fallback] ?? ''} kind="soft" disabled={sending} onPress={() => void send(fallback)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  sent: { alignItems: 'center', gap: space.sm },
  center: { textAlign: 'center' },
  strong: { fontFamily: fonts.bold },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
  mail: { gap: space.md },
  resend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 44 },
});
