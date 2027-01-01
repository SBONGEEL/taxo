// **بوّابتا الإقلاع** — بمنطق `lib/update-gate.tsx` و`lib/reconsent-gate.tsx` الحاليَّين ونصوصهما:
//   · **التحديث**: الخادمُ يحكم برقم الحزمة ودولة صاحبها. «مطلوب» نافذةٌ لا مخرجَ منها إلا «تحديث»، و«اختياريّ» تنبيهٌ يُغلق
//     ويسكت المدّةَ التي تقولها اللوحة. **وكلُّ سقوطٍ يُقرأ «لا جواب»**: لا يُحبس أحدٌ بسبب شبكة.
//   · **إعادةُ الموافقة**: سياسةٌ تغيّرت ⇐ ما تغيّر ونصُّها، و«أوافق» أو الخروج.

import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, openStorePage, radius, setDisplayAllowed, setTapHaptics, space, useLiveUpdate, useUpdateHold } from '@taxo/core';
import { Button, LineIcon, PageTexture, Press, Txt, useUi, Wordmark } from '@taxo/ui';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

import { ApiError, tokens } from '@/api/client';
import { acceptPolicies, getActiveRide, getAppVersion, pendingPolicies } from '@/api/endpoints';
import type { AppVersion, PendingPolicy } from '@/api/types';
import { useFeature } from '@/lib/config';
import { language, tr } from '@/lib/i18n';
import { isActive, useRide } from '@/lib/ride';

import { reportAppUpdate } from './live-report';
import { Tour } from './Tour';
import { useAppState } from './state';

const APP = 'driver' as const;
/** صفحةُ التحميل — لمن لا يعمل عنده المتجر */
const SITE = 'https://taxo.tajora.ly/download';
/** **الحكمُ «إجباريّ» يُتذكَّر لرقم هذه الحزمة** (١/١/٢٠٢٧): كان الفتحُ الثاني يعرض الرئيسيّةَ ثوانيَ حتى يجيب الخادم، فمن ضغط «رجوع» وعاد تخطّاها.
 *  ورقمٌ جديدٌ بعد التحديث لا يطابقها فلا تظهر له أبداً، وجوابٌ غيرُ «إجباريّ» يمحوها */
const FORCED_KEY = 'taxo.update.forced';
/** حزمةُ هذا التطبيق على موقعنا — بتوقيع المتجر نفسِه، فتُثبَّت فوق القديمة ويبقى الحساب */
const SITE_APK = 'https://taxo.tajora.ly/downloads/taxo-driver.apk';
/** أسماءُ التخزين نفسُها — ما أسكته في التطبيق الحاليّ يبقى مُسكَتاً بعد الترقية */
const SNOOZE_KEY = 'taxo.update.snoozed_until';
const COUNTRY_KEY = 'taxo.update.country';
/** نيّةُ الاتصال كما يكتبها `lib/ride` */
const INTENT_KEY = 'taxo.driver.online-intent';

const TITLE: Record<string, string> = { privacy_policy: tr('سياسة الخصوصية'), terms_of_use: tr('شروط الاستخدام') };

/** **`min_online_build`** (أمرُ المالك ١/١/٢٠٢٧): دونها لا يستقبل الكابتن، **وحسابُه والدعمُ مفتوحان** — غيرُ `forced` الذي يقفل التطبيق */
type Verdict = AppVersion & { min_online_build?: number | null; own: number | null };

async function ownBuild(): Promise<number | null> {
  const build = Number((await App.getInfo()).build);
  return Number.isFinite(build) && build > 0 ? build : null;
}

/** ما تذكّره الهاتفُ لهذه الحزمة — قبل أن يجيب الخادم */
async function rememberedVersion(): Promise<Verdict | null> {
  try {
    const kept = JSON.parse(localStorage.getItem(FORCED_KEY) ?? 'null') as { own: number; answer: Verdict } | null;
    return kept && kept.own === (await ownBuild()) ? kept.answer : null;
  } catch {
    return null;
  }
}

async function askVersion(): Promise<Verdict | null> {
  const platform = Capacitor.getPlatform();
  if (platform !== 'android' && platform !== 'ios') return null;
  try {
    const own = await ownBuild();
    const answer = await getAppVersion(APP, own, platform, null, localStorage.getItem(COUNTRY_KEY));
    const told: Verdict = { ...answer, own };
    if (told.state === 'forced' && own !== null) localStorage.setItem(FORCED_KEY, JSON.stringify({ own, answer: told }));
    else localStorage.removeItem(FORCED_KEY);
    return told;
  } catch {
    return null;
  }
}

/** يُنادى عند الظهور — والتطبيقُ العائدُ من الخلفيّة يسأل من جديد */
function useOnShow(run: () => void): void {
  useEffect(() => {
    run();
    const shown = () => {
      if (!document.hidden) run();
    };
    document.addEventListener('visibilitychange', shown);
    // ومن أقلع بلا شبكةٍ يُسأل حين تعود
    globalThis.addEventListener('online', run);
    return () => {
      document.removeEventListener('visibilitychange', shown);
      globalThis.removeEventListener('online', run);
    };
  }, [run]);
}

export function Gates({ children }: { children: ReactNode }) {
  const user = useAppState().user;
  const country = user?.country_code;
  // **الإجباريُّ لا يقطع رحلةً ولا طلباً ولا تحصيلاً** (الأمرُ العاشر) — يظهر لحظةَ يفرغ
  const { ride, offer, online, connecting, goOnline, goOffline, clearError } = useRide();
  const held = useUpdateHold(isActive(ride) || offer !== null, async () =>
    user ? !isActive(await getActiveRide()) : tokens.refresh() === null,
  );
  // **التحديثُ المباشر** — لا يُسأل ولا يُركَّب حيث لا يظهر «حدّث» أيضاً: رحلةٌ أو طلبٌ أو تحصيل
  useLiveUpdate({ hold: held, onRunning: user ? (update, bundle) => reportAppUpdate('captain', update, bundle) : undefined });
  const haptics = useFeature(country, 'haptics');
  useEffect(() => setTapHaptics(haptics), [haptics]);
  const display = useFeature(country, 'display_accessibility');
  useEffect(() => setDisplayAllowed(display), [display]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [muted, setMuted] = useState(() => Date.now() < (Number(localStorage.getItem(SNOOZE_KEY) ?? '0') || 0));
  useOnShow(
    useCallback(() => {
      void rememberedVersion().then((kept) => {
        if (kept !== null) setVerdict((now) => now ?? kept);
      });
      void askVersion().then((answer) => {
        if (answer !== null) setVerdict(answer);
      });
    }, []),
  );
  // حدُّ اللوحة لكلِّ دولة — يُقرأ في الإقلاع القادم قبل أن تُعرف الجلسة
  useEffect(() => {
    if (country) localStorage.setItem(COUNTRY_KEY, country);
  }, [country]);

  const url = verdict?.download_url ?? null;
  const blocked = verdict?.state === 'forced' && url !== null && !held;
  // **المحجوبُ يخرج من الاستقبال**: لا يُعرض طلبٌ على شاشةٍ لا تقبله. **ونيّتُه تبقى** فيعود متّصلاً بعد التحديث، أو لحظةَ يُطفأ الإجبار
  const paused = useRef(false);
  useEffect(() => {
    if (blocked && online) {
      paused.current = true;
      goOffline();
      localStorage.setItem(INTENT_KEY, '1');
    } else if (!blocked && paused.current) {
      paused.current = false;
      goOnline();
    }
  }, [blocked, online, goOnline, goOffline]);
  // **نسخةٌ دون حدِّ الاستقبال لا تتّصل** — الشاشةُ تقول وتُغلق إلى حسابه والدعم، وتعود كلّما ضغط «ابدأ الاستقبال». والخادمُ يرفض كذلك
  const minimum = verdict?.min_online_build ?? null;
  const old = minimum !== null && verdict?.own != null && verdict.own < minimum && url !== null && !blocked && !held;
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!old || !(online || connecting)) return;
    goOffline();
    clearError();
    // **ونيّتُه تبقى** — يعود متّصلاً وحدَه بعد أن يحدّث
    localStorage.setItem(INTENT_KEY, '1');
    setClosed(false);
  }, [old, online, connecting, goOffline, clearError]);
  const update = () => {
    if (!url) return;
    openStorePage(url);
  };
  if (blocked && verdict) {
    return <MustUpdate onUpdate={update} />;
  }
  return (
    <>
      {children}
      {verdict?.state === 'optional' && url && !muted && !old ? (
        <Offer
          notes={verdict.release_notes}
          onUpdate={update}
          onLater={() => {
            localStorage.setItem(SNOOZE_KEY, String(Date.now() + (verdict.reminder_hours ?? 24) * 3_600_000));
            setMuted(true);
          }}
        />
      ) : null}
      {old && !closed ? <UpdateToWork notes={verdict?.release_notes ?? null} onUpdate={update} onClose={() => setClosed(true)} /> : <Tour />}
      {country ? <Reconsent /> : null}
    </>
  );
}

/** **«حدّث التطبيق لتستقبل الطلبات»** — زرُّ المتجر، وزرُّ الموقع لمن لا يعمل عنده، وبابٌ إلى حسابه والدعم */
function UpdateToWork({ notes, onUpdate, onClose }: { notes: string | null; onUpdate: () => void; onClose: () => void }) {
  const ui = useUi();
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Page>
        <View style={styles.middle} testID="update-to-work" accessibilityRole="alert">
          <LineIcon name="retry" size={44} />
          <Txt style={styles.title}>{ui.pick('حدّث التطبيق لتستقبل الطلبات', 'Mettez à jour pour recevoir des courses')}</Txt>
          <Txt style={styles.notes}>{notes || ui.pick('نسختك قديمة، ولا تصلك الطلبات حتى تحدّث.', 'Votre version est ancienne : aucune course avant la mise à jour.')}</Txt>
          <View style={[styles.wide, { gap: space.md }]}>
            <Button testID="update-to-work-store" label={ui.pick('تحديث من Google Play', 'Mettre à jour sur Google Play')} kind="primary" size="lg" onPress={onUpdate} />
            {/* **زرٌّ واحد** (أمرُ المالك ١/١/٢٠٢٧ بعد الظهر) — وما سواه سطران صغيران تحته */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', gap: space.md }}>
              <Press testID="update-to-work-site" label={ui.pick('نزّله من الموقع', 'Depuis le site')} onPress={() => void Linking.openURL(SITE).catch(() => undefined)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md }}>
                <Txt v="label" color={ui.c.muted}>{ui.pick('نزّله من الموقع', 'Depuis le site')}</Txt>
              </Press>
              <Press testID="update-to-work-close" label={ui.pick('حسابي والدعم', 'Mon compte et l’aide')} onPress={onClose} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md }}>
                <Txt v="label" color={ui.c.muted}>{ui.pick('حسابي والدعم', 'Mon compte et l’aide')}</Txt>
              </Press>
            </View>
          </View>
        </View>
      </Page>
    </Modal>
  );
}

/** **«تحديثٌ إجباريٌّ للجميع»** (أمرُ المالك ١/١/٢٠٢٧ مساءً، بنصوصه): صفحةٌ كاملةٌ مكانَ التطبيق — زرٌّ واحد، ولا «لاحقاً» ولا إغلاق. والتطبيقُ تحتها غيرُ
 *  مرسومٍ أصلاً، فزرُّ الرجوع يخرج إلى شاشة الهاتف ولا يتخطّاها. وتزول وحدَها: النسخةُ الجديدةُ جوابُها «سليم»، والجلسةُ كما هي. */
function MustUpdate({ onUpdate }: { onUpdate: () => void }) {
  const ui = useUi();
  const site = ui.pick('ما فتح المتجر؟ نزّل من موقعنا', 'Le magasin ne s’ouvre pas ? Téléchargez depuis notre site');
  return (
    <Page>
      <View style={styles.middle} testID="update-forced" accessibilityRole="alert">
        <Wordmark size={34} color={ui.c.text} back={ui.c.text} front={ui.c.accent} />
        <Txt style={styles.title}>{ui.pick('حدّث التطبيق لتستقبل الطلبات. حسابك ورصيدك كما هما 🧡', 'Mettez l’application à jour pour recevoir des courses. Votre compte et votre solde restent inchangés 🧡')}</Txt>
        <View style={[styles.wide, { gap: space.sm }]}>
          <Button testID="update-now" label={ui.pick('تحديث الآن', 'Mettre à jour')} kind="primary" size="lg" onPress={onUpdate} />
          <Press testID="update-site" label={site} onPress={() => void Linking.openURL(SITE_APK).catch(() => undefined)} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="label" color={ui.c.muted} center>
              {site}
            </Txt>
          </Press>
        </View>
      </View>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { backgroundColor: ui.c.ground, direction: ui.direction, paddingTop: insets.top + space.xxl, paddingBottom: Math.max(insets.bottom, space.xxl) }]}>
      <StatusBar style={ui.scheme === 'dark' ? 'light' : 'dark'} />
      <PageTexture />
      {children}
    </View>
  );
}

function Offer({ notes, onUpdate, onLater }: { notes: string | null; onUpdate: () => void; onLater: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.offer, { bottom: Math.max(insets.bottom, space.xxl) + 86, backgroundColor: ui.c.surface, borderColor: ui.c.line, direction: ui.direction }]} testID="update-optional">
      <Txt style={styles.offerTitle}>{notes || tr('حدّث الآن')}</Txt>
      <View style={styles.pair}>
        <Button testID="update-offer-now" label={tr('حدّث الآن')} kind="primary" size="sm" onPress={onUpdate} style={styles.grow} />
        <Button testID="update-later" label={tr('لاحقاً')} kind="ghost" size="sm" onPress={onLater} style={styles.grow} />
      </View>
    </View>
  );
}

function Reconsent() {
  const ui = useUi();
  const app = useAppState();
  const [docs, setDocs] = useState<PendingPolicy[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ask = useCallback(() => {
    pendingPolicies(APP)
      .then((answer) => setDocs(answer.pending))
      .catch(() => undefined);
  }, []);
  useOnShow(ask);
  if (docs.length === 0) return null;
  const agree = async () => {
    setError(null);
    try {
      const answer = await acceptPolicies(
        APP,
        docs.map((doc) => doc.id),
      );
      setDocs(answer.pending);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر حفظ موافقتك — تحقّق من الاتصال وأعد المحاولة.'));
      ask();
    }
  };
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => undefined}>
      <Page>
        <Txt style={styles.title} testID="reconsent">
          {tr('حدّثنا شروطَنا')}
        </Txt>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.docs}>
          {docs.map((doc) => {
            const french = language === 'fr' && Boolean(doc.body_fr);
            const body = french ? (doc.body_fr ?? '') : doc.body_ar;
            const changes = french ? doc.changes_fr : doc.changes_ar;
            const shown = open === doc.id;
            return (
              <View key={doc.id} style={[styles.doc, { backgroundColor: ui.c.surface }]}>
                <Txt style={styles.offerTitle}>{`${TITLE[doc.doc_type] ?? doc.doc_type} · v${doc.version}`}</Txt>
                {doc.accepted_version !== null ? <Txt style={styles.small}>{tr('ما تغيّر منذ النسخة {0} التي وافقتَ عليها:', { 0: String(doc.accepted_version) })}</Txt> : null}
                {(changes ?? []).map((line) => (
                  <Txt key={line} style={styles.body}>{`• ${line.replace(/^[-•]\s*/, '')}`}</Txt>
                ))}
                <Press testID={`reconsent-read-${doc.doc_type}`} onPress={() => setOpen(shown ? null : doc.id)} label={shown ? tr('إخفاء النص الكامل') : tr('اقرأ النص الكامل')} style={styles.read}>
                  <Txt color={ui.c.accentText} style={styles.offerTitle}>
                    {shown ? tr('إخفاء النص الكامل') : tr('اقرأ النص الكامل')}
                  </Txt>
                </Press>
                {shown ? <Txt style={styles.body}>{body.trim()}</Txt> : null}
              </View>
            );
          })}
        </ScrollView>
        {error ? (
          <Txt color={ui.c.danger} style={styles.body}>
            {error}
          </Txt>
        ) : null}
        <Button testID="reconsent-agree" label={tr('أوافق')} kind="primary" size="lg" onPress={agree} />
        <Button testID="reconsent-leave" label={tr('لا أوافق — تسجيل الخروج')} kind="ghost" size="md" onPress={() => void app.signOut()} />
      </Page>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  wide: { alignSelf: 'stretch' },
  page: { flex: 1, paddingHorizontal: space.page, gap: space.md },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 32, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 23 },
  notes: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 26, textAlign: 'center' },
  small: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  offer: { position: 'absolute', left: space.page, right: space.page, borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.md, zIndex: 60, elevation: 60 },
  offerTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 21 },
  pair: { flexDirection: 'row', gap: space.md },
  docs: { gap: space.md, paddingBottom: space.md },
  doc: { borderRadius: radius.field, padding: space.xl, gap: 6 },
  read: { minHeight: 44, justifyContent: 'center' },
});
