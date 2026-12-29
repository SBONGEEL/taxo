// **«الإعدادات»** (`/account/settings`) بمنطق `screens/t2/SettingsT2.tsx` و`useCaptainSettings` ونصوصِهما حرفاً، وبترتيب المالك (١٥/١٢): ما يخصّ
// العملَ أوّلاً — الاستقبال، فتنبيهُ الطلب، فالملاحة — ثمّ الأصوات، فالمظهر، فاللغة والمدينة، فالحساب، فالمساعدة.
//
// **كلُّ مفتاحٍ هنا يفعل ما يقول**: تفضيلاتُ الجهاز تُكتب في مخزنها نفسِه (`driving-prefs` · `sound` · `launcher` · `crash-reports`)، وما في الحساب
// يُحفظ في الخادم بأبوابه (`updateDriver` · `/drivers/me/serves-lower` · `/me/notification-preferences` · `/drivers/me/city`) — وعند الرفض يعود
// المعروضُ إلى ما في الملفّ.
//
// **ما لم يُبنَ بعدُ**: الفقاعةُ والودجت والنصُّ الكبير والتباينُ العالي والسِمةُ الورديّة وصفحةُ الخدمة النسائيّة و«جولة في التطبيق» وسوقُ
// التجربة — لا صفَّ لما لا يوجد في هذه النسخة، وما له صفٌّ ولم يُبنَ بابُه يقول «قريباً».

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, setDisplayChoice, space, useDisplayChoices } from '@taxo/core';
import { Button, Chip, Field, IconButton, LineIcon, type LineName, OrangeHeader, Press, Sheet, Toggle, Txt, openAppTour, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import {
  type ServesLower,
  citiesOf,
  getNotificationPreferences,
  getServesLower,
  setMyCity,
  setNotificationPreferences,
  setNotificationTone,
  updateMyLanguage,
  setServesLower,
  updateDriver,
} from '@/api/endpoints';
import type { CatalogCity, GenderPreference } from '@/api/types';
import { biometryLabel } from '@/lib/biometric';
import { useCountryConfig, useFeature } from '@/lib/config';
import { crashReportsEnabled, setCrashReportsEnabled } from '@/lib/crash-reports';
import { useDriver } from '@/lib/driver';
import { NAV_APPS, type NavApp, autoAcceptEnabled, navApp, setAutoAccept, setNavApp } from '@/lib/driving-prefs';
import { LANGUAGES, LANGUAGE_NAME, type Language, language, setLanguage, tr } from '@/lib/i18n';
import { offerSpeechChosen, setOfferSpeech } from '@/lib/launcher';
import { alertsAvailable, permissionStatus, setNativeOfferTone, setSilentRing, testOfferTone } from '@/lib/offer-alert';
import { hasCliqPayout } from '@/lib/payout';
import { PREFERENCE_LABEL } from '@/lib/rideFormat';
import { useSession } from '@/lib/session';
import { shareApp, shareNote } from '@/lib/share-app';
import { useShellAllows } from '@/lib/shell-features';
import {
  type RingTone,
  effectiveTone,
  guidanceSoundEnabled,
  offerSoundEnabled,
  otherSoundsEnabled,
  play,
  preview,
  setGuidanceSoundEnabled,
  setOfferAlways,
  setOfferSoundEnabled,
  setOtherSoundsEnabled,
  setSoundsEnabled,
  setTone,
  soundsEnabled,
} from '@/lib/sound';
import { digits } from '@/lib/utils';
import { zoneNote } from '@/lib/zone';

import { type ThemeChoice, useAppearance } from '../appearance';
import { type NearbyPref, getNearbyPref, setNearbyPref } from '../nearby/api';
import { womenTheme } from '../women-theme';
import { BubbleSettings } from './BubbleSettings';
import { WidgetRow } from './WidgetRow';

/** مفتاحُ السوق لـ«نغمة الإشعارات» (`components/NotificationTones`) */
const TONES_FLAG = 'notification_tones_enabled';

/** أسماءُ النغمات كما في `components/NotificationTones` */
const TONE_LABEL: Record<RingTone, string> = {
  default: 'الافتراضيّة (TAXO بيب بيب)',
  s2_1: 'نغمة 1',
  s2_2: 'نغمة 2',
  s2_3: 'نغمة 3',
  s2_4: 'نغمة 4',
  s2_5: 'الافتراضيّة (TAXO بيب بيب)',
  s1_1: 'نغمة 5',
  s1_2: 'نغمة 6',
  s1_3: 'نغمة 7',
  vibrate: 'اهتزاز فقط',
};

const MODES: readonly ThemeChoice[] = ['auto', 'light', 'dark'];

function applyDriverTone(tone: string, on: boolean): void {
  setNativeOfferTone(tone === 'vibrate' ? 'default' : tone);
  setOfferAlways(on);
}

interface SettingsProps {
  onBack: () => void;
  /** بابٌ لم يُبنَ بعد — يُقال باسمه */
  /** صفحةُ «الخدمة النسائية» — للكابتنة حيث الخدمةُ مشتعلة */
  onWomen: () => void;
}

/** **تُحفظ في الحساب ثمّ يُعاد تشغيلُ التطبيق** — وإن تعثّر الحفظُ بُدّلت على هذا الجهاز كما في الأصل */
function changeLanguage(next: Language) {
  if (next === language) return;
  void updateMyLanguage(next)
    .catch(() => undefined)
    .finally(() => setLanguage(next));
}

export function Settings({ onBack, onWomen }: SettingsProps) {
  const ui = useUi();
  const appearance = useAppearance();
  const women = womenTheme.use();
  const { profile, refresh } = useDriver();
  const { user, biometry, setBiometric } = useSession();
  const display = useDisplayChoices();
  const code = user?.country_code;
  const country = useCountryConfig(code);
  const womenService = useFeature(code, 'women_service_enabled');
  const airport = useFeature(code, 'airport_enabled');
  const widgetsPlus = useFeature(code, 'driver_widgets_plus');
  const bubbleRadial = useFeature(code, 'bubble_radial_menu');
  const bubbleGoal = useFeature(code, 'bubble_goal_ring');
  const bubbleVoice = useFeature(code, 'voice_offer_answer');
  const female = user?.gender === 'female';
  const preference: GenderPreference = profile?.driver.gender_preference ?? 'any';
  const acceptsAirport = profile?.driver.accepts_airport ?? false;
  // «٢٢:٠٠ – ٠٨:٠٠» — و`null` تبقى فراغاً لا صفراً
  const quietHours = country?.quiet_hours_start && country.quiet_hours_end ? `${digits(country.quiet_hours_start)} – ${digits(country.quiet_hours_end)}` : null;

  // ——— مفاتيحُ السوق لما يظهر
  const guidanceReady = country?.features.next_instruction_enabled === true;
  const tonesShell = useShellAllows(TONES_FLAG);
  const tonesOn = country?.features[TONES_FLAG] === true && tonesShell;
  const speechShell = useShellAllows('offer_tts');
  const speechReady = country?.features.offer_tts === true && speechShell;

  // ——— تفضيلاتُ الجهاز: تُقرأ مرّةً وتُكتب مع كلِّ تبديل
  const [nearby, setNearby] = useState<NearbyPref | null>(null);
  const [savingNearby, setSavingNearby] = useState(false);
  useEffect(() => {
    getNearbyPref()
      .then(setNearby)
      .catch(() => undefined);
  }, []);
  const [autoAccept, setAutoAcceptState] = useState(autoAcceptEnabled);
  const [nav, setNavState] = useState<NavApp>(navApp);
  const [picking, setPicking] = useState(false);
  const [guidance, setGuidanceState] = useState(guidanceSoundEnabled);
  const [speech, setSpeechState] = useState(offerSpeechChosen);
  const [sounds, setSounds] = useState(soundsEnabled);
  const [otherSounds, setOtherSounds] = useState(otherSoundsEnabled);
  const [offerSound, setOfferSound] = useState(offerSoundEnabled);
  const [crashReports, setCrashReports] = useState(crashReportsEnabled);

  // ——— ما في الحساب
  const [marketing, setMarketing] = useState<boolean | null>(null);
  const [tones, setTones] = useState<RingTone[] | null>(null);
  const [tone, setToneState] = useState<RingTone>('default');
  const [savingTone, setSavingTone] = useState(false);
  const [toneError, setToneError] = useState<string | null>(null);
  const [lower, setLower] = useState<ServesLower | null>(null);
  const [savingLower, setSavingLower] = useState<string | null>(null);
  const [lowerError, setLowerError] = useState<string | null>(null);
  const [savingPreference, setSavingPreference] = useState(false);
  const [savingAirport, setSavingAirport] = useState(false);
  const [alias, setAlias] = useState('');
  const [savingAlias, setSavingAlias] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ——— رنينُ الطلب في الوضع الصامت: الحزمةُ مصدرُ الحال، تُسأل عند الفتح
  const [silentRing, setSilentRingState] = useState<boolean | null>(null);
  const [testing, setTesting] = useState(false);
  useEffect(() => {
    if (!alertsAvailable()) return;
    void permissionStatus().then((status) => setSilentRingState(status?.silentRing ?? null));
  }, []);

  useEffect(() => {
    let cancelled = false;
    getNotificationPreferences()
      .then((prefs) => {
        if (cancelled) return;
        setMarketing(prefs.marketing_push_enabled);
        setTones(((prefs.tones ?? []) as RingTone[]).filter((each) => each in TONE_LABEL));
        setToneState((prefs.notification_tone ?? 'default') as RingTone);
      })
      .catch(() => {
        if (cancelled) return;
        setMarketing(null);
        setTones([]);
      });
    void getServesLower()
      .then((state) => !cancelled && setLower(state))
      .catch(() => !cancelled && setLower(null));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setAlias(profile?.driver.cliq_alias ?? '');
  }, [profile?.driver.cliq_alias]);

  const said = (caught: unknown, fallback: string) => (caught instanceof ApiError ? caught.message : fallback);

  async function flipMarketing() {
    if (marketing === null) return;
    const next = !marketing;
    setMarketing(next); // تفاؤليٌّ: المفتاح يتحرّك تحت الإصبع
    setError(null);
    try {
      await setNotificationPreferences(next);
    } catch (caught) {
      setMarketing(!next);
      setError(said(caught, tr('تعذّر حفظ التفضيل')));
    }
  }

  async function pickTone(next: RingTone) {
    if (savingTone || next === tone) return;
    const before = tone;
    setToneState(next);
    setSavingTone(true);
    setToneError(null);
    try {
      await setNotificationTone(next);
      setTone(effectiveTone(next));
      applyDriverTone(effectiveTone(next), true);
    } catch {
      setToneState(before);
      setToneError(tr('تعذّر حفظ النغمة — حاول مرّةً أخرى.'));
    } finally {
      setSavingTone(false);
    }
  }

  async function saveAlias() {
    setSavingAlias(true);
    setError(null);
    setDone(null);
    try {
      await updateDriver({ cliq_alias: alias.trim() });
      await refresh();
      setDone(tr('حُفظ ✓'));
    } catch (caught) {
      setError(said(caught, tr('تعذّر الحفظ')));
    } finally {
      setSavingAlias(false);
    }
  }

  /** الحفظُ فوريّ: خيارٌ من ثلاثة لا نصٌّ يُكتب — وعند الفشل يعود المعروضُ إلى ما في الملفّ */
  async function savePreference(next: GenderPreference) {
    if (next === preference) return;
    setSavingPreference(true);
    setError(null);
    setDone(null);
    try {
      await updateDriver({ gender_preference: next });
      await refresh();
      setDone(tr('حُفظ ✓'));
    } catch (caught) {
      setError(said(caught, tr('تعذّر الحفظ')));
    } finally {
      setSavingPreference(false);
    }
  }

  /** «طلبات المطار» بيده وحدَه — وعند الفشل يبقى المعروضُ ما في الملفّ */
  async function toggleAirport() {
    setSavingAirport(true);
    setError(null);
    setDone(null);
    try {
      await updateDriver({ accepts_airport: !acceptsAirport });
      await refresh();
    } catch (caught) {
      setError(said(caught, tr('تعذّر الحفظ')));
    } finally {
      setSavingAirport(false);
    }
  }

  function toggleBiometric() {
    if (!biometry) return;
    setBioError(null);
    // الرفضُ يُقال ولا يُقلب مفتاحاً: مفتاحٌ يبدو مشتعلاً وهو مطفأٌ يجعل الكابتنَ يظنّ أن له باباً لا يُفتح
    void setBiometric(!biometry.enabled).catch((caught: unknown) => {
      setBioError(caught instanceof Error ? caught.message : tr('تعذّر تفعيل الدخول بالبصمة'));
    });
  }

  const cliq = hasCliqPayout(code);
  const accountGroup = biometry?.native === true || biometry?.available === true || cliq;
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const navLabel = NAV_APPS.find((app) => app.value === nav)?.label ?? '';

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-settings">
      <OrangeHeader testID="settings-header">
        <View style={styles.head}>
          <IconButton testID="settings-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="settings-title">
            {tr('الإعدادات')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="settings-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        {done ? (
          <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} testID="settings-done">
            <LineIcon name="check" size={18} color={ui.c.success} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {done}
            </Txt>
          </View>
        ) : null}

        <Group label={tr('استقبال الطلبات')} />
        <View style={card}>
          <SwitchRow
            testID="settings-auto-accept"
            icon="power"
            title={tr('قبول تلقائي للطلبات القريبة')}
            hint={tr('أقل من 1 كم فقط — والتطبيقُ مفتوح')}
            on={autoAccept}
            onToggle={() => {
              setAutoAccept(!autoAccept);
              setAutoAcceptState(!autoAccept);
            }}
          />
          {/* «طلب قريب» وهو غيرُ متّصل — حيث الخدمةُ مشتعلةٌ في سوقه */}
          {nearby?.available ? (
            <SwitchRow
              testID="settings-nearby"
              icon="bell"
              title={ui.pick('أخبرني بالطلبات القريبة وأنا غير متصل', 'M’informer des demandes proches quand je suis hors ligne')}
              hint={ui.pick('يصلك إشعار هادئ حين يوجد طلب قريب ولا يوجد كابتن متصل', 'Une notification discrète quand une demande est proche et qu’aucun capitaine n’est en ligne')}
              on={nearby.enabled}
              disabled={savingNearby}
              onToggle={() => {
                setSavingNearby(true);
                setNearbyPref(!nearby.enabled)
                  .then(setNearby)
                  .catch(() => undefined)
                  .finally(() => setSavingNearby(false));
              }}
            />
          ) : null}
          {/* «الأعلى يأخذ الأدنى» باختيار الكابتن — في النمط أ وحدَه */}
          {lower !== null && lower.mode === 'choice'
            ? (lower.choices ?? []).map((choice) => (
                <SwitchRow
                  key={choice.key}
                  testID={`settings-lower-${choice.key}`}
                  icon="swap"
                  title={tr('استقبل طلبات {0} أيضاً', { 0: choice.name })}
                  hint={tr('بأجرة {0} كما سُعّرت للراكب، وتظهر الفئةُ والأجرة على بطاقة الطلب قبل القبول.', { 0: choice.name })}
                  on={choice.enabled}
                  disabled={savingLower !== null}
                  onToggle={() => {
                    setSavingLower(choice.key);
                    setLowerError(null);
                    void setServesLower(choice.key, !choice.enabled)
                      .then(setLower)
                      .catch(() => setLowerError(tr('تعذّر حفظ الاختيار')))
                      .finally(() => setSavingLower(null));
                  }}
                />
              ))
            : null}
          {lowerError ? (
            <Txt v="caption" color={ui.c.danger} testID="settings-lower-error">
              {lowerError}
            </Txt>
          ) : null}
          {/* «طلبات المطار» — مفتاحٌ على ملفّه حيث «المطار» مشتعلٌ في سوقه، و«قريباً» حيث لا */}
          {airport ? (
            <SwitchRow
              testID="settings-airport"
              icon="plane"
              title={tr('طلبات المطار')}
              hint={tr('تصلك رحلاتٌ من المطار وإليه، ومعها رسمُ المطار لك كاملاً. مطفأةٌ حتى تُشعلها.')}
              on={acceptsAirport}
              disabled={savingAirport}
              onToggle={() => void toggleAirport()}
            />
          ) : (
            <SoonRow testID="settings-airport-soon" icon="plane" title={tr('طلبات المطار')} />
          )}
          {/* وللكابتنة صفُّ «الخدمة النسائية» إلى صفحتها */}
          {womenService && female ? (
            <Press testID="settings-women" label={tr('الخدمة النسائية')} onPress={onWomen} style={styles.row}>
              <Tile icon="group" />
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('الخدمة النسائية')}
                </Txt>
                <Txt v="caption" color={ui.c.muted} testID="settings-women-hint">
                  {`${tr('تستقبلين:')} ${PREFERENCE_LABEL[preference]}`}
                </Txt>
              </View>
              <LineIcon name="forward" size={16} color={ui.c.muted} />
            </Press>
          ) : null}
          {/* تفضيلُ جنس الركاب — دائمٌ لا لكلِّ رحلة، ولا يظهر والخدمةُ مطفأةٌ في دولته */}
          {womenService && !female ? (
            <View style={styles.tall} testID="settings-preference">
              <View style={styles.row}>
                <Tile icon="account" />
                <View style={styles.grow}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('من أُقلّ')}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {tr('يسري على كل الطلبات حتى تغيّره. وتضييقُه يقلّل ما يصلك منها.')}
                  </Txt>
                </View>
              </View>
              <View style={styles.chips}>
                {(
                  [
                    { value: 'any', label: tr('الجميع') },
                    { value: 'female', label: tr('النساء فقط') },
                    { value: 'male', label: tr('الرجال فقط') },
                  ] as const
                ).map((option) => (
                  <Chip
                    key={option.value}
                    testID={`settings-preference-${option.value}`}
                    label={option.label}
                    selected={preference === option.value}
                    onPress={savingPreference ? undefined : () => void savePreference(option.value)}
                  />
                ))}
              </View>
              {/* شرحُ المطابقة — يجيب «لماذا قلّت طلباتي؟» */}
              <View style={[styles.explain, { backgroundColor: ui.c.sunken }]}>
                <Txt v="caption" color={ui.c.text} style={styles.strong}>
                  {tr('كيف تعمل المطابقة')}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {tr('تصلك الرحلة فقط إذا قبِل تفضيلُ الراكب جنسَك، وقبِل تفضيلُك جنسَه — الاتجاهان معاً. فراكبٌ اختار «الجميع» لن تصله رحلتُك إن كان تفضيلُك «النساء فقط».')}
                </Txt>
              </View>
            </View>
          ) : null}
        </View>

        <Group label={tr('تنبيه الطلب الوارد')} />
        <View style={card}>
          {/* مع «نغمة الإشعارات» يرنّ الطلبُ دائماً: يُختار صوتُه ولا يُسكت، فمفتاحُ إسكاته يُخفى */}
          {tonesOn ? (
            tones !== null && tones.length > 0 ? (
              <View style={styles.tall} testID="settings-tones">
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('نغمة الإشعارات')}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {tr('طلبُ الرحلة يرنّ دائماً وأنت متّصل بنغمة «TAXO بيب بيب» — والنغمةُ التي تختارها لبقيّة الإشعارات.')}
                </Txt>
                {tones.map((each) => (
                  <View key={each} style={styles.row}>
                    <Press
                      testID={`settings-tone-${each}`}
                      label={tr(TONE_LABEL[each])}
                      role="switch"
                      onPress={savingTone ? undefined : () => void pickTone(each)}
                      outerStyle={styles.grow}
                      style={styles.pick}
                    >
                      <View style={[styles.radio, { borderColor: tone === each ? ui.c.accent : ui.c.line }]}>
                        {tone === each ? <View style={[styles.dot, { backgroundColor: ui.c.accent }]} /> : null}
                      </View>
                      <Txt v="label" color={ui.c.text} style={styles.grow}>
                        {tr(TONE_LABEL[each])}
                      </Txt>
                    </Press>
                    <IconButton testID={`settings-tone-${each}-play`} icon="bell" label={tr('استمع إلى {0}', { 0: tr(TONE_LABEL[each]) })} onPress={() => preview(each)} />
                  </View>
                ))}
                {toneError ? (
                  <Txt v="caption" color={ui.c.danger} testID="settings-tone-error">
                    {toneError}
                  </Txt>
                ) : null}
              </View>
            ) : null
          ) : (
            <SwitchRow
              testID="settings-offer-sound"
              icon="bell"
              title={tr('نغمة الطلب الوارد')}
              hint={tr('تعمل حتى لو أطفأت الأصوات العامة — إطفاؤها من هنا وحده، وقد تفوتك طلبات.')}
              on={offerSound}
              onToggle={() => {
                const next = !offerSound;
                setOfferSoundEnabled(next);
                setOfferSound(next);
                if (next) play('offer');
              }}
            />
          )}
          {silentRing !== null ? (
            <>
              <SwitchRow
                testID="settings-silent-ring"
                icon="bell"
                title={tr('رنين الطلب حتى في الوضع الصامت')}
                hint={tr('وأنت متّصل يرنّ الطلبُ ولو كان الهاتفُ صامتاً أو على الاهتزاز. أطفئه ليتبع الطلبُ وضعَ هاتفك.')}
                on={silentRing}
                onToggle={() => {
                  const next = !silentRing;
                  setSilentRingState(next);
                  void setSilentRing(next);
                }}
              />
              <Press
                testID="settings-test-tone"
                label={tr('جرّب النغمة')}
                disabled={testing}
                onPress={() => {
                  setTesting(true);
                  void testOfferTone().finally(() => setTimeout(() => setTesting(false), 7_000));
                }}
                style={styles.row}
              >
                <Tile icon="bell" />
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                  {tr('جرّب النغمة')}
                </Txt>
              </Press>
            </>
          ) : null}
          {speechReady ? (
            <SwitchRow
              testID="settings-speech"
              icon="mic"
              title={tr('انطق الطلب')}
              hint={tr('يقرأ الهاتفُ الطلبَ بالعربيّة بعد الرنّة: الأجرة والمسافة ومكان الالتقاط.')}
              on={speech}
              onToggle={() => {
                setOfferSpeech(!speech);
                setSpeechState(!speech);
              }}
            />
          ) : null}
        </View>

        {bubbleRadial || bubbleGoal || bubbleVoice ? (
          <>
            <Group label={tr('الفقاعة')} />
            <View style={card}>
              <BubbleSettings radial={bubbleRadial} goalOn={bubbleGoal} voiceOn={bubbleVoice} />
            </View>
          </>
        ) : null}

        <Group label={tr('الملاحة')} />
        <View style={card}>
          <Press testID="settings-nav" label={tr('تطبيق الملاحة')} onPress={() => setPicking(true)} style={styles.row}>
            <Tile icon="nav" />
            <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
              {tr('تطبيق الملاحة')}
            </Txt>
            <Txt v="label" color={ui.c.muted} testID="settings-nav-value">
              {navLabel}
            </Txt>
            <LineIcon name="forward" size={16} color={ui.c.muted} />
          </Press>
          {guidanceReady ? (
            <SwitchRow
              testID="settings-guidance"
              icon="mic"
              title={tr('صوت الإرشاد')}
              hint={tr('نغمة قصيرة قبل كل منعطف بنحو 150 م، وأنت تقود على خريطة TAXO.')}
              on={guidance}
              onToggle={() => {
                const next = !guidance;
                setGuidanceSoundEnabled(next);
                setGuidanceState(next);
                // يسمعها مرّةً حين يُشعلها — فيعرفها على الطريق
                if (next) play('turn');
              }}
            />
          ) : (
            <SoonRow testID="settings-guidance-soon" icon="mic" title={tr('صوت الإرشاد')} />
          )}
        </View>

        <Group label={tr('الإشعارات والأصوات')} />
        <View style={card}>
          <SwitchRow
            testID="settings-sounds"
            icon="bell"
            title={tr('أصوات التطبيق')}
            hint={tr('المفتاحُ الأعلى — إطفاؤه يُسكت كلَّ شيءٍ عدا نغمة الطلب.')}
            on={sounds}
            onToggle={() => {
              const next = !sounds;
              setSoundsEnabled(next);
              setSounds(next);
              if (next) play('notify');
            }}
          />
          <SwitchRow
            testID="settings-other-sounds"
            icon="rides"
            title={tr('أصوات الرحلة والإشعارات')}
            hint={tr('بدءُ الرحلة والوصولُ والإنهاءُ والتحصيلُ ودخولُ المال والإشعارات — دون نغمة الطلب.')}
            on={otherSounds}
            onToggle={() => {
              const next = !otherSounds;
              setOtherSoundsEnabled(next);
              setOtherSounds(next);
              if (next) play('rideCompleted');
            }}
          />
          <SwitchRow
            testID="settings-marketing"
            icon="offers"
            title={tr('إشعارات العروض والحملات')}
            hint={tr('إطفاؤها لا يمنع إشعارات الطلبات والرحلات إطلاقاً')}
            on={marketing === true}
            disabled={marketing === null}
            onToggle={() => void flipMarketing()}
          />
          {/* ساعاتُ الهدوء تُقرأ من إعداد السوق لا تُكتب هنا — فبلا سهمٍ يَعِد بتحرير */}
          <View style={styles.row} testID="settings-quiet">
            <Tile icon="moon" />
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('ساعات الهدوء للعروض')}
              </Txt>
              {/* القيمةُ على سطرها تحت العنوان: بجانب النصّ كانت تضيّق الشرحَ إلى خمسة أسطر (S21، 2108) */}
              {quietHours ? (
                <Txt v="label" color={ui.c.text} style={styles.num} testID="settings-quiet-value">
                  {quietHours}
                </Txt>
              ) : null}
              <Txt v="caption" color={ui.c.muted}>
                {zoneNote(country?.quiet_hours_timezone)}
                {tr('تخص الحملات التسويقية وحدها — بطاقة الطلب تصلك في أي وقت.')}
              </Txt>
            </View>
          </View>
        </View>

        <Group label={tr('المظهر والعرض')} />
        <View style={card}>
          <View style={styles.tall} testID="settings-appearance">
            <View style={styles.row}>
              <Tile icon={appearance.choice === 'light' ? 'sun' : 'moon'} />
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('المظهر')}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {appearance.choice === 'auto' ? tr('داكنٌ من السادسة مساءً إلى السادسة صباحاً') : appearance.choice === 'light' ? tr('فاتح دائماً') : tr('داكن دائماً')}
                </Txt>
              </View>
            </View>
            <View style={styles.chips}>
              {MODES.map((mode) => (
                <Chip
                  key={mode}
                  testID={`settings-appearance-${mode}`}
                  label={mode === 'auto' ? tr('تلقائي') : mode === 'light' ? tr('فاتح') : tr('داكن')}
                  selected={appearance.choice === mode}
                  onPress={() => appearance.setChoice(mode)}
                />
              ))}
            </View>
          </View>
        </View>

        {women.available ? (
          <View style={card}>
            <SwitchRow
              testID="settings-women-theme"
              icon="group"
              title={tr('السِمة الوردية')}
              hint={tr('هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك.')}
              on={women.on}
              onToggle={() => womenTheme.set(!women.on)}
            />
          </View>
        ) : null}

        {display.allowed ? (
          <View style={card}>
            <SwitchRow testID="settings-big-text" icon="search" title={tr('نص كبير')} hint={tr('يكبّر كلَّ نصوص التطبيق ليُقرأ أسهل.')} on={display.big} onToggle={() => setDisplayChoice('big', !display.big)} />
            <SwitchRow testID="settings-contrast" icon="sun" title={tr('تباين عالٍ')} hint={tr('يجعل النصوصَ الباهتة والحوافَّ أوضح.')} on={display.contrast} onToggle={() => setDisplayChoice('contrast', !display.contrast)} />
          </View>
        ) : null}

        <WidgetRow kind="status" enabled={widgetsPlus} body={tr('حالتك واشتراكك على الشاشة الرئيسيّة بلمسة.')} />

        <Group label={tr('اللغة والمدينة')} />
        <View style={card}>
          <View style={styles.row} testID="settings-language">
            <Tile icon="chat" />
            <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
              {tr('اللغة')}
            </Txt>
            {/* تُحفظ في الحساب (بها تُكتب إشعاراتُه) ثمّ يُعاد تشغيلُ التطبيق — وتعثّرُ الحفظ لا يمنع التبديل على هذا الجهاز */}
            <View style={styles.langs}>
              {LANGUAGES.map((code) => (
                <Chip key={code} testID={`settings-language-${code}`} label={LANGUAGE_NAME[code]} selected={language === code} onPress={() => changeLanguage(code)} />
              ))}
            </View>
          </View>
          {code ? <CityRow country={code} current={profile?.driver.city_id ?? null} save={async (cityId) => {
            await setMyCity(cityId);
            await refresh();
          }} /> : null}
        </View>

        {accountGroup ? (
          <>
            <Group label={tr('الحساب والدخول')} />
            <View style={card}>
              {cliq ? (
                <View style={styles.tall} testID="settings-cliq">
                  <View style={styles.row}>
                    <Tile icon="cash" />
                    <View style={styles.grow}>
                      <Txt v="label" color={ui.c.text} style={styles.strong}>
                        {tr('حساب CliQ للسحب')}
                      </Txt>
                      <Txt v="caption" color={ui.c.muted}>
                        {tr('عليه تستلم تحويلات السحب — تأكد من مطابقته لبنكك.')}
                      </Txt>
                    </View>
                  </View>
                  <Field
                    testID="settings-cliq-alias"
                    label={tr('اسم كليك المستعار')}
                    placeholder="ABUMOHD"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    value={alias}
                    onChangeText={setAlias}
                  />
                  <Button
                    testID="settings-cliq-save"
                    kind="soft"
                    size="md"
                    label={tr('حفظ')}
                    busy={savingAlias}
                    disabled={savingAlias || alias.trim() === (profile?.driver.cliq_alias ?? '')}
                    onPress={saveAlias}
                  />
                </View>
              ) : null}
              {/* الدخولُ السريع لمن يملكه، وسطرٌ يقول ما يفعله من لا يملكه */}
              {biometry?.native && !biometry.available ? (
                <View style={styles.row} testID="settings-bio-hint">
                  <Tile icon="lock" />
                  <View style={styles.grow}>
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {tr('الدخول السريع')}
                    </Txt>
                    <Txt v="caption" color={ui.c.muted}>
                      {tr('فعّل قفل الشاشة وبصمة إصبع في إعدادات جهازك. وبصمة الوجه في أجهزة سامسونج لا تفتح هذه الميزة.')}
                    </Txt>
                  </View>
                </View>
              ) : null}
              {biometry?.available ? (
                <>
                  <SwitchRow
                    testID="settings-bio"
                    icon="lock"
                    title={tr('الدخول بـ{0}', { 0: biometryLabel(biometry.kind) })}
                    hint={tr('يفتح جلستك المحفوظة على هذا الجهاز. ويبقى بعد تسجيل الخروج، ويُمحى بـ«الدخول بحساب آخر».')}
                    on={biometry.enabled}
                    onToggle={toggleBiometric}
                  />
                  {bioError ? (
                    <Txt v="caption" color={ui.c.danger} testID="settings-bio-error">
                      {bioError}
                    </Txt>
                  ) : null}
                </>
              ) : null}
            </View>
          </>
        ) : null}

        <Group label={tr('المساعدة والخصوصيّة')} />
        <View style={card}>
          <Press testID="settings-tour" label={tr('جولة في التطبيق')} onPress={openAppTour} style={styles.row}>
            <Tile icon="help" />
            <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
              {tr('جولة في التطبيق')}
            </Txt>
          </Press>
          <Press
            testID="settings-share"
            label={tr('شارك التطبيق')}
            onPress={() => {
              setShareMessage(null);
              void shareApp('driver').then((outcome) => setShareMessage(shareNote(outcome)));
            }}
            style={styles.row}
          >
            <Tile icon="share" />
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('شارك التطبيق')}
              </Txt>
              {shareMessage ? (
                <Txt v="caption" color={ui.c.muted} testID="settings-share-note">
                  {shareMessage}
                </Txt>
              ) : null}
            </View>
          </Press>
          <SwitchRow
            testID="settings-crash"
            icon="alert"
            title={tr('إرسال تقارير الأعطال')}
            hint={tr('تقريرٌ تقنيٌّ بلا رقمك ولا موقعك ولا رصيدك — يقول أين توقّفت الشاشة. وزرُّ «أرسل تقريراً» يعمل ولو أطفأته.')}
            on={crashReports}
            onToggle={() => {
              const next = !crashReports;
              setCrashReportsEnabled(next);
              setCrashReports(next);
            }}
          />
        </View>

        {/* والحسّاسُ في مكانه — تسجيلُ الخروج وحذفُ الحساب في «حسابي» بتأكيدهما */}
        <Txt v="caption" color={ui.c.muted} center testID="settings-foot">
          {tr('تسجيلُ الخروج وحذفُ الحساب في «حسابي».')}
        </Txt>
      </ScrollView>

      <Sheet open={picking} onClose={() => setPicking(false)} title={tr('تطبيق الملاحة')} testID="settings-nav-sheet">
        <View style={styles.stack}>
          {NAV_APPS.map((app) => (
            <Press
              key={app.value}
              testID={`settings-nav-${app.value}`}
              label={app.label}
              onPress={() => {
                setNavApp(app.value);
                setNavState(app.value);
                setPicking(false);
              }}
              style={[styles.option, { backgroundColor: ui.c.sunken, borderColor: nav === app.value ? ui.c.accent : 'transparent' }]}
            >
              <View style={[styles.radio, { borderColor: nav === app.value ? ui.c.accent : ui.c.line }]}>
                {nav === app.value ? <View style={[styles.dot, { backgroundColor: ui.c.accent }]} /> : null}
              </View>
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {app.label}
                </Txt>
                {app.value === 'system' ? (
                  <Txt v="caption" color={ui.c.muted}>
                    {tr('كما اليوم — يسألك الهاتف')}
                  </Txt>
                ) : null}
              </View>
            </Press>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

/** حرفٌ للبحث بلا تشكيلٍ ولا همزاتٍ ولا تاءٍ مربوطة — نسخةُ `fold` في `components/city/CityField.tsx`. */
function foldCity(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[éèêë]/g, 'e')
    .trim();
}

/** **مدينةُ العمل** (`components/city/CityField` — `CitySetting`): تُعرض وتُغيَّر من قائمة دولته وتُحفظ */
function CityRow({ country, current, save }: { country: Parameters<typeof citiesOf>[0]; current: string | null; save: (cityId: string) => Promise<void> }) {
  const ui = useUi();
  const [cities, setCities] = useState<CatalogCity[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    setFailed(false);
    citiesOf(country)
      .then((list) => alive && setCities(list))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [country, attempt]);

  async function pick(cityId: string) {
    setOpen(false);
    if (cityId === current) return;
    setBusy(true);
    setNote(null);
    try {
      await save(cityId);
      setNote({ ok: true, text: tr('حُفظت المدينة') });
    } catch {
      setNote({ ok: false, text: tr('تعذّر الحفظ — أعد المحاولة') });
    } finally {
      setBusy(false);
    }
  }

  const chosen = cities?.find((city) => city.id === current) ?? null;
  const value = failed ? tr('أعد المحاولة') : cities === null ? '…' : (chosen?.name_ar ?? tr('اختر مدينتك'));
  // البحثُ كما في الأصل (`CityList`): بالاسمَين والمحافظة، بلا تشكيلٍ ولا همزاتٍ ولا تاءٍ مربوطة — «الزرقاء» تُوجد بـ«زرقا»
  const needle = foldCity(query);
  const found = (cities ?? []).filter(
    (city) => !needle || [city.name_ar, city.name_en ?? '', city.governorate].some((text) => foldCity(text).includes(needle)),
  );

  return (
    <>
      <Press
        testID="settings-city"
        label={tr('المدينة')}
        disabled={busy}
        onPress={() => {
          if (failed) setAttempt((n) => n + 1);
          else if (cities !== null && cities.length > 0) {
            // البحثُ يبدأ فارغاً في كلِّ فتح — بقي «zar» من الفتح السابق فظهر اللوحُ بلا مدن (S21، 2112)
            setQuery('');
            setOpen(true);
          }
        }}
        style={styles.row}
      >
        <Tile icon="place" />
        <View style={styles.grow}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {tr('المدينة')}
          </Txt>
          {note ? (
            <Txt v="caption" color={note.ok ? ui.c.success : ui.c.danger} testID="settings-city-note">
              {note.text}
            </Txt>
          ) : null}
        </View>
        <Txt v="label" color={ui.c.muted} testID="settings-city-value">
          {value}
        </Txt>
        <LineIcon name={failed ? 'retry' : 'forward'} size={16} color={ui.c.muted} />
      </Press>
      <Sheet open={open} onClose={() => setOpen(false)} title={tr('اختر مدينتك')} testID="settings-city-sheet" scroll>
        <View style={styles.stack}>
          <Field testID="settings-city-search" label={tr('ابحث عن مدينتك')} value={query} onChangeText={setQuery} placeholder={tr('ابحث عن مدينتك')} autoCorrect={false} />
          {found.length === 0 ? (
            <Txt v="label" color={ui.c.muted} testID="settings-city-none">
              {tr('لا مدينةَ بهذا الاسم')}
            </Txt>
          ) : null}
          {found.map((city) => (
            <Press
              key={city.id}
              testID={`settings-city-${city.id}`}
              label={city.name_ar}
              onPress={() => void pick(city.id)}
              style={[styles.option, { backgroundColor: ui.c.sunken, borderColor: city.id === current ? ui.c.accent : 'transparent' }]}
            >
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {city.name_ar}
                </Txt>
                {city.governorate && city.governorate !== city.name_ar ? (
                  <Txt v="caption" color={ui.c.muted}>
                    {city.governorate}
                  </Txt>
                ) : null}
              </View>
              {city.id === current ? <LineIcon name="check" size={18} color={ui.c.accent} /> : null}
            </Press>
          ))}
        </View>
      </Sheet>
    </>
  );
}

function Group({ label }: { label: string }) {
  const ui = useUi();
  return (
    <Txt v="label" color={ui.c.muted} style={styles.group}>
      {label}
    </Txt>
  );
}

function Tile({ icon }: { icon: LineName }) {
  const ui = useUi();
  return (
    <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
      <LineIcon name={icon} size={18} color={ui.c.text} />
    </View>
  );
}

/** صفُّ مفتاح: أيقونةٌ وعنوانٌ وسطرٌ يشرح، والمفتاحُ في آخره */
function SwitchRow({
  testID,
  icon,
  title,
  hint,
  on,
  disabled,
  onToggle,
}: {
  testID: string;
  icon: LineName;
  title: string;
  hint?: string;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  const ui = useUi();
  return (
    <View style={styles.row}>
      <Tile icon={icon} />
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {title}
        </Txt>
        {hint ? (
          <Txt v="caption" color={ui.c.muted}>
            {hint}
          </Txt>
        ) : null}
      </View>
      <Toggle testID={testID} label={title} value={on} disabled={disabled} onChange={onToggle} />
    </View>
  );
}

/** صفٌّ لما يُرسم ولا يعمل بعد — «قريباً» في موضع المفتاح، فلا مفتاحَ يُحفظ ولا يفعل شيئاً */
function SoonRow({ testID, icon, title }: { testID: string; icon: LineName; title: string }) {
  const ui = useUi();
  return (
    <View style={styles.row} testID={testID}>
      <Tile icon={icon} />
      <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
        {title}
      </Txt>
      <View style={[styles.soon, { backgroundColor: ui.c.sunken }]}>
        <Txt v="caption" color={ui.c.muted} style={styles.strong}>
          {tr('قريباً')}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  langs: { flexDirection: 'row', gap: space.sm },
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg, paddingBottom: space.section },
  stack: { gap: space.md },
  group: { marginTop: space.lg, fontFamily: fonts.bold },
  card: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, paddingVertical: space.md },
  tall: { gap: space.md, paddingVertical: space.md },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  explain: { borderRadius: radius.field, padding: space.lg, gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  soon: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 48 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, borderRadius: radius.field, borderWidth: 2, paddingHorizontal: space.xxl, paddingVertical: space.lg },
});
