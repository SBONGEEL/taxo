// **الدخول** (`/login`) بمنطق `screens/Login.tsx` ونصوصِها حرفاً — **بالرقم والرمز وحدَهما**: الرقمُ ⇐ «أرسل رمز الدخول» ⇐ خطوةُ الرمز
// (`VerifyCode`: القناةُ وارتدادُها وعدُّها) ⇐ `POST /auth/login/otp`. لا كلمةَ مرور (أمرُ المالك ٢٠٢٦-١٢-٠٩).
//
// **والسببُ تحت حقله**: خطأٌ يسمّي الرقمَ يُكتب تحته؛ وما لا حقلَ له (حسابٌ موقوف، شبكة) سطرٌ فوق الزرّ. **ورمزٌ مرفوضٌ يبقى في خطوة الرمز**،
// وما عداه يعود إلى الرقم. والرقمُ المتذكَّرُ يُملأ مرّةً، ومن جاء من التسجيل برقمٍ له حسابٌ يجده مكتوباً ومعه سببُه (`lib/add-role`).
//
// **ما لم يُبنَ ويُقال**: شاشةُ الترحيب قبلها (فلا سهمَ رجوع)، وعدُّ قفل التحقّق الحيّ في خطوة الرمز (`outerRetryAfter`) — يُقال بنصّ الخادم.
// **وهي شاشةُ دخول الراكب نفسُها** بنصوص تطبيق الكابتن وبابه (`driver-app/src/screens/Login.tsx`).

import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { enrollRole, loginWithCode, startLoginChallenge } from '@/api/endpoints';
import type { CountryCode, OtpChannel } from '@/api/types';
import { clearAddRole, pendingAddRole } from '@/lib/add-role';
import { biometryLabel } from '@/lib/biometric';
import { useAuthCountry, useConfig, usePhoneCountry } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { looksComplete, toE164, toNational } from '@/lib/phone';
import { rememberedLogin } from '@/lib/remembered';
import { useSession } from '@/lib/session';

import { AuthHeader, Banner, PhoneField, useCountryPick } from './parts';
import { VerifyCode } from './VerifyCode';

type Failure = { field: 'phone' | null; message: string };

/** `footer`: ما تضعه النسخةُ التجريبيّةُ تحت الشاشة (بابُ شاشة القياس) — لا شيءَ في غيرها */
export function Login({ onRegister, footer }: { onRegister: () => void; footer?: ReactNode }) {
  const ui = useUi();
  const { signIn, biometry, signInWithBiometry, signInAsAnother } = useSession();
  const { config } = useConfig();

  // مصدرٌ واحدٌ لدولة شاشات المصادقة — وفي الدخول كلُّ دولة، فلا يُقفل أحدٌ خارج حسابه
  const auth = useAuthCountry('login');
  const { country, countries, setCountry } = auth;
  const pick = useCountryPick(auth, 'login');
  const { dialCode, nationalLength } = usePhoneCountry(country);
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'verify'>('phone');
  const entry = config?.countries.find((item) => item.country_code === country);
  const verification = entry?.verification ?? config?.auth.verification ?? 'none';
  const e164 = dialCode === null ? '' : toE164(phone, dialCode);
  const requestChallenge = useCallback((channel?: OtpChannel) => startLoginChallenge(e164, country, channel), [e164, country]);
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // الرقمُ نفسُه في التطبيق الآخر: الخلفيّةُ تعرض إضافةَ هذا الملفّ إلى الحساب نفسِه برمز
  const [offer, setOffer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const sending = useRef(false);

  // من جاء من التسجيل برقمٍ له حساب: رقمُه ودولتُه معروفان فيُكتبان له — **ويُطبَّق مرّةً** فلا تُعاد عليه دولتُه كلّما غيّرها
  const [pending] = useState(pendingAddRole);
  const pendingApplied = useRef(false);
  useEffect(() => {
    if (!pending || pendingApplied.current) return;
    if (country !== pending.country) {
      // ودولةٌ لا تُختار هنا لا تُفرض — وإلا دار الأثرُ على نفسه
      if (countries.includes(pending.country as CountryCode)) setCountry(pending.country as CountryCode);
      else pendingApplied.current = true;
      return;
    }
    if (dialCode === null) return;
    pendingApplied.current = true;
    setPhone((held) => held || toNational(pending.phone, dialCode));
  }, [pending, country, countries, dialCode, setCountry]);

  // الرقمُ المتذكَّر: من خرج يجد رقمَه ودولتَه — وما جاء من التسجيل يسبقه. ويُطبَّق مرّةً
  const [remembered, setRemembered] = useState(() => (pendingAddRole() ? null : rememberedLogin()));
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
      setPhone('');
      setStep('phone');
    });
  }

  const complete = looksComplete(phone, nationalLength);
  const short =
    touched && phone.length > 0 && !complete && dialCode !== null ? tr('الرقم ناقص — {0} أرقام بعد +{1}.', { 0: nationalLength, 1: dialCode }) : null;

  function submit() {
    if (!complete || busy) {
      setTouched(true);
      return;
    }
    setFailure(null);
    // بلا مُحقِّقٍ لا دخول — الخلفيّةُ ترفض أيضاً، والسببُ يُقال قبل أن يُضغط شيء
    if (dialCode === null || verification === 'none') {
      setFailure({ field: null, message: tr('الدخولُ برمز التحقق غير متاح الآن — حاول بعد قليل أو تواصل مع الدعم.') });
      return;
    }
    setStep('verify');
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
      setFailure({ field: null, message: caught instanceof ApiError ? caught.message : tr('تعذّرت إضافة الملف — أعد المحاولة') });
    } finally {
      setBusy(false);
    }
  }

  async function signInWithCode(verificationToken: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const response = await loginWithCode(e164, verificationToken, country);
      // جوابان لا جواب: حسابُ طاقمٍ يحمل عاملاً ثانياً يعود بلا رمز جلسة — ويُقال له ذلك صراحةً
      if (response.totp_required || !response.user || !response.tokens) {
        setFailure({ field: null, message: tr('هذا الحساب يحتاج تحقّقاً ثنائياً — وهو لحسابات لوحة الإدارة، فادخل من اللوحة.') });
        return;
      }
      clearAddRole();
      signIn({ user: response.user, tokens: response.tokens });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'role_can_be_added' && typeof caught.extra.enroll_token === 'string') {
        // من جاء ليضيف الملفّ قال نيّتَه سلفاً: لا عرضَ ثانٍ
        if (pending) {
          await addProfile(caught.extra.enroll_token);
          return;
        }
        Keyboard.dismiss();
        setOffer(caught.extra.enroll_token);
        return;
      }
      if (caught instanceof ApiError) {
        // رمزٌ مرفوضٌ يبقى في خطوة الرمز؛ وما عداه (لا حساب، موقوف) يعود إلى الرقم ويُقال تحته
        const codeError = caught.code === 'invalid_otp' || caught.code === 'rate_limited' || caught.field('field') === 'verification_token';
        if (!codeError) setStep('phone');
        setFailure({ field: codeError ? null : caught.field('field') === 'phone' ? 'phone' : null, message: caught.message });
      } else {
        setFailure({ field: null, message: tr('تعذّر تسجيل الدخول — أعد المحاولة') });
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const offerBanner = offer ? (
    <Banner tone="info" testID="login-offer" text={tr('رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.')}>
      <Press testID="login-offer-add" label={tr('أضف ملفّ الكابتن إلى حسابي')} onPress={() => void addProfile()} disabled={busy} style={styles.link}>
        <Txt v="label" color={ui.c.accent} style={styles.strong}>
          {tr('أضف ملفّ الكابتن إلى حسابي')}
        </Txt>
      </Press>
    </Banner>
  ) : null;

  if (step === 'verify') {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-login-verify">
        <AuthHeader testID="login-header" title={tr('رمز التحقق')} step={2} total={2} onBack={() => setStep('phone')} />
        <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* **العرضُ مكانَ خانة الرمز لا تحتها** (٢٨/١٢، من سجلّ الإنتاج): الرمزُ صُرف، وكان العرضُ تحت لوحة المفاتيح فيُضغط «دخول»
              ثانيةً ويُقال «رمزٌ خاطئ» ثمّ يُقفل الرقم */}
          {offer ? (
            <>
              <Banner tone="info" testID="login-offer" text={tr('رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.')} />
              <Button testID="login-offer-add" label={tr('أضف ملفّ الكابتن إلى حسابي')} kind="primary" size="lg" busy={busy} disabled={busy} onPress={() => void addProfile()} />
            </>
          ) : (
            <VerifyCode
            phone={e164}
            method={verification}
            otpLength={entry?.otp_length ?? null}
            requestChallenge={requestChallenge}
            onProven={(token) => void signInWithCode(token)}
            onBack={() => setStep('phone')}
            note={tr('رمزٌ لمرّةٍ واحدة — وتبقى داخلاً حتى تخرج بنفسك.')}
            outerError={failure?.field === null ? failure.message : null}
            busy={busy}
          />
          )}
        </ScrollView>
      </View>
    );
  }

  const phoneError =
    dialCode === null ? tr('مفتاحُ هذه الدولة غير متاح الآن — اختر دولةً أخرى أو أعد المحاولة.') : (short ?? (failure?.field === 'phone' ? failure.message : null));
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-login">
      <AuthHeader testID="login-header" title={tr('رقم الهاتف')} sub={tr('أدخل رقم هاتفك لتسجيل الدخول')} />
      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <PhoneField
          testID="login-phone"
          label={tr('رقم الهاتف')}
          dial={dialCode}
          countryName={auth.name}
          value={phone}
          maxLength={nationalLength}
          disabled={busy || dialCode === null}
          error={phoneError}
          onBlur={() => setTouched(true)}
          onChange={(text) => {
            if (dialCode !== null) setPhone(toNational(text, dialCode));
          }}
          onOpenCountries={pick.open}
        />
        {pick.sheet}

        {pending && !offer ? (
          <Banner
            tone="info"
            testID="login-pending"
            text={
              pending.reason === 'registered'
                ? tr('هذا الرقمُ مسجّلٌ لديك في تطبيق الكابتن. ادخل برمزٍ يصل رقمك.')
                : tr('لك حسابٌ بهذا الرقم في تطبيق Taxo. ادخل برمزٍ يصل رقمك لتضيف ملفّ الكابتن إلى حسابك نفسِه.')
            }
          />
        ) : null}

        {offerBanner}

        {failure && failure.field === null ? <Banner text={failure.message} testID="login-error" /> : null}

        <Button
          testID="login-send"
          label={busy ? tr('لحظة…') : tr('أرسل رمز الدخول')}
          kind="primary"
          size="lg"
          busy={busy}
          disabled={busy || dialCode === null || !complete}
          onPress={submit}
        />

        {/* ثلاثةٌ مجتمعة: جهازٌ أصليّ · بصمةٌ متاحة · ورمزٌ محفوظٌ فعلاً */}
        {biometry?.available && biometry.armed ? (
          <Button
            testID="login-biometry"
            label={tr('الدخول بـ{0}', { 0: biometryLabel(biometry.kind) })}
            kind="soft"
            size="lg"
            busy={bioBusy}
            disabled={bioBusy}
            onPress={() => {
              setFailure(null);
              setBioBusy(true);
              void signInWithBiometry()
                .catch((caught: unknown) => setFailure({ field: null, message: caught instanceof Error ? caught.message : tr('تعذّر الدخول بالبصمة') }))
                .finally(() => setBioBusy(false));
            }}
          />
        ) : null}

        {/* «الدخول بحساب آخر» يمحو الرقمَ المتذكَّر (ويُبطل بيانَ البصمة على الخادم) — فلا يُرسم بلا ما يمحوه */}
        {remembered || biometry?.armed ? (
          <Press testID="login-another" label={tr('الدخول بحساب آخر')} onPress={anotherAccount} disabled={busy || bioBusy} style={styles.center}>
            <Txt v="label" color={ui.c.muted}>
              {tr('الدخول بحساب آخر')}
            </Txt>
          </Press>
        ) : null}

        <Press testID="login-register" label={tr('كابتن جديد؟')} onPress={onRegister} style={[styles.join, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
          <LineIcon name="account" size={24} color={ui.c.accent} />
          <View style={styles.grow}>
            <Txt v="bodyStrong">{tr('كابتن جديد؟')}</Txt>
            <Txt v="label" color={ui.c.muted}>
              {tr('سجّل بياناتك، ثم مركبتك ووثائقك.')}
            </Txt>
          </View>
        </Press>
        {footer}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  strong: { fontFamily: fonts.bold },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  center: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  join: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderWidth: 1, borderRadius: radius.card, padding: space.xl },
});
