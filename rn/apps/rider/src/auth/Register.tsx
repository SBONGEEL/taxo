// **«أنشئ حسابك»** (`/register`) بمنطق `screens/Register.tsx` ونصوصِها حرفاً — ثلاثُ خطوات: الرقمُ ⇐ الرمزُ ⇐ البياناتُ الشخصيّة.
//
// **الترتيبُ ترتيبُ الأصل وليس صدفة**: «ألهذا الرقم حسابٌ؟» قبل الرمز (رقمٌ له حسابٌ يُقاد إلى الدخول ورقمُه مكتوب، **ولا رمزَ يُرسل له**)،
// ثمّ يُثبت الرقم، **والإثباتُ والبياناتُ في طلبٍ واحد** (`POST /auth/register`) — لا حسابَ يُفتح بنصف بيانات. والموافقةُ على النصوص شرطٌ في
// الزرّ والخلفيّةُ ترفض أيضاً. والصورةُ وتاريخُ الميلاد والبريدُ والجنسُ ورمزُ الدعوة **اختياريّةٌ للراكب**؛ الصورةُ تُرفع بعد فتح الحساب وفشلُها
// لا يُسقطه (تُضاف من «حسابي»).
//
// **ما لم يُبنَ ويُقال**: شاشةُ الترحيب قبلها (سهمُ الخطوة الأولى يعود إلى الدخول)؛ تنبيهُ «تطبيقُ الكابتن على هذا الهاتف» لا يُسأل عنه
// (يحتاج سؤالَ النظام عن تطبيقٍ آخر)؛ ورمزُ الدعوة الواصلُ بعد رسم الشاشة (مُحيلُ التثبيت) يُقرأ حين تُفتح لا بعدها.

import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { checkSignupPhone, register, setMyPhoto, startChallenge } from '@/api/endpoints';
import type { OtpChannel } from '@/api/types';
import { rememberAddRole } from '@/lib/add-role';
import { useAuthCountry, useConfig, useFeature, usePhoneCountry } from '@/lib/config';
import { deviceId } from '@/lib/device';
import { tr } from '@/lib/i18n';
import { forgetInvite, forgetSource, pendingInvite, pendingSource } from '@/lib/invite';
import { looksComplete, toE164, toNational } from '@/lib/phone';
import { useSession } from '@/lib/session';

import { type PickedFile, asUpload } from '../files';
import { AuthHeader, Avatar, Banner, Consent, DateBoxes, PhoneField, useCountryPick } from './parts';
import { VerifyCode } from './VerifyCode';

type FieldName = 'name' | 'phone' | 'password' | 'referral_code' | 'date_of_birth';
type Failure = { field: FieldName | null; message: string };
type Step = 'phone' | 'verify' | 'details';

const STEPS = 3;

export function Register({ onLogin }: { onLogin: () => void }) {
  const ui = useUi();
  const { config } = useConfig();
  const { signIn } = useSession();
  const auth = useAuthCountry('signup');
  const { country } = auth;
  const pick = useCountryPick(auth, 'signup');
  const { dialCode, nationalLength } = usePhoneCountry(country);
  // الدولةُ تُختار في هذه الشاشة، فالمفتاحُ يُقرأ منها لا من حسابٍ لا وجودَ له
  const womenService = useFeature(country, 'women_service_enabled');

  const [step, setStep] = useState<Step>('phone');
  const [token, setToken] = useState<string | undefined>(undefined);
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [birth, setBirth] = useState('');
  // من ضغط «التالي» في البيانات: إن رُفض الرمزُ عاد إلى شاشته وبياناتُه محفوظة، والرمزُ الصحيحُ بعدها يفتح الحسابَ فوراً
  const submitted = useRef(false);
  const sending = useRef(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  // رمزُ الدعوة يُملأ ممّا جاء به (رابطُ الدعوة) — ويبقى حقلاً يُمحى ويُغيَّر باليد
  const [invite, setInvite] = useState(() => pendingInvite() ?? '');
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // «لُمس» لكلِّ خطوةٍ وحدَها — لمسُ حقل الرقم لا يجعل حقولَ «البيانات» حمراءَ قبل أن تُرى
  useEffect(() => {
    if (step === 'details' && !submitted.current) setTouched(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  const entry = config?.countries.find((item) => item.country_code === country);
  const method = entry?.verification ?? config?.auth.verification ?? 'none';
  const otpLength = entry?.otp_length ?? null;
  // ولا رقمَ بلا مفتاحٍ منشور: الفراغُ يعطّل الإرسالَ ويُقال سببُه
  const e164 = dialCode === null ? '' : toE164(phone, dialCode);

  const requestChallenge = useCallback(
    (channel?: OtpChannel, mail?: string) => {
      // ما كتبه في خطوة الرمز هو بريدُه في الخطوة التالية — لا يُكتب مرّتين
      if (mail) setEmail(mail);
      return startChallenge(e164, country, channel, mail ?? email);
    },
    [e164, country, email],
  );

  // الموافقةُ شرطٌ في الزرّ لا في الرسالة — والخلفيّةُ ترفض أيضاً: حارسان لا واحد
  const [policyIds, setPolicyIds] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const consentOk = policyIds.length === 0 || agreed;

  const complete = looksComplete(phone, nationalLength);
  const phoneReady = complete && dialCode !== null;
  const ready = name.trim().length >= 2 && consentOk;

  const errorOf = (field: FieldName) => (failure?.field === field ? failure.message : null);
  const nameShort = touched && name.length > 0 && name.trim().length < 2 ? tr('الاسم قصير — حرفان على الأقل.') : null;
  const phoneShort =
    touched && phone.length > 0 && !complete && dialCode !== null ? tr('الرقم ناقص — {0} أرقام بعد +{1}.', { 0: nationalLength, 1: dialCode }) : null;

  async function next() {
    if (busy || sending.current) return;
    if (!phoneReady) {
      setTouched(true);
      return;
    }
    sending.current = true;
    setFailure(null);
    // «ألهذا الرقم حسابٌ؟» قبل الرمز: رقمٌ له حسابٌ يذهب إلى الدخول ورقمُه مكتوب — **ولا رمزَ تحقّقٍ يُرسل له**.
    // وسقوطُ الفحص (حدٌّ أو شبكة) يمضي إلى الرمز كما كان: الحدُّ يمنع المعرفةَ لا التسجيل
    setBusy(true);
    try {
      const { status } = await checkSignupPhone(e164, country, deviceId());
      if (status !== 'new') {
        rememberAddRole({ phone: e164, country, ...(status === 'registered' ? { reason: 'registered' as const } : {}) });
        onLogin();
        return;
      }
    } catch {
      // يمضي إلى الرمز كما كان
    } finally {
      sending.current = false;
      setBusy(false);
    }
    // لا مُحقِّقَ مُهيّأ: الحسابُ يُنشأ غيرَ محقَّقٍ ويبقى موسوماً حتى يُثبت رقمه — تقرّره الخلفيّةُ لا الواجهة
    setStep(method === 'none' ? 'details' : 'verify');
  }

  function finish() {
    if (busy) return;
    if (!ready) {
      setTouched(true);
      return;
    }
    submitted.current = true;
    void create(token);
  }

  async function create(verificationToken?: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const opened = await register({
        phone: e164,
        name: name.trim(),
        country_code: country,
        verification_token: verificationToken,
        gender: gender ?? undefined,
        // ما وافق عليه بعينه — لا `true` تستنتج منها الخلفيّةُ شيئاً
        accepted_policy_ids: agreed ? policyIds : [],
        referral_code: invite.trim() ? invite.trim() : undefined,
        source: pendingSource(),
        date_of_birth: birth || undefined,
      });
      forgetInvite();
      forgetSource();
      // الجلسةُ تُفتح أوّلاً ثمّ تُرفع الصورةُ بها — وفشلُ الرفع لا يُسقط الحساب
      signIn(opened);
      if (photo) {
        try {
          await setMyPhoto(asUpload(photo));
        } catch {
          // تُضاف من «حسابي»
        }
      }
    } catch (caught) {
      // رقمٌ له حسابُ كابتن: لا حسابَ ثانٍ — يُقاد إلى الدخول ورقمُه مكتوب، ورمزُ الدخول يضيف ملفَّ الراكب
      if (caught instanceof ApiError && caught.code === 'phone_has_other_role' && dialCode !== null) {
        rememberAddRole({ phone: e164, country });
        onLogin();
        return;
      }
      if (caught instanceof ApiError) {
        const field = caught.field('field');
        const at: FieldName | null =
          field === 'name' || field === 'phone' || field === 'password' || field === 'referral_code' || field === 'date_of_birth' ? field : null;
        setFailure({ field: at, message: caught.message });
        // الرقمُ في خطوته، وإثباتٌ استُهلك أو انتهى (401) لا يُعاد — من الرقم من جديد؛ وما عداهما في «البيانات»
        if (caught.code === 'invalid_otp') {
          setToken(undefined);
          setStep('verify');
        } else if (at === 'phone' || caught.status === 401) {
          setToken(undefined);
          setStep('phone');
        } else setStep('details');
      } else {
        setFailure({ field: null, message: tr('تعذّر الاتصال بالخادم — أعد المحاولة') });
        setStep('details');
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (step === 'verify') {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-register-verify">
        <AuthHeader testID="register-header" title={tr('رمز التحقق')} step={2} total={STEPS} onBack={() => setStep('phone')} />
        <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <VerifyCode
            phone={e164}
            method={method}
            otpLength={otpLength}
            requestChallenge={requestChallenge}
            onProven={(proof) => {
              setToken(proof);
              setFailure(null);
              if (submitted.current) void create(proof);
              else setStep('details');
            }}
            onBack={() => setStep('phone')}
            outerError={failure?.field === null ? failure.message : null}
            busy={busy}
          />
        </ScrollView>
      </View>
    );
  }

  if (step === 'details') {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-register-details">
        <AuthHeader
          testID="register-header"
          title={tr('بياناتك الشخصية')}
          sub={tr('أدخل معلوماتك الشخصية')}
          step={3}
          total={STEPS}
          onBack={() => setStep(method === 'none' ? 'phone' : 'verify')}
        />
        <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* الصورةُ اختياريّةٌ للراكب */}
          <Avatar file={photo} onPick={setPhoto} required={false} invalid={false} />

          <Field
            testID="register-name"
            label={tr('الاسم الكامل')}
            placeholder={tr('الاسم الكامل')}
            value={name}
            onChangeText={setName}
            onBlur={() => setTouched(true)}
            autoComplete="name"
            error={nameShort ?? errorOf('name') ?? undefined}
          />

          {/* إقرارٌ ذاتيٌّ بلا وثيقة — اختياريّ، ويظهر حيث الخدمةُ مفتوحةٌ في الدولة وحدها */}
          {womenService ? (
            <View style={styles.block}>
              <Txt v="label" color={ui.c.muted}>
                {tr('الجنس (اختياري)')}
              </Txt>
              <View style={styles.choices} accessibilityLabel={tr('الجنس')}>
                {(
                  [
                    { value: 'male', label: tr('ذكر') },
                    { value: 'female', label: tr('أنثى') },
                  ] as const
                ).map((option) => {
                  const on = gender === option.value;
                  return (
                    <Press
                      key={option.value}
                      testID={`register-gender-${option.value}`}
                      label={option.label}
                      selected={on}
                      onPress={() => setGender(on ? null : option.value)}
                      outerStyle={styles.grow}
                      style={[styles.choice, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }]}
                    >
                      <Txt v="label" color={ui.c.text} style={on ? styles.strong : undefined}>
                        {option.label}
                      </Txt>
                    </Press>
                  );
                })}
              </View>
              <Txt v="caption" color={ui.c.muted}>
                {tr('إقرارٌ ذاتيٌّ بلا وثيقة، لمطابقة تفضيلات الرحلات وحدها، ولا يظهر لأحد.')}
              </Txt>
              {gender === 'female' ? (
                <Txt v="caption" color={ui.c.text} testID="register-women-note">
                  {tr('يتيح لكِ هذا طلب كابتنة عبر الخدمة النسائية، ويمكن تغييره من الحساب.')}
                </Txt>
              ) : null}
            </View>
          ) : null}

          {/* البريدُ اختياريٌّ بعد إثبات الرقم — يُتخطّى ولا يُطلب أبداً */}
          <Field
            testID="register-email"
            label={tr('البريد الإلكتروني (اختياري)')}
            placeholder={tr('البريد الإلكتروني (اختياري)')}
            value={email}
            onChangeText={(text) => setEmail(text.trim())}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={320}
            textAlign="left"
          />

          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted}>
              {tr('تاريخ الميلاد (اختياري)')}
            </Txt>
            <DateBoxes testID="register-birth" label={tr('تاريخ الميلاد (اختياري)')} value={birth} onChange={setBirth} invalid={Boolean(errorOf('date_of_birth'))} />
            {errorOf('date_of_birth') ? (
              <Txt v="caption" color={ui.c.danger} accessibilityRole="alert" testID="register-birth-error">
                {errorOf('date_of_birth')}
              </Txt>
            ) : null}
          </View>

          {/* رمزُ الدعوة — اختياريّ: مملوءٌ إن جاء من رابط صديق، ويُكتب باليد إن قيل في مكالمة */}
          <Field
            testID="register-invite"
            label={tr('رمز الدعوة (اختياري)')}
            placeholder={tr('رمز الدعوة (اختياري)')}
            value={invite}
            onChangeText={(text) => setInvite(text.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            maxLength={16}
            textAlign="left"
            error={errorOf('referral_code') ?? undefined}
          />

          <Consent country={country} checked={agreed} onChange={setAgreed} onLoaded={setPolicyIds} />

          {failure && failure.field === null ? <Banner text={failure.message} testID="register-error" /> : null}

          <Button testID="register-finish" label={busy ? tr('لحظة…') : tr('التالي')} kind="primary" size="lg" busy={busy} disabled={busy || !ready} onPress={finish} />
        </ScrollView>
      </View>
    );
  }

  const phoneError = dialCode === null ? tr('مفتاحُ هذه الدولة غير متاح الآن — اختر دولةً أخرى أو أعد المحاولة.') : (phoneShort ?? errorOf('phone'));
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-register">
      <AuthHeader testID="register-header" title={tr('رقم الهاتف')} sub={tr('أدخل رقم هاتفك للبدء بالتسجيل')} step={1} total={STEPS} onBack={onLogin} />
      <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <PhoneField
          testID="register-phone"
          label={tr('رقم الهاتف')}
          dial={dialCode}
          countryName={auth.name}
          value={phone}
          maxLength={nationalLength}
          disabled={dialCode === null}
          error={phoneError}
          onBlur={() => setTouched(true)}
          onChange={(text) => {
            if (dialCode !== null) setPhone(toNational(text, dialCode));
          }}
          onOpenCountries={pick.open}
        />
        {pick.sheet}

        {failure && failure.field === null ? <Banner text={failure.message} testID="register-error" /> : null}

        <Button testID="register-next" label={busy ? tr('لحظة…') : tr('متابعة')} kind="primary" size="lg" busy={busy} disabled={busy || !phoneReady} onPress={() => void next()} />

        <View style={styles.foot}>
          <Txt v="label" color={ui.c.muted}>
            {tr('لديك حساب؟')}
          </Txt>
          <Press testID="register-login" label={tr('ادخل')} onPress={onLogin} style={styles.link}>
            <Txt v="label" color={ui.c.accent} style={styles.strong}>
              {tr('ادخل')}
            </Txt>
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  block: { gap: space.sm },
  strong: { fontFamily: fonts.bold },
  choices: { flexDirection: 'row', gap: space.md },
  choice: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.field, borderWidth: 1 },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
