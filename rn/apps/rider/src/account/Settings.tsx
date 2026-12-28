// **«الإعدادات»** (`/account/settings`) بمنطق `screens/Settings.tsx` ونصوصِها حرفاً، وبترتيب المالك (١٥/١٢): الإشعاراتُ والأصوات ·
// المظهرُ والعرض · اللغةُ والمدينة · الدخولُ والخصوصيّة. **كلُّ ما فيها يخصّ الجهازَ الذي بيدك** — والاسمُ والجنسُ والتفضيلُ في «بياناتي».
//
// **كلُّ مفتاحٍ هنا يفعل ما يقول**: تفضيلاتُ الجهاز تُكتب في مخزنها نفسِه (`sound` · `crash-reports` · `taxo.theme`)، وما في الحساب يُحفظ في
// الخادم بأبوابه (`/me/notification-preferences` · `/account/city`) — وعند الرفض يعود المفتاحُ إلى حاله وسببُه تحت صفّه.
// **وساعاتُ الهدوء تُقرأ من إعداد السوق لا تُكتب هنا.**
//
// **ما لم يُبنَ بعدُ**: السِمةُ الورديّة، والنصُّ الكبير والتباينُ العالي، وبطاقةُ الودجت، وفقاعةُ الرحلة، وزرُّ الصوت للطوارئ، وسوقُ التجربة —
// لا صفَّ لما لا يوجد في هذه النسخة.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, setDisplayChoice, space, useDisplayChoices } from '@taxo/core';
import { Chip, Field, IconButton, LineIcon, type LineName, OrangeHeader, Press, Sheet, Toggle, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { citiesOf, getNotificationPreferences, setMyAccountCity, setNotificationPreferences, setNotificationTone, updateMyLanguage } from '@/api/endpoints';
import type { CatalogCity } from '@/api/types';
import { biometryLabel } from '@/lib/biometric';
import { useConfig, useFeature } from '@/lib/config';
import { crashReportsEnabled, setCrashReportsEnabled } from '@/lib/crash-reports';
import { LANGUAGES, LANGUAGE_NAME, type Language, language, setLanguage, tr } from '@/lib/i18n';
import { launcherAvailable } from '@/lib/launcher';
import { riderBubbleChosen, setRiderBubbleChosen } from '@/lib/rider-bubble';
import { useSession } from '@/lib/session';
import {
  type RingTone,
  effectiveTone,
  notificationSoundEnabled,
  play,
  preview,
  setNotificationSoundEnabled,
  setSoundsEnabled,
  setTone,
  soundsEnabled,
} from '@/lib/sound';

import { useAppearance } from '../appearance';
import { womenTheme } from '../women-theme';
import { VolumeEmergencySetting } from '../trip/VolumeEmergency';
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

/** المظاهرُ الثلاثة بترتيبها — «تلقائي» هو النظامُ نفسُه: يتبع إعدادَ الهاتف */
const THEMES = [
  { value: 'system' as const, label: tr('تلقائي'), caption: tr('يتبع إعداد هاتفك تلقائياً') },
  { value: 'light' as const, label: tr('فاتح'), caption: tr('فاتح دائماً') },
  { value: 'dark' as const, label: tr('داكن'), caption: tr('داكن دائماً') },
];

/** **تُحفظ في الحساب ثمّ يُعاد تشغيلُ التطبيق** — وإن تعثّر الحفظُ بُدّلت على هذا الجهاز كما في الأصل */
function changeLanguage(next: Language) {
  if (next === language) return;
  void updateMyLanguage(next)
    .catch(() => undefined)
    .finally(() => setLanguage(next));
}

export function Settings({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const appearance = useAppearance();
  const women = womenTheme.use();
  const { user, biometry, setBiometric, refreshUser } = useSession();
  const display = useDisplayChoices();
  const { config } = useConfig();
  const code = user?.country_code;
  const country = config?.countries.find((entry) => entry.country_code === code);
  const tonesOn = useFeature(code, TONES_FLAG);
  const bubbleOn = useFeature(code, 'rider_bubble');
  const [bubble, setBubble] = useState(riderBubbleChosen);

  const [marketing, setMarketing] = useState<boolean | null>(null);
  const [tones, setTones] = useState<RingTone[] | null>(null);
  const [tone, setToneState] = useState<RingTone>('default');
  const [savingTone, setSavingTone] = useState(false);
  const [toneError, setToneError] = useState<string | null>(null);
  const [sounds, setSounds] = useState(soundsEnabled);
  const [crashReports, setCrashReports] = useState(crashReportsEnabled);
  const [notifySound, setNotifySound] = useState(notificationSoundEnabled);
  const [bioError, setBioError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleMarketing(value: boolean) {
    setMarketing(value);
    setError(null);
    try {
      await setNotificationPreferences(value);
    } catch (caught) {
      setMarketing(!value);
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر حفظ الإعداد'));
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
    } catch {
      setToneState(before);
      setToneError(tr('تعذّر حفظ النغمة — حاول مرّةً أخرى.'));
    } finally {
      setSavingTone(false);
    }
  }

  const widgetsPlus = useFeature(user?.country_code, 'rider_widgets_plus');
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const theme = THEMES.find((entry) => entry.value === appearance.choice) ?? THEMES[0];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-settings">
      <OrangeHeader testID="settings-header">
        <View style={styles.head}>
          <IconButton testID="settings-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="settings-title">
            {tr('الإعدادات')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Group label={tr('الإشعارات والأصوات')} />
        <View style={card}>
          <SwitchRow
            testID="settings-marketing"
            icon="offers"
            title={tr('إشعارات العروض والكوبونات')}
            hint={tr('عروضٌ وتخفيضات. إشعارات رحلتك تصلك دائماً.')}
            on={marketing === true}
            disabled={marketing === null}
            onToggle={() => void toggleMarketing(!marketing)}
          />
          {/* «نغمة الإشعارات» — خلف مفتاح السوق، ومطفأً لا شيء */}
          {tonesOn && tones !== null && tones.length > 0 ? (
            <View style={styles.tall} testID="settings-tones">
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('نغمة الإشعارات')}
              </Txt>
              {tones.map((each) => (
                <View key={each} style={styles.row}>
                  <Press
                    testID={`settings-tone-${each}`}
                    label={tr(TONE_LABEL[each])}
                    role="switch"
                    checked={tone === each}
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
          ) : null}
          {/* سببُ فشل الحفظ تحت صفّه — والمفتاحُ عاد إلى حاله */}
          {error ? (
            <Txt v="caption" color={ui.c.danger} testID="settings-error">
              {error}
            </Txt>
          ) : null}
          <SwitchRow
            testID="settings-notify-sound"
            icon="bell"
            title={tr('صوت الإشعارات')}
            hint={tr('نغمةُ الإشعارات وحدها — مستقلّةٌ عن بقية الأصوات.')}
            on={notifySound}
            onToggle={() => {
              const next = !notifySound;
              setNotificationSoundEnabled(next);
              setNotifySound(next);
              if (next) play('notify');
            }}
          />
          {/* أصواتُ التطبيق — على الجهاز لا الحساب، ومفعَّلةٌ افتراضياً */}
          <SwitchRow
            testID="settings-sounds"
            icon="mic"
            title={tr('أصوات التطبيق')}
            hint={tr('نغماتٌ قصيرة عند قبول الكابتن ووصوله واكتمال الدفع.')}
            on={sounds}
            onToggle={() => {
              const next = !sounds;
              setSoundsEnabled(next);
              setSounds(next);
              // تُسمع النغمةُ عند الإشعال — فيعرف صاحبُها ما أشعل
              if (next) play('notify');
            }}
          />
          {/* ساعاتُ الهدوء — تُعرض ولا تُحرَّر: قاعدةٌ للحملات يضبطها المشرفُ لكلِّ دولة؛ وبلا سهمٍ يَعِد بتحرير */}
          {country?.quiet_hours_start && country.quiet_hours_end ? (
            <View style={styles.row} testID="settings-quiet">
              <Tile icon="moon" />
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('ساعات الهدوء')}
                </Txt>
                {/* القيمةُ على سطرها تحت العنوان — بجانب النصّ تضيّق الشرح (قِيس على S21 في أخت هذه الشاشة) */}
                <Txt v="label" color={ui.c.text} style={styles.num} testID="settings-quiet-value">
                  {`${country.quiet_hours_start} – ${country.quiet_hours_end}`}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {tr('تخصّ الحملات التسويقية وحدها — إشعارات رحلتك تصلك في أي وقت.')}
                </Txt>
              </View>
            </View>
          ) : null}
        </View>

        <Group label={tr('المظهر والعرض')} />
        <View style={card}>
          <View style={styles.tall} testID="settings-appearance">
            <View style={styles.row}>
              <Tile icon={appearance.choice === 'dark' ? 'moon' : 'sun'} />
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('المظهر')}
                </Txt>
                <Txt v="caption" color={ui.c.muted} testID="settings-appearance-caption">
                  {theme.caption}
                </Txt>
              </View>
            </View>
            <View style={styles.chips}>
              {THEMES.map((entry) => (
                <Chip key={entry.value} testID={`settings-appearance-${entry.value}`} label={entry.label} selected={appearance.choice === entry.value} onPress={() => appearance.setChoice(entry.value)} />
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

        <WidgetRow kind="request" enabled={widgetsPlus} body={tr('اطلب رحلتك من الشاشة الرئيسيّة بلمسة.')} />

        <VolumeEmergencySetting />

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
          {/* المدينة: تُعرض وتُغيَّر من قائمة دولته وتُحفظ */}
          {user ? (
            <CityRow
              country={user.country_code}
              current={user.city_id ?? null}
              save={async (cityId) => {
                await setMyAccountCity(cityId);
                await refreshUser();
              }}
            />
          ) : null}
        </View>

        {/* **«فقاعة الرحلة»** (`components/RiderBubbleSetting`) — اختياريّةٌ يشعلها بنفسه، وحينها وحدَها يُسأل إذنُ الظهور فوق التطبيقات */}
        {bubbleOn && launcherAvailable() ? (
          <>
            <Group label={tr('فقاعة الرحلة')} />
            <View style={card}>
              <SwitchRow
                testID="settings-bubble"
                icon="nav"
                title={tr('فقاعة الرحلة')}
                hint={tr('فقاعةٌ صغيرةٌ فوق التطبيقات أثناء البحث والرحلة: وقتُ الوصول والمركبة، والاتصالُ والرسائلُ والمشاركة. تحتاج إذنَ «الظهور فوق التطبيقات».')}
                on={bubble}
                onToggle={() => {
                  setRiderBubbleChosen(!bubble);
                  setBubble(!bubble);
                }}
              />
            </View>
          </>
        ) : null}

        {/* الدخولُ السريع لمن يملكه، وسطرٌ يقول ما يفعله من لا يملكه — والمجموعةُ باقيةٌ بتقارير الأعطال */}
        <Group label={tr('الدخول والخصوصيّة')} />
        <View style={card}>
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
            <SwitchRow
              testID="settings-bio"
              icon="lock"
              title={tr('الدخول بـ{0}', { 0: biometryLabel(biometry.kind) })}
              hint={tr('يفتح جلستك المحفوظة على هذا الجهاز. ويبقى بعد تسجيل الخروج، ويُمحى بـ«الدخول بحساب آخر».')}
              on={biometry.enabled}
              onToggle={() => {
                setBioError(null);
                // الرفضُ يُقال ولا يُقلب مفتاحاً
                void setBiometric(!biometry.enabled).catch((caught: unknown) => {
                  setBioError(caught instanceof Error ? caught.message : tr('تعذّر تفعيل الدخول بالبصمة'));
                });
              }}
            />
          ) : null}
          {bioError ? (
            <Txt v="caption" color={ui.c.danger} testID="settings-bio-error">
              {bioError}
            </Txt>
          ) : null}
          <SwitchRow
            testID="settings-crash"
            icon="alert"
            title={tr('إرسال تقارير الأعطال')}
            hint={tr('تقريرٌ تقنيٌّ بلا رقمك ولا موقعك ولا رصيدك — يساعدنا نعرف أين توقّفت الشاشة. وزرُّ «أرسل تقريراً» يعمل ولو أطفأته.')}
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

/** **المدينة** (`components/city/CityField` — `CitySetting`): تُعرض وتُغيَّر من قائمة دولته وتُحفظ */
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
  // البحثُ كما في الأصل: بالاسمَين والمحافظة، بلا تشكيلٍ ولا همزاتٍ ولا تاءٍ مربوطة
  const needle = foldCity(query);
  const found = (cities ?? []).filter((city) => !needle || [city.name_ar, city.name_en ?? '', city.governorate].some((text) => foldCity(text).includes(needle)));

  return (
    <>
      <Press
        testID="settings-city"
        label={tr('المدينة')}
        disabled={busy}
        onPress={() => {
          if (failed) setAttempt((n) => n + 1);
          else if (cities !== null && cities.length > 0) {
            // البحثُ يبدأ فارغاً في كلِّ فتح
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
function SwitchRow({ testID, icon, title, hint, on, disabled, onToggle }: { testID: string; icon: LineName; title: string; hint?: string; on: boolean; disabled?: boolean; onToggle: () => void }) {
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
  pick: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 48 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, borderRadius: radius.field, borderWidth: 2, paddingHorizontal: space.xxl, paddingVertical: space.lg },
});
