// **الدخول**: ترحيبٌ ثمّ رقمٌ ثمّ رمز. حسابُ الزبون وحسابُ المتجر مستقلّان عن حساب الراكب، والرقمُ نفسُه مسموح (قرارُ المالك).
// والاسمُ يُسأل مرّةً واحدة، ممّن لا حسابَ له — فما بعده يناديه به.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Image, type ImageRequireSource, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@taxo/core';
import { PageGround, Press, useUi } from '@taxo/ui';

import { askCode, phoneCheck, signIn, signUp } from '../api/account';
import { ApiError, sayError } from '../api/client';
import { useFeedback } from '../kit/feedback';
import { ltr, mmss } from '../kit/format';
import { Mark, type MarkName } from '../kit/icons';
import { SIZE, useLook } from '../kit/look';
import { BlackBar, Brand, Cta, CtaDock, DOCK, PageHeader } from '../kit/parts';
import { N, T } from '../kit/text';
import { BigX, Ribbon } from '../kit/X';
import { deviceId } from '../state/device';
import { useAccount } from '../state/session';

/** `079 123 4567` و`+962 79…` و`79…` رقمٌ واحد */
function local(typed: string): string {
  const digits = typed.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '');
  return digits.replace(/^(00962|962)/, '').replace(/^0+/, '').slice(0, 9);
}
const valid = (phone: string) => /^7[789]\d{7}$/.test(phone);
const spaced = (phone: string) => [phone.slice(0, 2), phone.slice(2, 5), phone.slice(5)].filter(Boolean).join(' ');

type Step = 'welcome' | 'phone' | 'code';

interface Words {
  picture: ImageRequireSource;
  slogan: string;
  /** ما يفصل هذا الحسابَ عن غيره */
  own: string;
  nameHint: string;
  start?: string;
  phoneTitle?: string;
  /** ما يفعله من له حسابٌ من قبل */
  known?: string;
}

export function Auth(words: Words) {
  const [step, setStep] = useState<Step>('welcome');
  const [phone, setPhone] = useState('');
  const [isNew, setNew] = useState(false);
  const [resend, setResend] = useState(0);
  useEffect(() => {
    const held = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'welcome') return false;
      setStep(step === 'code' ? 'phone' : 'welcome');
      return true;
    });
    return () => held.remove();
  }, [step]);
  const ask = useCallback(async () => {
    const found = await phoneCheck(phone, deviceId());
    // رقمٌ له حسابُ راكبٍ أو كابتنٍ وحدَه حسابُ زبونٍ جديد: الأنواعُ مستقلّة
    const fresh = found.status !== 'registered';
    const sent = await askCode(phone, fresh);
    setNew(fresh);
    setResend(Date.now() + (sent.resend_after ?? 60) * 1000);
    setStep('code');
  }, [phone]);
  if (step === 'welcome') return <Welcome picture={words.picture} slogan={words.slogan} start={words.start} onStart={() => setStep('phone')} />;
  return (
    <PageGround style={styles.grow}>
      {step === 'phone' ? (
        <Phone own={words.own} title={words.phoneTitle} known={words.known} phone={phone} setPhone={setPhone} onBack={() => setStep('welcome')} onSend={ask} />
      ) : (
        <Code nameHint={words.nameHint} phone={phone} isNew={isNew} resendAt={resend} onAgain={ask} onBack={() => setStep('phone')} />
      )}
    </PageGround>
  );
}

function Welcome({ picture, slogan, start = 'ابدأ', onStart }: Pick<Words, 'picture' | 'slogan' | 'start'> & { onStart: () => void }) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const box = { w: width, h: height * 0.62 };
  const plate = Math.min(280, width * 0.72);
  return (
    <View style={[styles.grow, styles.clip, { backgroundImage: look.header }]}>
      <View style={[styles.ltr, { height: box.h }]} pointerEvents="none">
        <Ribbon box={box} width={82} length={1100} angle={40} paint={look.ribInk} shadow={look.ribShadow} />
        <Ribbon box={box} width={82} length={1100} angle={-40} paint={look.ribWhite} shadow={look.ribShadow} />
        <View style={{ position: 'absolute', left: (width - plate) / 2, top: (box.h - plate) / 2, width: plate, height: plate, borderRadius: plate / 2, boxShadow: look.plateShadow }}>
          <Image source={picture} style={{ width: plate, height: plate }} resizeMode="contain" accessible={false} />
        </View>
      </View>
      <View style={[styles.welcome, { paddingBottom: Math.max(insets.bottom, 12) + 96, backgroundImage: `linear-gradient(to top, ${ui.c.header[2]} 70%, transparent 100%)` }]}>
        <Brand size={26} />
        <T as="hero" color={ui.c.onHeader} accessibilityRole="header" style={styles.slogan}>
          {slogan}
        </T>
      </View>
      <View style={[styles.start, { bottom: Math.max(insets.bottom, 12) + 6 }]}>
        <Cta label={start} onPress={onStart} testID="welcome-start" />
      </View>
    </View>
  );
}

function Top({ title, body, captain, onBack }: { title: string; body: string; captain: number; onBack: () => void }) {
  const ui = useUi();
  return (
    <PageHeader onBack={onBack} tall>
      <View style={styles.hero}>
        <View style={styles.text}>
          <T as="hero" color={ui.c.onHeader} accessibilityRole="header">
            {title}
          </T>
          <T as="chip" color={ui.c.onHeader}>
            {body}
          </T>
        </View>
        <BigX store={1} captain={captain} art="bag" waiting={captain > 0 ? 'captain' : null} />
      </View>
    </PageHeader>
  );
}

function Fact({ icon, title, body }: { icon: MarkName; title: string; body?: string }) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={[styles.fact, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
        <Mark name={icon} size={20} />
      </View>
      <View style={styles.grow}>
        <T as="row">{title}</T>
        {body ? (
          <T as="small" color={ui.c.muted}>
            {body}
          </T>
        ) : null}
      </View>
    </View>
  );
}

function Phone({ own, title = 'رقم هاتفك', known, phone, setPhone, onBack, onSend }: { own: string; title?: string; known?: string; phone: string; setPhone: (value: string) => void; onBack: () => void; onSend: () => Promise<void> }) {
  const ui = useUi();
  const look = useLook();
  const { say } = useFeedback();
  const send = async () => {
    if (!valid(phone)) {
      say('اكتب رقماً أردنياً يبدأ بـ 77 أو 78 أو 79');
      return;
    }
    await onSend().catch((error: unknown) => say(sayError(error)));
  };
  return (
    <>
      <Top title={title} body="نرسل لك رمزاً برسالة" captain={0} onBack={onBack} />
      <BlackBar style={styles.phone}>
        <View style={[styles.country, { backgroundColor: look.barSoft }]}>
          <N size={15} color={look.onBar}>
            +962
          </N>
        </View>
        <TextInput
          value={spaced(phone)}
          onChangeText={(typed) => setPhone(local(typed))}
          onSubmitEditing={() => void send()}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          autoFocus
          placeholder="79 000 0000"
          placeholderTextColor="rgba(255,255,255,0.35)"
          cursorColor="#F05A28"
          selectionColor="#F05A28"
          accessibilityLabel="رقم الهاتف"
          maxFontSizeMultiplier={1.15}
          style={[styles.number, { color: look.onBar }]}
        />
      </BlackBar>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <Fact icon="shield" title="حساب مستقل" body={own} />
        {known ? <Fact icon="shop" title="مسجّل من قبل؟" body={known} /> : null}
        <T as="small" center color={ui.c.muted}>
          بالمتابعة توافق على الشروط وسياسة الخصوصية
        </T>
      </ScrollView>
      <CtaDock>
        <Cta label="أرسل الرمز" onPress={send} disabled={phone.length < 9} testID="phone-send" />
      </CtaDock>
    </>
  );
}

const DIGITS = 6;

function Code({ nameHint, phone, isNew, resendAt, onAgain, onBack }: { nameHint: string; phone: string; isNew: boolean; resendAt: number; onAgain: () => Promise<void>; onBack: () => void }) {
  const ui = useUi();
  const look = useLook();
  const { say } = useFeedback();
  const { enter } = useAccount();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [left, setLeft] = useState(0);
  const digits = useRef<TextInputInstance>(null);
  const named = useRef<TextInputInstance>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const every = setInterval(tick, 1000);
    return () => clearInterval(every);
  }, [resendAt]);
  const ready = code.length === DIGITS && (!isNew || name.trim().length >= 2);
  const check = async (typed = code) => {
    try {
      await enter(isNew ? await signUp(phone, name.trim(), typed) : await signIn(phone, typed));
    } catch (error) {
      say(sayError(error));
      if (error instanceof ApiError) {
        setCode('');
        digits.current?.focus();
      }
    }
  };
  const again = async () => {
    try {
      await onAgain();
      setCode('');
      say('أرسلنا رمزاً جديداً');
    } catch (error) {
      say(sayError(error));
    }
  };
  return (
    <>
      <Top title="أدخل الرمز" body={`أرسلناه إلى ${ltr(spaced(phone))}`} captain={0.6} onBack={onBack} />
      <BlackBar style={styles.codeBar}>
        <Pressable style={styles.cells} onPress={() => digits.current?.focus()} accessible={false}>
          {Array.from({ length: DIGITS }, (_unused, i) => (
            <View key={i} style={[styles.cell, { backgroundColor: 'rgba(255,255,255,0.1)' }, i === code.length ? styles.here : null]}>
              <N size={19} color={look.onBar}>
                {code[i] ?? ''}
              </N>
            </View>
          ))}
        </Pressable>
        <TextInput
          ref={digits}
          value={code}
          onChangeText={(typed) => {
            const next = local6(typed);
            setCode(next);
            if (next.length === DIGITS) {
              if (isNew && name.trim().length < 2) named.current?.focus();
              else void check(next);
            }
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          autoFocus
          maxLength={DIGITS}
          caretHidden
          accessibilityLabel="رمز التحقق من ستة أرقام"
          style={styles.hidden}
        />
      </BlackBar>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {isNew ? (
          <View style={[styles.field, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
            <T as="tiny" color={ui.c.muted}>
              اسمك
            </T>
            <TextInput
              ref={named}
              value={name}
              onChangeText={setName}
              maxLength={60}
              autoComplete="name"
              placeholder={nameHint}
              placeholderTextColor={ui.c.muted}
              cursorColor={ui.c.accent}
              accessibilityLabel="اسمك"
              returnKeyType="done"
              onSubmitEditing={() => (ready ? void check() : undefined)}
              style={[styles.input, { color: ui.c.text }]}
            />
          </View>
        ) : null}
        {left > 0 ? (
          <Fact icon="clock" title={`رمز جديد بعد ${ltr(mmss(left))}`} />
        ) : (
          <Press label="أرسل رمزاً جديداً" onPress={again}>
            <Fact icon="again" title="أرسل رمزاً جديداً" />
          </Press>
        )}
        <Fact icon="shield" title="لا تعطِ الرمز لأحد" body="موظفو TAXO لا يطلبونه أبداً" />
      </ScrollView>
      <CtaDock>
        <Cta label="تحقّق" onPress={() => check()} disabled={!ready} testID="code-check" />
      </CtaDock>
    </>
  );
}

function local6(typed: string): string {
  return typed
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '')
    .slice(0, DIGITS);
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  clip: { overflow: 'hidden' },
  ltr: { direction: 'ltr', width: '100%' },
  welcome: { position: 'absolute', start: 0, end: 0, bottom: 0, paddingTop: 90, paddingHorizontal: 26, alignItems: 'flex-start' },
  slogan: { fontSize: 30, lineHeight: 45, marginTop: 12 },
  start: { position: 'absolute', start: SIZE.page, end: SIZE.page },
  hero: { height: 168, marginHorizontal: 16 },
  text: { position: 'absolute', start: 0, top: 10, width: '56%', gap: 6, zIndex: 3 },
  // الرقمُ يُقرأ من اليسار في كلِّ لغة
  phone: { direction: 'ltr', paddingLeft: 7, paddingRight: 22 },
  country: { height: 46, borderRadius: 23, paddingHorizontal: 15, justifyContent: 'center' },
  number: { flex: 1, height: SIZE.bar, padding: 0, fontFamily: fonts.num, fontSize: 21, textAlign: 'left' },
  codeBar: { direction: 'ltr', justifyContent: 'center', paddingHorizontal: 8 },
  cells: { flexDirection: 'row', gap: 7 },
  cell: { width: 44, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  here: { borderWidth: 2, borderColor: '#F05A28' },
  hidden: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.011, color: 'transparent' },
  body: { paddingHorizontal: SIZE.page, paddingTop: 16, paddingBottom: DOCK, gap: 12 },
  fact: { minHeight: 60, borderRadius: 26, paddingHorizontal: 14, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 12 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  field: { borderRadius: 22, paddingHorizontal: 18, paddingTop: 9 },
  input: { height: 40, padding: 0, fontFamily: fonts.semibold, fontSize: 16, textAlign: 'right' },
});
