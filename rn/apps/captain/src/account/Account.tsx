// **«حسابي»** للكابتن — بمنطق `screens/Account.tsx` ونصوصِها حرفاً: صفحةُ عبورٍ لا صفحةُ تحرير. الحرفُ في دائرةٍ والاسمُ (وعلامةُ
// «معتمد») والرقمُ والتقييم، ثمّ الصفوفُ مجمَّعةً بعناوينها — بطاقاتُ المؤسِّس · الاشتراك · الحساب · المركبةُ والوثائق · البطاقاتُ والمدفوعات ·
// الإعدادات · الدعم — ثمّ حذفُ الحساب والخروجُ وإنهاءُ كلِّ الجلسات بورقة تأكيد. **المفاتيحُ نفسُها تحجب صفوفَها، والجملُ نفسُها.**
//
// **ما لم يُبنَ بعدُ ويُقال**: كلُّ صفٍّ لم تُبنَ شاشتُه يفتح «قريباً» باسمه؛ وصورةُ الملفّ (رفعٌ وتغيير) وزرُّ «كن راكباً» و«تابعنا» و«قيّم التطبيق».

import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IS_TRIAL, fonts, radius, space } from '@taxo/core';
import { StatusScrim, Button, Chip, Face, LineIcon, type LineName, Press, Sheet, Skeleton, Txt, useBarClearance, useUi } from '@taxo/ui';

import { BecomeButton } from '../Handoff';
import { FollowUs } from './FollowUs';
import { type ThemeChoice, useAppearance } from '../appearance';

import { getFounderSeats, getMyFounder, getMyLivePhoto, getMySavings, getMySubscription } from '@/api/endpoints';
import type { DriverStatus, FounderSeats, MyFounder, MySavings, MySubscription } from '@/api/types';
import { DAYS, countOf } from '@/lib/arabic-count';
import { useCountryConfig, useFeature } from '@/lib/config';
import { REQUIRED_DOCUMENTS } from '@/lib/documents';
import { useDriver } from '@/lib/driver';
import { language, tr } from '@/lib/i18n';
import { legalPages } from '@/lib/legal';
import { forDisplay } from '@/lib/phone';
import { useSession } from '@/lib/session';
import { useSupportWhatsapp } from '@/lib/support';
import { googleReviewAvailable, rateNow } from '@/lib/rate-prompt';
import { DISPLAY_LOCALE, digits, ratedAverage } from '@/lib/utils';

import type { CaptainPage } from './pages';
import { Emergency } from '../trip/Extras';

type Tone = 'ok' | 'warn' | 'danger';

/** والنوعُ `DriverStatus` لا `string`: حالٌ جديدةٌ في الخادم تكسر البناء هنا بدل أن تخرج سطراً فارغاً */
const STATUS_LINE: Record<DriverStatus, { text: string; tone: Tone; icon: LineName }> = {
  approved: { text: tr('حساب معتمد'), tone: 'ok', icon: 'check' },
  pending: { text: tr('قيد المراجعة — لا تصلك طلبات بعد'), tone: 'warn', icon: 'history' },
  rejected: { text: tr('طلبك مرفوض — راجع الدعم'), tone: 'danger', icon: 'alert' },
  suspended: { text: tr('حسابك موقوف — راجع الدعم'), tone: 'danger', icon: 'alert' },
  // الإلغاءُ نهايةٌ لا إيقاف — فنصُّه يقول ذلك ولا يَعِد بمراجعة
  deactivated: { text: tr('حسابك مُلغى'), tone: 'danger', icon: 'alert' },
};

export interface AccountProps {
  /** صفٌّ لم تُبنَ شاشتُه — يُقال باسمه */
  onSupport: () => void;
  onDebt: () => void;
  /** صفحةٌ مبنيّةٌ تُفتح فوق الشريط */
  onPage: (page: CaptainPage) => void;
  onMissions: () => void;
  /** شاشةُ القياس — في حزمة التجربة وحدَها */
  onMeasure: () => void;
  onSignOut: () => Promise<void>;
}

const MODES: readonly ThemeChoice[] = ['dark', 'light', 'auto'];

const BUILD = process.env.EXPO_PUBLIC_TAXO_VERSION_CODE ?? '';

export function Account({ onSupport, onDebt, onPage, onMissions, onMeasure, onSignOut }: AccountProps) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const clearance = useBarClearance();
  const { profile, error: profileError, loading: profileLoading, retry: retryProfile } = useDriver();
  const code = profile?.user.country_code;
  const country = useCountryConfig(code);
  const whatsapp = useSupportWhatsapp(code);
  const womenService = useFeature(code, 'women_service_enabled');
  // المهامُّ خلف مفتاحها: مطفأً لا مستوىً يُحسب أصلاً
  const levelsOn = useFeature(code, 'driver_levels_enabled');
  // والسلفةُ خلف مفتاحها: صفٌّ يَعِد بقرضٍ في سوقٍ لا سلفَ فيه أسوأُ من غيابه
  const advancesOn = useFeature(code, 'driver_advances_enabled');
  const sellCardsOn = useFeature(code, 'taxo_cards_captain_sales');
  // «ساعدنا نتحسّن» — مشتعلاً يحلّ القسمُ محلَّ «أرسل ملاحظة»
  const rateOn = useFeature(code, 'rate_prompt_captain');
  const appearance = useAppearance();
  const skinsOn = useFeature(code, 'vehicle_skins_enabled');
  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  const [founder, setFounder] = useState<MyFounder | null>(null);
  const [seats, setSeats] = useState<FounderSeats | null>(null);
  const [savings, setSavings] = useState<MySavings | null>(null);
  useEffect(() => {
    getMySavings().then(setSavings).catch(() => setSavings(null));
    getMyFounder().then(setFounder).catch(() => setFounder(null));
    getMySubscription().then(setSubscription).catch(() => setSubscription(null));
  }, []);
  const founderCountry = code ?? null;
  useEffect(() => {
    if (!founderCountry) return;
    getFounderSeats(founderCountry).then(setSeats).catch(() => setSeats(null));
  }, [founderCountry]);

  const pad = { paddingTop: insets.top + space.xxl, paddingBottom: clearance + space.section };

  // تعذّر الملفُّ ⇐ يُقال ذلك لا دوّامةٌ بلا نهاية
  if (!profile && profileError && !profileLoading)
    return (
      <View style={[styles.root, styles.center, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-account">
        <Txt v="label" color={ui.c.text} center testID="account-error">
          {profileError}
        </Txt>
        <Button testID="account-retry" label={tr('إعادة المحاولة')} kind="soft" size="md" onPress={() => void retryProfile()} />
      </View>
    );
  if (!profile)
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-account">
        <View style={[styles.content, pad]} testID="account-loading">
          <Skeleton height={96} round={radius.card} />
          <Skeleton height={76} round={radius.card} />
          <Skeleton height={220} round={radius.card} />
        </View>
      </View>
    );

  const { driver, user, vehicles, documents } = profile;
  const status = STATUS_LINE[driver.status];
  const vehicle = vehicles[0];

  // سطرُ الاشتراك ونبرتُه — نفسُ الحالات الأربع في شاشة الاشتراك
  const subLine = !subscription
    ? '…'
    : subscription.is_active && subscription.ambassador
      ? tr('دائم · سفير TAXO')
      : subscription.is_active
        ? tr('ساري · باقٍ {0}', { 0: countOf(subscription.days_remaining, DAYS) })
        : subscription.coverage_until
          ? tr('منتهٍ — جدّد للعودة للتوزيع')
          : tr('لا اشتراك — اشترك للبدء');
  // ولا لونَ قبل الجواب: لا يُقرأ «منتهٍ» عن اشتراكٍ ساري
  const subTone: Tone | null = !subscription ? null : !subscription.is_active ? 'danger' : subscription.ambassador ? 'ok' : subscription.days_remaining <= 1 ? 'warn' : 'ok';

  // المطلوبُ يُسأل لا المرفوعُ وحدَه — وصفرٌ مقروءٌ عطبٌ لا سلامة
  const rejectedDocs = documents.filter((document) => document.review_status === 'rejected').length;
  const pendingDocs = documents.filter((document) => document.review_status === 'pending').length;
  const missingDocs = REQUIRED_DOCUMENTS.filter((docType) => !documents.some((document) => document.doc_type === docType && document.review_status !== 'rejected')).length;
  const docsNote =
    rejectedDocs > 0
      ? tr('{0} مستند مرفوض — يحتاج رفعاً جديداً', { 0: digits(String(rejectedDocs)) })
      : missingDocs > 0
        ? tr('{0} مستند لم يُرفع بعد', { 0: digits(String(missingDocs)) })
        : pendingDocs > 0
          ? tr('{0} مستند قيد المراجعة', { 0: digits(String(pendingDocs)) })
          : tr('كل المستندات مقبولة');
  // المرفوضُ أحمرُ والناقصُ كهرمانيّ — ما ينتظر الكابتنَ يُرى، وما ينتظر الإدارةَ خافت
  const docsTone: Tone | null = rejectedDocs > 0 ? 'danger' : missingDocs > 0 ? 'warn' : null;

  const ink = (tone: Tone | null) => (tone === 'ok' ? ui.c.success : tone === 'warn' ? ui.c.warning : tone === 'danger' ? ui.c.danger : ui.c.muted);
  const soft = (tone: Tone | null) => (tone === 'ok' ? ui.c.successSoft : tone === 'warn' ? ui.c.warningSoft : tone === 'danger' ? ui.c.dangerSoft : ui.c.sunken);
  const rating = ratedAverage(driver.rating_avg);
  const list = [styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-account">
      <StatusScrim />
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, pad]} showsVerticalScrollIndicator={false}>
        {/* ── الرأس: الحرفُ في دائرةٍ والاسمُ والرقمُ والتقييم ── */}
        <View style={[styles.hero, { backgroundColor: ui.c.surface, borderColor: founder?.founder ? ui.c.accent : ui.c.line }]} testID="profile-hero">
          {/* الصورةُ التي يراها الركّابُ الآن — وبلا صورةٍ معتمَدةٍ حرفُ اسمه؛ وتبديلُها من «المركبة والوثائق» (تُراجَع) */}
          <Face id={user.id} load={getMyLivePhoto} name={user.name ?? 'T'} size={64} background={ui.c.accent} color={ui.c.headerInk} testID="account-face" />
          <View style={styles.grow}>
            <View style={styles.line}>
              <Txt v="heading" color={ui.c.text} numberOfLines={1} style={styles.shrink} testID="account-name">
                {user.name}
              </Txt>
              {driver.status === 'approved' ? (
                <View style={[styles.check, { backgroundColor: ui.c.success }]} accessibilityLabel={tr('معتمد')} testID="account-verified">
                  <LineIcon name="check" size={12} color={ui.c.surface} />
                </View>
              ) : null}
            </View>
            {founder?.founder && founder.number != null ? (
              <Press testID="account-founder-badge" label={tr('كابتن مؤسِّس')} onPress={() => onPage('founder')} style={styles.line}>
                <LineIcon name="star" size={14} color={ui.c.accent} />
                <Txt v="caption" color={ui.c.accent} style={styles.strong}>
                  {`${tr('كابتن مؤسِّس')} #${digits(String(founder.number))}${(founder.year ?? 1) >= 2 ? ` · ${tr('سنة {0}', { 0: digits(String(founder.year)) })}` : ''}`}
                </Txt>
              </Press>
            ) : null}
            {/* الرقمُ معرّفٌ يُقارَن ويُملى — والرقمُ والتقييمُ سطرٌ واحدٌ تحت الاسم */}
            <View style={styles.line}>
              <Txt v="caption" color={ui.c.muted} style={styles.num} testID="account-phone">
                {/* الرقمُ يُعزل باتّجاهه — وإلا قلب السطرُ العربيُّ علامةَ «+» إلى آخره (ظهر على S21) */}
                {user.phone ? `\u2066${country ? forDisplay(user.phone, country.dial_code) : user.phone}\u2069` : '—'}
              </Txt>
              {/* ولا «★ 0.00» لمن لم يُقيَّم بعد */}
              {rating ? (
                <View style={styles.rate} accessibilityLabel={tr('تقييمك {0}', { 0: digits(driver.rating_avg) })} testID="account-rating">
                  <LineIcon name="star" size={13} color={ui.c.accent} />
                  <Txt v="caption" color={ui.c.text} style={styles.num}>
                    {digits(driver.rating_avg)}
                  </Txt>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* ── «كن راكباً» — تحت الاسم مباشرةً، في سوقٍ مفتوحٍ وحدَه ── */}
        <BecomeButton />

        {/* ── بطاقاتُ المؤسِّس، أو المقاعدُ الباقيةُ لغيره ── */}
        {founder?.founder ? (
          <>
            <Group>{tr('بطاقات المؤسِّس')}</Group>
            <View style={list}>
              <StateRow testID="account-founder" icon="star" tone="warn" title={tr('بطاقة المؤسِّس')} sub={tr('البطاقة والشهادة وملصق السيارة')} onPress={() => onPage('founder')} ink={ink} soft={soft} />
            </View>
          </>
        ) : seats && seats.open && seats.remaining !== null ? (
          <View style={styles.line} testID="founder-seats">
            <LineIcon name="star" size={16} color={ui.c.accent} />
            <Txt v="label" color={ui.c.text}>
              {tr('باقي {0} مقعد مؤسِّس', { 0: digits(String(seats.remaining)) })}
            </Txt>
          </View>
        ) : null}

        <Group>{tr('الاشتراك')}</Group>
        <View style={list}>
          <StateRow testID="account-subscription" icon="card" tone={subTone} title={tr('الاشتراك')} sub={subLine} onPress={() => onPage('subscription')} ink={ink} soft={soft} />
        </View>

        <Group>{tr('الحساب')}</Group>
        <View style={list}>
          <StateRow testID="account-status" icon={status.icon} tone={status.tone} title={status.text} sub={docsNote} subTone={docsTone} ink={ink} soft={soft} />
          <Row testID="account-offers" icon="offers" label={tr('المهامُّ والمكافآت')} sub={tr('أيّامٌ مجّانيّةٌ من عروض TAXO')} onPress={() => onPage('offers')} />
          {levelsOn ? <Row testID="account-missions" icon="level" label={tr('مهامّي ومستواي')} sub={tr('مهامُّ الشهر وشاراتي')} onPress={onMissions} /> : null}
          <Row testID="account-referrals" icon="share" label={tr('ادعُ واربح')} sub={tr('رابطك وملصق سيارتك ومن دعوتَهم')} onPress={() => onPage('referrals')} />
        </View>

        {/* توثيقُ الجنس — بمفتاحه وحالته، بلا إبراز: مثبَّتٌ من الإدارة عن الهوية، ولا يُعدَّل من التطبيق */}
        {womenService ? (
          <View style={[list, styles.gender]} testID="account-gender">
            <View style={styles.line}>
              <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
                <LineIcon name="account" size={18} color={ui.c.text} />
              </View>
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {tr('الجنس')}
              </Txt>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {user.gender === 'female' ? tr('أنثى') : user.gender === 'male' ? tr('ذكر') : tr('غير مثبَّت')}
              </Txt>
            </View>
            <Txt v="caption" color={ui.c.muted}>
              {user.gender_verified_at
                ? tr('موثّق من الهوية بواسطة الإدارة · {0}', { 0: new Date(user.gender_verified_at).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) })
                : tr('قبل التثبيت لا تصلك الطلبات التي تحدّد جنساً — لا كطلباتٍ مرفوضة، بل لا تُعرض أصلاً.')}
            </Txt>
            <Txt v="caption" color={ui.c.muted}>
              {tr('لا يُعدَّل من التطبيق. للتصحيح راسل الدعم.')}
            </Txt>
          </View>
        ) : null}

        <Group>{tr('المركبة والوثائق')}</Group>
        <View style={list}>
          <Row testID="account-vehicle" icon="rides" label={tr('المركبة والمستندات')} sub={vehicle ? `${vehicle.make} ${vehicle.model}` : tr('لم تُسجّل مركبة بعد')} onPress={() => onPage('vehicle')} />
          {skinsOn ? <Row testID="account-garage" icon="garage" label={tr('مركباتي')} sub={tr('مركبتك على الخريطة والمتجر')} onPress={() => onPage('garage')} /> : null}
        </View>

        <Group>{tr('البطاقات والمدفوعات')}</Group>
        <View style={list}>
          <Row testID="account-cards" icon="card" label={tr('البطاقات المحفوظة')} sub={tr('بطاقاتُ الدفع التي حفظتَها')} onPress={() => onPage('cards')} />
          {/* بلا مفتاح: الدَّينُ ينشأ من العمل نفسِه، ومن عليه مستحقٌّ يُمنع — فلا بدّ أن يجد أين يسدّد */}
          <Row testID="account-debt" icon="cash" label={tr('المستحقّات')} sub={tr('ما عليك من عمولة رحلات قبضتَ أجرتها نقداً')} onPress={onDebt} />
          {savings && (savings.enabled || savings.goals.length > 0) ? (
            <Row testID="account-savings" icon="wallet" label={tr('حصّالتي')} sub={tr('أهدافك ومالك المجمّد — تفكّه بأي وقت')} onPress={() => onPage('savings')} />
          ) : null}
          {sellCardsOn ? <Row testID="account-sell-cards" icon="card" label={tr('بيع بطاقات TAXO')} sub={tr('اشترِ بطاقاتٍ بخصمٍ وبِعها للركّاب نقداً')} onPress={() => onPage('sell-cards')} /> : null}
          {advancesOn ? <Row testID="account-advances" icon="note" label={tr('السلفة')} sub={tr('سلفةٌ تُقتطع من أرباح رحلاتك')} onPress={() => onPage('advances')} /> : null}
        </View>

        <Group>{tr('الإعدادات')}</Group>
        <View style={list}>
          <Row testID="account-settings" icon="grid" label={tr('الإعدادات')} sub={tr('الإشعارات · المظهر · اسم كليك المستعار')} onPress={() => onPage('settings')} />
          {/* **المظهر هنا مؤقّتاً** حتى تُبنى «الإعدادات» — الإعدادُ الحقيقيّ نفسُه (داكن · فاتح · تلقائيّ بالساعة) بمفتاحه */}
          <View style={styles.modes} testID="account-appearance">
            {MODES.map((mode) => (
              <Chip
                key={mode}
                testID={`appearance-${mode}`}
                label={mode === 'dark' ? ui.pick('داكن', 'Sombre') : mode === 'light' ? ui.pick('فاتح', 'Clair') : ui.pick('تلقائيّ', 'Auto')}
                selected={appearance.choice === mode}
                onPress={() => appearance.setChoice(mode)}
              />
            ))}
          </View>
          <Row testID="account-permissions" icon="check" label={tr('أذونات الجهاز')} sub={tr('ما يمنع وصول الطلبات إليك، وما يُضعفه')} onPress={() => onPage('permissions')} />
          {/* سياسةُ الخصوصية والشروط — صفحتا دولتك ولغتك على الموقع */}
          {legalPages(code, language).map((page) => (
            <Row
              key={page.key}
              testID={`account-legal-${page.key}`}
              icon="note"
              label={page.key === 'privacy' ? tr('سياسة الخصوصية') : tr('شروط الاستخدام')}
              sub={page.key === 'privacy' ? tr('ما نجمعه ولماذا — وموقعك في الخلفية') : tr('اتفاقُك مع TAXO')}
              onPress={() => void Linking.openURL(page.url).catch(() => undefined)}
            />
          ))}
          <Row testID="account-licenses" icon="help" label={tr('حول التطبيق والتراخيص')} sub={tr('نسبةُ بيانات الخرائط ورخصُها')} onPress={() => onPage('licenses')} />
        </View>

        <Group>{tr('الدعم')}</Group>
        {/* **الطوارئُ خارجَ الرحلة** (أمرُ المالك ١/١/٢٠٢٧) — وفي الرحلة بابُها في بطاقتها */}
        <Emergency ride={null} country={code} onInk={false} />
        <View style={list}>
          <Row testID="account-support" icon="chat" label={tr('طلباتي')} sub={tr('محادثاتك مع الدعم والمفقودات والشكاوى')} onPress={onSupport} />
          {/* «تواصل معنا» على واتساب — رقمُ دولتك من اللوحة، وبلا رقمٍ لا صفّ */}
          {whatsapp ? (
            <Row testID="account-whatsapp" icon="chat" label={tr('تواصل معنا على واتساب')} sub={tr('فريقُ الدعم يردّ عليك هناك')} onPress={() => void Linking.openURL(whatsapp).catch(() => undefined)} />
          ) : null}
          {rateOn ? null : <Row testID="account-feedback" icon="note" label={tr('أرسل ملاحظة')} sub={tr('رأيُك أو خللٌ رأيتَه — يصل فريقَ TAXO مباشرة')} onPress={() => onPage('feedback')} />}
        </View>

        {rateOn ? (
          <>
            <Group>{tr('ساعدنا نتحسّن')}</Group>
            <View style={list}>
              {/* «قيّم التطبيق» يفتح بطاقةَ Google داخل التطبيق (لا المتجر) حيث تُمكن */}
              {googleReviewAvailable() ? (
                <Row testID="account-rate" icon="star" label={tr('قيّم التطبيق')} sub={tr('بطاقة Google داخل التطبيق، بدون ما تطلع منه')} onPress={() => void rateNow('account')} />
              ) : null}
              <Row testID="account-feedback" icon="note" label={tr('شاركنا ملاحظاتك')} sub={tr('بتوصل للدعم مباشرة وبخصوصيّة')} onPress={() => onPage('feedback')} />
            </View>
          </>
        ) : null}

        <View style={list}>
          <Row testID="account-delete" icon="close" label={tr('حذف الحساب')} sub={tr('يُحذف نهائياً بعد 30 يوماً — واسحب رصيدك خلالها')} onPress={() => onPage('delete')} />
        </View>

        <FollowUs country={code} app="captain" />

        <Button testID="account-signout" label={tr('تسجيل الخروج')} kind="soft" size="md" onPress={() => void onSignOut()} />
        <SignOutEverywhere />
        {/* **رقمُ النسخة** (أمرُ المالك ١/١/٢٠٢٧) — رقمُ الشاشات التي يراها الآن، في الهاتفين */}
        <Txt v="caption" color={ui.c.muted} style={{ textAlign: 'center' }} testID="account-version">
          {ui.pick(`النسخة ${BUILD}`, `Version ${BUILD}`)}
        </Txt>
        {/* شاشةُ القياس — لحزمة التجربة وحدَها */}
        {IS_TRIAL ? <Button testID="account-measure" label={ui.pick('شاشة القياس والتجارب', 'Écran de mesure')} kind="ghost" size="md" onPress={onMeasure} /> : null}
      </ScrollView>
    </View>
  );
}

/** **إنهاءُ كلِّ الجلسات** — لهاتفٍ أو حاسوبٍ ضاع. ويُسأل قبل أن يقع بورقةِ تأكيد: يُخرج الكابتنَ من هذا الجهاز أيضاً */
function SignOutEverywhere() {
  const ui = useUi();
  const { signOutEverywhere } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await signOutEverywhere();
    } catch (caught) {
      // نصُّ الخادم كما هو
      setError(caught instanceof Error ? caught.message : tr('تعذّر إنهاء الجلسات — أعد المحاولة'));
      setBusy(false);
    }
  }

  return (
    <>
      <Button testID="account-endall" label={tr('إنهاء كل الجلسات')} kind="ghost" size="md" onPress={() => setConfirming(true)} />
      {/* زرُّ الرجوع يغلقها — وأثناء الإنهاء لا تُغلق */}
      <Sheet open={confirming} onClose={busy ? () => undefined : () => setConfirming(false)} title={tr('إنهاء كل الجلسات')} testID="endall-sheet">
        <View style={styles.sheet}>
          <Txt v="label" color={ui.c.muted} testID="endall-body">
            {tr('تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك ولا طلباتُ الرحلات إلى أيٍّ منها. استعمله إن ضاع هاتفٌ أو حاسوب.')}
          </Txt>
          {error ? (
            <Txt v="label" color={ui.c.danger} testID="endall-error">
              {error}
            </Txt>
          ) : null}
          <Button testID="endall-yes" label={tr('إنهاء كل الجلسات')} kind="danger" busy={busy} disabled={busy} onPress={() => void confirm()} />
          <Button testID="endall-no" label={tr('رجوع')} kind="ghost" disabled={busy} onPress={() => setConfirming(false)} />
        </View>
      </Sheet>
    </>
  );
}

function Group({ children }: { children: string }) {
  const ui = useUi();
  return (
    <Txt v="label" color={ui.c.muted} style={styles.group}>
      {children}
    </Txt>
  );
}

/** صفُّ حالٍ: مربّعُ أيقونةٍ بنبرته، وعنوانٌ وسطرٌ تحته — ويُضغط إن كان له باب */
function StateRow({
  testID,
  icon,
  tone,
  title,
  sub,
  subTone = null,
  onPress,
  ink,
  soft,
}: {
  testID: string;
  icon: LineName;
  tone: Tone | null;
  title: string;
  sub: string;
  subTone?: Tone | null;
  onPress?: () => void;
  ink: (tone: Tone | null) => string;
  soft: (tone: Tone | null) => string;
}) {
  const ui = useUi();
  const body = (
    <>
      <View style={[styles.tile, { backgroundColor: soft(tone) }]}>
        <LineIcon name={icon} size={18} color={tone ? ink(tone) : ui.c.text} />
      </View>
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {title}
        </Txt>
        <Txt v="caption" color={subTone ? ink(subTone) : ui.c.muted} testID={`${testID}-sub`}>
          {sub}
        </Txt>
      </View>
      {onPress ? <LineIcon name="forward" size={16} color={ui.c.muted} /> : null}
    </>
  );
  return onPress ? (
    <Press testID={testID} label={title} onPress={onPress} style={styles.row}>
      {body}
    </Press>
  ) : (
    <View style={styles.row} testID={testID}>
      {body}
    </View>
  );
}

/** صفٌّ في القائمة: أيقونةٌ وعنوانٌ وتلميحٌ وسهم */
function Row({ testID, icon, label, sub, onPress }: { testID: string; icon: LineName; label: string; sub: string; onPress: () => void }) {
  const ui = useUi();
  return (
    <Press testID={testID} label={label} onPress={onPress} style={styles.row}>
      <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
        <LineIcon name={icon} size={18} color={ui.c.text} />
      </View>
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {label}
        </Txt>
        <Txt v="caption" color={ui.c.muted}>
          {sub}
        </Txt>
      </View>
      <LineIcon name="forward" size={16} color={ui.c.muted} />
    </Press>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.xxl, padding: space.section },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  content: { paddingHorizontal: space.page, gap: space.lg },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.xxl, borderRadius: radius.card, borderWidth: 1, padding: space.xxl },
  check: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rate: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  group: { marginTop: space.lg, paddingHorizontal: space.sm, fontFamily: fonts.bold },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  gender: { padding: space.xxl, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 68, paddingVertical: space.lg, paddingHorizontal: space.xxl },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sheet: { gap: space.lg },
  modes: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.xxl, paddingBottom: space.lg },
});
