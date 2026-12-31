// **«إنشاء حساب كابتن»** (`/register`) بمنطق `screens/Register.tsx` ونصوصِها حرفاً — ثلاثُ خطواتٍ قبل فتح الحساب: الرقمُ ⇐ الرمزُ ⇐ البياناتُ
// الشخصيّة؛ ثمّ «المركبة» و«الوثائق» بعد فتحه (`RegisterDocuments`).
//
// **الترتيبُ ترتيبُ الأصل وليس صدفة**: «ألهذا الرقم حسابٌ؟» قبل الرمز (رقمٌ له حسابٌ لا يُرسل له رمز)، والرقمُ يُثبت قبل أن ينتظر المراجعة،
// **والإثباتُ والبياناتُ في طلبٍ واحد** (`POST /auth/register`) — لا حسابَ يُفتح بنصف بيانات. والموافقةُ على السياسات شرطٌ في الزرّ، والخلفيّةُ
// ترفض أيضاً. والصورةُ الشخصيّةُ وثيقةٌ تُرفع لحظةَ فتح الحساب، وفشلُ رفعها لا يُسقط التسجيل.
//
// **ما لم يُبنَ ويُقال**:
//  · شاشةُ الدخول في هذه النسخة ما زالت شاشةَ القياس — فمن لرقمه حسابٌ يُقال له ذلك بنصِّ الدخول ويُعاد إليها؛
//  · تنبيهُ «تطبيقُ الراكب على هذا الهاتف» لا يُسأل عنه.

import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, space } from '@taxo/core';
import { Button, Field, LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { checkSignupPhone, getFounderSeats, registerAccount, startSignupChallenge, uploadDocument } from '@/api/endpoints';
import type { FounderSeats, OtpChannel } from '@/api/types';
import { useAuthCountry, useConfig, usePhoneCountry } from '@/lib/config';
import { forgetSource, pendingSource } from '@/lib/source';
import { deviceId } from '@/lib/device';
import { tr } from '@/lib/i18n';
import { looksComplete, toE164, toNational } from '@/lib/phone';
import { useSession } from '@/lib/session';
import { digits } from '@/lib/utils';

import { type PickedFile, asUpload, shrinkImage } from '../files';
import { AuthHeader, Avatar, Banner, CityPick, Consent, DateBoxes, PhoneField, useCities, useCountryPick } from './parts';
import { VerifyCode } from './VerifyCode';

type FieldName = 'name' | 'phone' | 'password' | 'referral_code' | 'date_of_birth';
type Failure = { field: FieldName | null; message: string };
type Step = 'phone' | 'verify' | 'details';

/** خطواتُ اللوحة الخمس: الهاتف · الرمز · بياناتك · سيارتك · الوثائق */
export const SIGNUP_STEPS = 5;

export function Register({ onLogin }: { onLogin: () => void }) {
  const ui = useUi();
  const { config } = useConfig();
  const { signIn } = useSession();
  const auth = useAuthCountry('signup');
  const { country } = auth;
  const pick = useCountryPick(auth, 'signup');
  const { dialCode, nationalLength } = usePhoneCountry(country);

  const [step, setStep] = useState<Step>('phone');
  const [token, setToken] = useState<string | undefined>(undefined);
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [birth, setBirth] = useState('');
  // من ضغط «التالي» في البيانات: إن رُفض الرمزُ عاد إلى شاشته وبياناتُه محفوظة، والرمزُ الصحيحُ بعدها يفتح الحسابَ فوراً
  const submitted = useRef(false);
  const sending = useRef(false);
  const [founderSeats, setFounderSeats] = useState<FounderSeats | null>(null);
  useEffect(() => {
    getFounderSeats(country)
      .then(setFounderSeats)
      .catch(() => setFounderSeats(null));
  }, [country]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [invite, setInvite] = useState('');
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // رقمٌ له حسابٌ — نصُّ شاشة الدخول نفسُه، وزرٌّ إليها
  const [known, setKnown] = useState<'registered' | 'other_role' | null>(null);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // «لُمس» لكلِّ خطوةٍ وحدَها — لمسُ حقل الرقم لا يجعل حقولَ «البيانات» حمراءَ قبل أن تُرى
  useEffect(() => {
    if (step === 'details' && !submitted.current) setTouched(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  const entry = config?.countries.find((item) => item.country_code === country);
  const cityState = useCities(country);
  const cities = cityState.cities;
  const method = entry?.verification ?? config?.auth.verification ?? 'none';
  const otpLength = entry?.otp_length ?? config?.auth.otp_length ?? null;
  // ولا رقمَ بلا مفتاحٍ منشور: بمفتاحٍ فارغٍ يُبنى رقمٌ بلا دولة — فالفراغُ يعطّل الإرسالَ ويُقال سببُه
  const e164 = dialCode === null ? '' : toE164(phone, dialCode);

  const requestChallenge = useCallback(
    (channel?: OtpChannel, mail?: string) => {
      // ما كتبه في خطوة الرمز هو بريدُه في الخطوة التالية — لا يُكتب مرّتين
      if (mail) setEmail(mail);
      return startSignupChallenge(e164, country, channel, mail ?? email);
    },
    [e164, country, email],
  );

  const [policyIds, setPolicyIds] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const consentOk = policyIds.length === 0 || agreed;

  const complete = looksComplete(phone, nationalLength);
  const phoneReady = complete && dialCode !== null;
  const ready = name.trim().length >= 2 && Boolean(photo) && Boolean(birth) && (cities === null ? false : cities.length === 0 || Boolean(city)) && consentOk;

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
    setKnown(null);
    // «ألهذا الرقم حسابٌ؟» قبل الرمز: رقمٌ له حسابٌ يذهب إلى الدخول **ولا رمزَ يُرسل له**. وسقوطُ الفحص يمضي إلى الرمز كما كان
    setBusy(true);
    try {
      const { status } = await checkSignupPhone(e164, country, deviceId());
      if (status !== 'new') {
        setKnown(status === 'registered' ? 'registered' : 'other_role');
        return;
      }
    } catch {
      // يمضي إلى الرمز كما كان
    } finally {
      sending.current = false;
      setBusy(false);
    }
    // مُحقِّقٌ مطفأ للطوارئ: الخلفيّةُ تقبل التسجيلَ بلا إثبات، فلا خطوةَ إثباتٍ تُعرض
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
      const opened = await registerAccount({
        phone: e164,
        name: name.trim(),
        country_code: country,
        verification_token: verificationToken,
        // ما وافق عليه بعينه — لا `true` تستنتج منها الخلفيّةُ شيئاً
        accepted_policy_ids: agreed ? policyIds : [],
        referral_code: invite.trim() ? invite.trim() : undefined,
        city_id: city || undefined,
        date_of_birth: birth || undefined,
        // رمزُ رابط التتبّع — للنتائج لا لصاحب الحساب، ويُرسل مرّةً ثمّ يُنسى
        source: pendingSource(),
      });
      forgetSource();
      signIn(opened);
      // الصورةُ بعد فتح الحساب — وثيقةٌ كغيرها تُراجَع؛ وفشلُ رفعها لا يُسقط التسجيل: تبقى «مطلوبة» في شبكة الوثائق
      if (photo) {
        try {
          const shrunk = await shrinkImage(photo);
          await uploadDocument('profile_photo', asUpload(shrunk.file));
        } catch {
          // تُرفع من شبكة الوثائق
        }
      }
      // الجلسةُ فُتحت ⇒ التطبيقُ يرسم «المركبة والوثائق» لمن لا مركبةَ له (`Shell`)
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'phone_has_other_role') {
        setKnown('other_role');
        setToken(undefined);
        setStep('phone');
        return;
      }
      if (caught instanceof ApiError) {
        const field = caught.field('field');
        const at: FieldName | null =
          field === 'name' || field === 'phone' || field === 'password' || field === 'referral_code' || field === 'date_of_birth' ? field : null;
        setFailure({ field: at, message: caught.message });
        // إثباتٌ استُهلك أو انتهى لا يُعاد استعماله (401): من الرقم من جديد
        if (caught.code === 'invalid_otp') {
          setToken(undefined);
          setStep('verify');
        } else if (at === 'phone' || caught.status === 401) {
          setToken(undefined);
          setStep('phone');
        } else if (at) setStep('details');
      } else {
        setFailure({ field: null, message: tr('تعذّر الاتصال بالخادم — أعد المحاولة') });
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (step === 'verify') {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-register-verify">
        <AuthHeader testID="register-header" title={tr('رمز التحقق')} step={2} total={SIGNUP_STEPS} onBack={() => setStep('phone')} />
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
            note={tr('التحقق من الرقم مرة واحدة عند التسجيل.')}
            outerError={failure?.field === null ? failure.message : null}
            busy={busy}
          />
        </ScrollView>
      </View>
    );
  }

  if (step === 'details') {
    const birthMissing = touched && !birth;
    const cityMissing = touched && !city && !cityState.failed && cities !== null && cities.length > 0;
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-register-details">
        <AuthHeader
          testID="register-header"
          title={tr('بياناتك الشخصية')}
          sub={tr('أدخل معلوماتك الشخصية')}
          step={3}
          total={SIGNUP_STEPS}
          onBack={() => setStep(method === 'none' ? 'phone' : 'verify')}
        />
        <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* الصورةُ إلزاميّةٌ للكابتن — يراها الراكبُ قبل الرحلة، وتُراجَع كوثيقة */}
          <Avatar file={photo} onPick={setPhoto} required invalid={touched && !photo} />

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

          {/* تاريخُ الميلاد إلزاميٌّ للكابتن الجديد — والحدُّ الأدنى للعمر من دولته، تقوله الخلفيّةُ بحقله */}
          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted}>
              {tr('تاريخ الميلاد')}
            </Txt>
            <DateBoxes testID="register-birth" label={tr('تاريخ الميلاد')} value={birth} onChange={setBirth} invalid={Boolean(errorOf('date_of_birth')) || birthMissing} />
            {(errorOf('date_of_birth') ?? (birthMissing ? tr('اختر تاريخ ميلادك.') : null)) ? (
              <Txt v="caption" color={ui.c.danger} accessibilityRole="alert" testID="register-birth-error">
                {errorOf('date_of_birth') ?? tr('اختر تاريخ ميلادك.')}
              </Txt>
            ) : null}
          </View>

          {/* قائمةٌ غائبةٌ تُعرض رسالةً وإعادةً، ولا تمنع التسجيل */}
          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted}>
              {tr('المدينة')}
            </Txt>
            <CityPick state={cityState} value={city || null} invalid={cityMissing} onChange={setCity} />
            {cityMissing ? (
              <Txt v="caption" color={ui.c.danger} accessibilityRole="alert" testID="register-city-error">
                {tr('اختر مدينتك من القائمة.')}
              </Txt>
            ) : null}
          </View>

          {/* رمزُ الدعوة — اختياريّ: من دعاه زميلٌ يكتب رمزَه، فتُسند الدعوةُ وتُستحقّ مكافأتُها */}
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
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-register">
      <AuthHeader testID="register-header" title={tr('رقم الهاتف')} sub={tr('أدخل رقم هاتفك للبدء بالتسجيل')} step={1} total={SIGNUP_STEPS} onBack={onLogin} />
      <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* «باقي X مقعد مؤسِّس» — من الإعداد، ولا يُرسم بلا حدٍّ مضبوط */}
        {founderSeats && founderSeats.open && founderSeats.remaining !== null ? (
          <View style={[styles.seats, { backgroundColor: ui.c.sunken }]} testID="founder-seats">
            <LineIcon name="trophy" size={18} color={ui.c.accent} />
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {tr('باقي {0} مقعد مؤسِّس', { 0: digits(String(founderSeats.remaining)) })}
            </Txt>
          </View>
        ) : null}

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
            setKnown(null);
          }}
          onOpenCountries={pick.open}
        />
        {pick.sheet}

        {known ? (
          <Banner
            tone="info"
            testID="register-known"
            text={
              known === 'registered'
                ? tr('هذا الرقمُ مسجّلٌ لديك في تطبيق الكابتن. ادخل برمزٍ يصل رقمك.')
                : tr('لك حسابٌ بهذا الرقم في تطبيق Taxo. ادخل برمزٍ يصل رقمك لتضيف ملفّ الكابتن إلى حسابك نفسِه.')
            }
          >
            <Press testID="register-known-login" label={tr('تسجيل الدخول')} onPress={onLogin} style={styles.link}>
              <Txt v="label" color={ui.c.accent} style={styles.strong}>
                {tr('تسجيل الدخول')}
              </Txt>
            </Press>
          </Banner>
        ) : null}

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
  seats: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 999, alignSelf: 'flex-start', paddingHorizontal: space.xl, paddingVertical: space.md },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
