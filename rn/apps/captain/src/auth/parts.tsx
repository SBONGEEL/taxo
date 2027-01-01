// **لبناتُ شاشات الدخول والتسجيل** — بمنطق `taxo2/Auth.tsx` و`components/t2/*` و`components/city/CityField.tsx` في الحاليّ ونصوصِها حرفاً،
// مرسومةً بنظام ج (`@taxo/ui`). كلُّ لبنةٍ تقول من أين نُقل منطقُها.
//
// **ما لم يُبنَ هنا ويُقال**:
//  · مدينةٌ تُقترح من موقع الجهاز (`useDetectedCity`) — تُختار من القائمة باليد؛
//  · منتقي تاريخ النظام — ثلاثُ خاناتٍ (يوم · شهر · سنة) بلا مكتبةٍ جديدة.

import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, TextInput, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, OrangeHeader, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { citiesOf, launchInterest, requiredPolicies, signupAttempt } from '@/api/endpoints';
import type { CatalogCity, CountryCode, RequiredPolicy } from '@/api/types';
import type { AuthMode } from '@/lib/config';
import { language, tr } from '@/lib/i18n';
import { digitsOnly } from '@/lib/phone';

import { IMAGE_TYPES, type PickedFile, pickFile } from '../files';

// ───────────────────────────────────────────────────────────── الرأس ──

/** رأسُ الخطوة: رجوعٌ حيث له وجهة، والعنوان، و«الخطوة X من Y» (`AuthTop` + `AuthTitle`) */
export function AuthHeader({
  title,
  sub,
  step,
  total,
  onBack,
  testID,
}: {
  title: string;
  sub?: string;
  step?: number;
  total?: number;
  onBack?: () => void;
  testID: string;
}) {
  const ui = useUi();
  return (
    <OrangeHeader testID={testID}>
      <View style={styles.head}>
        {onBack ? <IconButton testID={`${testID}-back`} icon="back" label={tr('رجوع')} onPress={onBack} onHeader /> : null}
        <View style={styles.grow}>
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} testID={`${testID}-title`}>
            {title}
          </Txt>
          {sub ? (
            <Txt v="caption" color={ui.c.onHeader} numberOfLines={2}>
              {sub}
            </Txt>
          ) : null}
        </View>
        {step && total ? (
          <View style={[styles.stepChip, { backgroundColor: ui.c.surface }]} accessibilityLabel={tr('الخطوة {0} من {1}', { 0: step, 1: total })}>
            <Txt v="caption" color={ui.c.text} style={styles.strong} testID={`${testID}-step`}>
              {tr('{0} من {1}', { 0: step, 1: total })}
            </Txt>
          </View>
        ) : null}
      </View>
    </OrangeHeader>
  );
}

/** سطرُ خبرٍ أو خطأ فوق الزرّ (`t2-auth-banner`) */
export function Banner({ text, tone = 'danger', testID, children }: { text: string; tone?: 'danger' | 'info'; testID?: string; children?: React.ReactNode }) {
  const ui = useUi();
  const danger = tone === 'danger';
  return (
    <View style={[styles.banner, { backgroundColor: danger ? ui.c.dangerSoft : ui.c.sunken }]} accessibilityRole={danger ? 'alert' : 'summary'} testID={testID}>
      <LineIcon name={danger ? 'alert' : 'help'} size={18} color={danger ? ui.c.danger : ui.c.text} />
      <View style={[styles.grow, styles.gapSm]}>
        <Txt v="label" color={ui.c.text}>
          {text}
        </Txt>
        {children}
      </View>
    </View>
  );
}

// ───────────────────────────────────────────────── الهاتفُ ومُختارُ الدولة ──

export interface CountryAuth {
  country: CountryCode;
  name: string;
  options: Array<{ code: string; name: string; dial: string; state?: 'soon' | 'stopped' | 'visible' }>;
  setCountry: (value: CountryCode) => void;
}

/** **حقلُ الهاتف** (`AuthPhone`): مفتاحُ الدولة زرٌّ يفتح ورقةَ الدول، والرقمُ الوطنيّ بأرقامٍ لاتينيّةٍ من اليسار */
export function PhoneField({
  label,
  dial,
  countryName,
  value,
  maxLength,
  error,
  disabled,
  onChange,
  onBlur,
  onOpenCountries,
  testID,
}: {
  label: string;
  dial: string | null;
  countryName: string;
  value: string;
  maxLength: number;
  error: string | null;
  disabled?: boolean;
  onChange: (next: string) => void;
  onBlur?: () => void;
  onOpenCountries: () => void;
  testID: string;
}) {
  const ui = useUi();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.gapSm}>
      <Txt v="label" color={ui.c.muted}>
        {label}
      </Txt>
      {/* الأرقامُ من اليسار دائماً: المفتاحُ ثمّ الرقم — في العربيّة والفرنسيّة سواء */}
      <View style={[styles.phoneRow, { backgroundColor: ui.c.sunken, borderColor: error ? ui.c.danger : focused ? ui.c.accent : 'transparent' }]}>
        <Press
          testID={`${testID}-country`}
          label={tr('الدولة: {0}، +{1} — غيّرها', { 0: countryName, 1: dial ?? '' })}
          onPress={onOpenCountries}
          style={[styles.dial, { borderColor: ui.c.line }]}
        >
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {dial ? `+${dial}` : '—'}
          </Txt>
          <LineIcon name="chevrons" size={14} color={ui.c.muted} />
        </Press>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={value}
          editable={!disabled}
          keyboardType="number-pad"
          maxLength={maxLength}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          cursorColor={ui.c.accent}
          selectionColor={ui.c.accent}
          placeholderTextColor={ui.c.muted}
          style={[styles.phoneInput, { color: ui.c.text, fontFamily: fonts.medium }]}
        />
      </View>
      {error ? (
        <Txt v="caption" color={ui.c.danger} accessibilityRole="alert" testID={`${testID}-error`}>
          {error}
        </Txt>
      ) : null}
    </View>
  );
}

/** **ورقةُ الدول** (`useCountryPick` + `AuthCountrySheet`): النشطةُ تُختار؛ وغيرُ النشطة محاولةٌ تُعدّ ونصُّها يُقال — لا رمزَ ولا حساب */
export function useCountryPick(auth: CountryAuth, mode: AuthMode): { open: () => void; sheet: React.ReactNode } {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [visible, setVisible] = useState<{ code: string; dial: string } | null>(null);
  const [query, setQuery] = useState('');
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<'ok' | 'failed' | null>(null);
  const signup = mode === 'signup';
  const close = () => {
    setOpen(false);
    setNotice(null);
    setVisible(null);
    setSent(null);
  };
  const needle = query.trim().toLowerCase();
  const rows = auth.options.filter((item) => !needle || item.name.toLowerCase().includes(needle) || item.dial.includes(needle));

  const sheet = (
    <Sheet open={open} onClose={close} title={signup ? tr('اختر دولتك') : tr('دولةُ حسابك')} testID="country-sheet" scroll>
      <View style={styles.gapLg}>
        <Txt v="caption" color={ui.c.muted}>
          {signup ? tr('منها عملتُك وأسعارُك وطرقُ دفعك — وتُختار مرّةً واحدة.') : tr('اختر الدولةَ التي سجّلت فيها رقمك.')}
        </Txt>
        {auth.options.length > 6 ? (
          <Field testID="country-search" label={tr('ابحث عن دولتك')} placeholder={tr('ابحث عن دولتك')} value={query} onChangeText={setQuery} autoCorrect={false} />
        ) : null}
        {rows.map((option) => (
          <Press
            key={option.code}
            testID={`country-${option.code}`}
            label={option.name}
            onPress={() => {
              if (option.state) {
                const fallback =
                  option.state === 'stopped'
                    ? tr('خادم الدولة متوقف حالياً')
                    : option.state === 'visible'
                      ? tr('TAXO سيبدأ قريباً في {0}. سنُعلمك فور الإطلاق.', { 0: option.name })
                      : tr('قريباً في {0}', { 0: option.name });
                setVisible(option.state === 'visible' ? { code: option.code, dial: option.dial } : null);
                setNotice(fallback);
                setSent(null);
                void signupAttempt(option.code)
                  .then((answer) => setNotice(answer.message ?? fallback))
                  .catch(() => undefined);
                return;
              }
              auth.setCountry(option.code as CountryCode);
              close();
            }}
            style={[styles.option, { borderColor: option.code === auth.country ? ui.c.accent : ui.c.line, backgroundColor: ui.c.surface }]}
          >
            <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
              {option.name}
            </Txt>
            {option.state ? (
              <Txt v="caption" color={ui.c.muted}>
                {option.state === 'stopped' ? tr('متوقفة') : tr('قريباً')}
              </Txt>
            ) : null}
            <Txt v="label" color={ui.c.muted}>{`+${option.dial}`}</Txt>
            {option.code === auth.country ? <LineIcon name="check" size={18} color={ui.c.accent} /> : null}
          </Press>
        ))}
        {notice ? <Banner tone="info" text={notice} testID="country-notice" /> : null}
        {visible && sent !== 'ok' ? (
          <View style={styles.gapSm}>
            <Field
              testID="country-notify-phone"
              label={tr('رقم هاتفك')}
              placeholder={tr('رقم هاتفك')}
              value={phone}
              keyboardType="number-pad"
              onChangeText={(text) => setPhone(digitsOnly(text))}
              error={sent === 'failed' ? tr('تعذّر الحفظ — حاول مجدّداً') : undefined}
            />
            <Button
              testID="country-notify-go"
              label={tr('أعلمني فور الإطلاق')}
              kind="soft"
              disabled={phone.length < 6}
              onPress={() => {
                void launchInterest(visible.code, `+${visible.dial}${phone}`)
                  .then(() => setSent('ok'))
                  .catch(() => setSent('failed'));
              }}
            />
          </View>
        ) : null}
        {sent === 'ok' ? <Banner tone="info" text={tr('سجّلنا رقمك، وسنُعلمك فور الإطلاق.')} testID="country-notify-done" /> : null}
        <Txt v="caption" color={ui.c.muted}>
          {signup ? tr('عندك حسابٌ في دولةٍ أخرى؟ ادخل منه — الدخولُ متاحٌ من كلِّ دولة.') : tr('في الدخول كلُّ الدول — فحسابُك يدخل ولو لم تُفتح دولتُه للتسجيل بعد.')}
        </Txt>
      </View>
    </Sheet>
  );
  return {
    open: () => {
      setQuery('');
      setOpen(true);
    },
    sheet,
  };
}

// ───────────────────────────────────────────────────── الرمزُ ولوحتُه ──

/** **خاناتُ الرمز** (`AuthCode`) — تعرض ما يُكتب بلوحة الأرقام تحتها؛ من اليسار كالأرقام */
export function CodeBoxes({ length, value, invalid, testID }: { length: number; value: string; invalid: boolean; testID: string }) {
  const ui = useUi();
  return (
    <View style={styles.code} accessibilityLabel={tr('رمز التحقق')} testID={testID}>
      {Array.from({ length }, (_, index) => {
        const at = index === Math.min(value.length, length - 1);
        return (
          <View
            key={index}
            style={[styles.codeBox, { backgroundColor: ui.c.sunken, borderColor: invalid ? ui.c.danger : at ? ui.c.accent : 'transparent' }]}
          >
            <Txt v="title" color={ui.c.text}>
              {value[index] ?? ''}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

/** **لوحةُ الأرقام داخل التطبيق** (`AuthKeypad`) — ٣×٤ والحذفُ في آخرها، من اليسار كالأرقام، وكلُّ بلاطةٍ هدفُ لمسٍ ≥ ٤٨ */
export function Keypad({ onDigit, onDelete, disabled }: { onDigit: (digit: string) => void; onDelete: () => void; disabled?: boolean }) {
  const ui = useUi();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  return (
    <View style={styles.keypad} accessibilityLabel={tr('لوحة الأرقام')} testID="keypad">
      {keys.map((key, index) =>
        key === '' ? (
          <View key={index} style={styles.key} />
        ) : (
          <Press
            key={index}
            testID={key === 'del' ? 'key-del' : `key-${key}`}
            label={key === 'del' ? tr('حذف') : key}
            disabled={disabled}
            onPress={() => (key === 'del' ? onDelete() : onDigit(key))}
            style={[styles.key, { backgroundColor: ui.c.surface, borderColor: ui.c.line, opacity: disabled ? 0.5 : 1 }]}
          >
            {key === 'del' ? <LineIcon name="close" size={22} color={ui.c.text} /> : <Txt v="title" color={ui.c.text}>{key}</Txt>}
          </Press>
        ),
      )}
    </View>
  );
}

// ──────────────────────────────────────────────────────────── المدينة ──

/** نسخةُ `fold` في `components/city/CityField.tsx` — بحثٌ بلا تشكيلٍ ولا همزاتٍ ولا تاءٍ مربوطة */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[éèêë]/g, 'e')
    .trim();
}

export interface CityState {
  /** `null` = تُحمَّل؛ فارغةٌ = لا قائمةَ لهذه الدولة (فلا يُشترط ما لا يُعرض) */
  cities: CatalogCity[] | null;
  failed: boolean;
  retry: () => void;
}

/** قائمةُ مدن الدولة (`useCities`) — وتعذُّرُها يُقال ويُعاد، **ولا يمنع التسجيل** */
export function useCities(country: CountryCode): CityState {
  const [cities, setCities] = useState<CatalogCity[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    setCities(null);
    setFailed(false);
    // **نداءٌ تعثّر على شبكةٍ ضعيفة يُعاد وحدَه مرّتين** قبل أن يُقال «تعذّر» (أعطالُ ae9911c2، ١/١/٢٠٢٧)
    const load = (waits: number[]): void => {
      citiesOf(country)
        .then((list) => alive && setCities(list))
        .catch(() => {
          if (!alive) return;
          const [wait, ...rest] = waits;
          if (wait !== undefined) {
            again = setTimeout(() => load(rest), wait);
            return;
          }
          setFailed(true);
          setCities([]);
        });
    };
    load([1500, 5000]);
    return () => {
      alive = false;
      clearTimeout(again);
    };
  }, [country, attempt]);
  return { cities, failed, retry: () => setAttempt((n) => n + 1) };
}

/** **حقلُ المدينة** (`CityField`): زرٌّ بقيمته يفتح ورقةً ببحثها */
export function CityPick({ state, value, invalid, onChange }: { state: CityState; value: string | null; invalid: boolean; onChange: (cityId: string) => void }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { cities, failed } = state;

  if (failed || (cities !== null && cities.length === 0)) {
    return (
      <View style={styles.gapSm} testID="city-unavailable">
        <Txt v="caption" color={ui.c.muted}>
          {failed ? tr('تعذّر تحميل قائمة المدن — تحقّق من الاتصال.') : tr('لا مدنَ متاحةً لدولتك الآن — أعد المحاولة بعد قليل.')}
        </Txt>
        <Button testID="city-retry" label={tr('أعد المحاولة')} kind="soft" size="md" onPress={state.retry} />
      </View>
    );
  }

  const chosen = cities?.find((city) => city.id === value) ?? null;
  const needle = fold(query);
  const found = (cities ?? []).filter(
    (city) => !needle || [city.name_ar, city.name_en ?? '', city.governorate].some((text) => fold(text).includes(needle)),
  );
  return (
    <>
      <Press
        testID="city-open"
        label={tr('المدينة')}
        disabled={cities === null}
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
        style={[styles.pick, { backgroundColor: ui.c.sunken, borderColor: invalid ? ui.c.danger : 'transparent' }]}
      >
        <LineIcon name="place" size={20} color={ui.c.muted} />
        <Txt v="body" color={chosen ? ui.c.text : ui.c.muted} style={styles.grow} testID="city-value">
          {cities === null ? tr('جارٍ تحميل المدن…') : chosen ? (language === 'fr' && chosen.name_en ? chosen.name_en : chosen.name_ar) : tr('اختر مدينتك')}
        </Txt>
        <LineIcon name="chevrons" size={16} color={ui.c.muted} />
      </Press>
      <Sheet open={open} onClose={() => setOpen(false)} title={tr('اختر مدينتك')} testID="city-sheet" scroll>
        <View style={styles.gapLg}>
          <Field testID="city-search" label={tr('ابحث عن مدينتك')} placeholder={tr('ابحث عن مدينتك')} value={query} onChangeText={setQuery} autoCorrect={false} />
          {found.length === 0 ? (
            <Txt v="label" color={ui.c.muted} testID="city-none">
              {tr('لا مدينةَ بهذا الاسم')}
            </Txt>
          ) : null}
          {found.map((city) => (
            <Press
              key={city.id}
              testID={`city-${city.id}`}
              label={city.name_ar}
              onPress={() => {
                onChange(city.id);
                setOpen(false);
              }}
              style={[styles.option, { borderColor: city.id === value ? ui.c.accent : ui.c.line, backgroundColor: ui.c.surface }]}
            >
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {language === 'fr' && city.name_en ? city.name_en : city.name_ar}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {city.governorate}
                </Txt>
              </View>
              {city.id === value ? <LineIcon name="check" size={18} color={ui.c.accent} /> : null}
            </Press>
          ))}
        </View>
      </Sheet>
    </>
  );
}

// ───────────────────────────────────────────────────────── تاريخُ الميلاد ──

/** «2001-05-14» من ثلاث خانات، أو فارغٌ ما لم تكتمل وتصحّ (يومٌ موجودٌ في شهره، وليس بعد اليوم، ولا قبل 1900) */
export function isoDate(day: string, month: string, year: string, options: { future?: boolean } = {}): string {
  if (year.length !== 4 || !day || !month) return '';
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!(y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
  const at = new Date(Date.UTC(y, m - 1, d));
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return '';
  const today = new Date();
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (!options.future && at.getTime() > now) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** **تاريخٌ بثلاث خانات** (يوم · شهر · سنة) من اليسار كالأرقام — مكانَ `AuthBirth`/`DateField` (منتقي النظام) بلا مكتبةٍ جديدة.
 *  `future` لتاريخ انتهاء وثيقة (يُقبل ما بعد اليوم)، وبدونه تاريخُ ميلاد (لا يُقبل ما بعد اليوم). */
export function DateBoxes({
  label,
  value,
  invalid,
  future,
  onChange,
  testID,
}: {
  label: string;
  value: string;
  invalid?: boolean;
  future?: boolean;
  onChange: (iso: string) => void;
  testID: string;
}) {
  const ui = useUi();
  const [y0 = '', m0 = '', d0 = ''] = value ? value.split('-') : [];
  const [day, setDay] = useState(d0);
  const [month, setMonth] = useState(m0);
  const [year, setYear] = useState(y0);
  const monthRef = useRef<ComponentRef<typeof TextInput>>(null);
  const yearRef = useRef<ComponentRef<typeof TextInput>>(null);
  const set = (nextDay: string, nextMonth: string, nextYear: string) => {
    setDay(nextDay);
    setMonth(nextMonth);
    setYear(nextYear);
    onChange(isoDate(nextDay, nextMonth, nextYear, { future }));
  };
  const box = [styles.dateBox, { backgroundColor: ui.c.sunken, color: ui.c.text, borderColor: invalid ? ui.c.danger : 'transparent', fontFamily: fonts.medium }];
  return (
    <View style={styles.dateRow} accessibilityLabel={label} testID={testID}>
      <LineIcon name="calendar" size={20} color={ui.c.muted} />
      <TextInput
        testID={`${testID}-day`}
        accessibilityLabel={`${label} — ${ui.pick('يوم', 'JJ')}`}
        value={day}
        placeholder={ui.pick('يوم', 'JJ')}
        placeholderTextColor={ui.c.muted}
        keyboardType="number-pad"
        maxLength={2}
        onChangeText={(text) => {
          const next = digitsOnly(text);
          set(next, month, year);
          if (next.length === 2) monthRef.current?.focus();
        }}
        style={box}
      />
      <Txt v="label" color={ui.c.muted}>
        /
      </Txt>
      <TextInput
        ref={monthRef}
        testID={`${testID}-month`}
        accessibilityLabel={`${label} — ${ui.pick('شهر', 'MM')}`}
        value={month}
        placeholder={ui.pick('شهر', 'MM')}
        placeholderTextColor={ui.c.muted}
        keyboardType="number-pad"
        maxLength={2}
        onChangeText={(text) => {
          const next = digitsOnly(text);
          set(day, next, year);
          if (next.length === 2) yearRef.current?.focus();
        }}
        style={box}
      />
      <Txt v="label" color={ui.c.muted}>
        /
      </Txt>
      <TextInput
        ref={yearRef}
        testID={`${testID}-year`}
        accessibilityLabel={`${label} — ${ui.pick('سنة', 'AAAA')}`}
        value={year}
        placeholder={ui.pick('سنة', 'AAAA')}
        placeholderTextColor={ui.c.muted}
        keyboardType="number-pad"
        maxLength={4}
        onChangeText={(text) => set(day, month, digitsOnly(text))}
        style={[box, styles.dateYear]}
      />
    </View>
  );
}

// ───────────────────────────────────────────────────── الصورةُ الشخصيّة ──

/** **دائرةُ الصورة الشخصيّة** (`AuthAvatar`) — تُختار هنا من منتقي ملفّات النظام (بلا إذن) وتُرفع بعد فتح الحساب */
export function Avatar({ file, required, invalid, onPick }: { file: PickedFile | null; required: boolean; invalid: boolean; onPick: (file: PickedFile | null) => void }) {
  const ui = useUi();
  return (
    <View style={styles.avatarWrap}>
      <Press
        testID="avatar-pick"
        label={file ? tr('غيّر الصورة الشخصية') : tr('أضف صورتك الشخصية')}
        onPress={() => {
          void pickFile(IMAGE_TYPES)
            .then((picked) => {
              if (picked) onPick(picked);
            })
            .catch(() => undefined);
        }}
        style={[styles.avatar, { borderColor: invalid ? ui.c.danger : ui.c.accent, backgroundColor: ui.c.sunken }]}
      >
        {file ? <Image source={{ uri: file.uri }} style={styles.avatarImage} accessibilityIgnoresInvertColors /> : <LineIcon name="account" size={44} color={ui.c.muted} />}
      </Press>
      <Txt v="caption" color={invalid ? ui.c.danger : ui.c.muted} testID="avatar-tag">
        {required ? tr('الصورة الشخصية · مطلوبة') : tr('الصورة الشخصية · اختياري')}
      </Txt>
    </View>
  );
}

// ─────────────────────────────────────────────────────────── الموافقة ──

const POLICY_TITLE: Record<string, string> = {
  privacy_policy: tr('سياسة الخصوصية'),
  terms_of_use: tr('شروط الاستخدام'),
};

/** **الموافقةُ على السياسات** (`PolicyConsentT2` + `AuthConsent`): مربّعٌ يُضغط لكلِّ وثيقة، ونصُّها يُفتح تحتها.
 *  قائمةٌ فارغةٌ تُبلَّغ كذلك (لا شرطَ في الزرّ)، **وتعذُّرُ القراءة ليس رفضاً** — الخلفيةُ هي التي ترفض إن لزمت موافقة. */
export function Consent({
  country,
  checked,
  onChange,
  onLoaded,
}: {
  country: CountryCode;
  checked: boolean;
  onChange: (next: boolean) => void;
  onLoaded: (ids: string[]) => void;
}) {
  const ui = useUi();
  const [docs, setDocs] = useState<RequiredPolicy[] | null>(null);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);
  const loaded = useRef(onLoaded);
  loaded.current = onLoaded;

  useEffect(() => {
    let alive = true;
    requiredPolicies(country)
      .then((rows) => {
        if (!alive) return;
        setDocs(rows);
        setAccepted([]);
        loaded.current(rows.map((row) => row.id));
      })
      .catch(() => {
        if (alive) setDocs([]);
      });
    return () => {
      alive = false;
    };
  }, [country]);

  if (!docs?.length) return null;
  const current = checked ? docs.map((doc) => doc.id) : accepted;
  const open = docs.find((doc) => doc.id === shown) ?? null;
  return (
    <View style={styles.gapMd} testID="consent">
      {docs.map((doc) => {
        const on = current.includes(doc.id);
        const title = POLICY_TITLE[doc.doc_type] ?? doc.doc_type;
        return (
          <View key={doc.id} style={styles.consentRow}>
            <Press
              testID={`consent-${doc.doc_type}`}
              label={tr('قرأتُ ووافقتُ على {0}', { 0: title })}
              onPress={() => {
                const next = on ? current.filter((one) => one !== doc.id) : [...current, doc.id];
                setAccepted(next);
                onChange(docs.every((each) => next.includes(each.id)));
              }}
              // العرضُ على الغلاف لا على ما بداخله — وإلا انكمش الصفُّ عموداً نحيلاً والنصُّ حرفاً تحت حرف (قِيس على S21 في 2138)
              outerStyle={styles.grow}
              style={styles.consentPress}
            >
              <View style={[styles.box, { borderColor: on ? ui.c.accent : ui.c.line, backgroundColor: on ? ui.c.accent : 'transparent' }]}>
                {on ? <LineIcon name="check" size={14} color={ui.c.onAccent} /> : null}
              </View>
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {tr('قرأتُ ووافقتُ على {0}', { 0: title })}
              </Txt>
            </Press>
            <Press testID={`consent-read-${doc.doc_type}`} label={title} onPress={() => setShown(shown === doc.id ? null : doc.id)} style={styles.consentRead}>
              <Txt v="caption" color={ui.c.accent} style={styles.strong}>
                {title}
              </Txt>
            </Press>
          </View>
        );
      })}
      <Sheet open={open !== null} onClose={() => setShown(null)} title={open ? (POLICY_TITLE[open.doc_type] ?? open.doc_type) : ''} testID="consent-sheet" scroll>
        <View style={styles.gapMd}>
          {(open ? (language === 'fr' && open.body_fr ? open.body_fr : open.body_ar) : '')
            .split(/\n{2,}/)
            .map((para, index) =>
              para.trim() ? (
                <Txt key={index} v="label" color={ui.c.text}>
                  {para.trim()}
                </Txt>
              ) : null,
            )}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  gapSm: { gap: space.sm },
  gapMd: { gap: space.md },
  gapLg: { gap: space.lg },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  stepChip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  phoneRow: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: radius.field, borderWidth: 1.5 },
  dial: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.lg, borderEndWidth: 1 },
  phoneInput: { flex: 1, minHeight: 52, paddingHorizontal: space.lg, fontSize: 18, textAlign: 'left', writingDirection: 'ltr' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 56, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.md },
  code: { direction: 'ltr', flexDirection: 'row', justifyContent: 'center', gap: space.md },
  codeBox: { width: 46, height: 56, borderRadius: radius.field, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  keypad: { direction: 'ltr', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md, alignSelf: 'center', width: 300 },
  key: { width: 88, height: 56, borderRadius: radius.field, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: 'transparent' },
  pick: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 56, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xl },
  dateRow: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: space.md },
  dateBox: { width: 62, minHeight: 52, borderRadius: radius.field, borderWidth: 1.5, textAlign: 'center', fontSize: 17 },
  dateYear: { width: 92 },
  avatarWrap: { alignItems: 'center', gap: space.md },
  avatar: { width: 104, height: 104, borderRadius: 52, borderWidth: 3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 104, height: 104 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  consentPress: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  consentRead: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space.sm },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
