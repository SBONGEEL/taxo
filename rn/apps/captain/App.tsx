import { StatusBar } from 'expo-status-bar';
import { setBackgroundColorAsync } from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { type FoundationProbe, IS_TRIAL, applyDirection, callShellPluginLater, registerPlugin, useFoundation, perfMark } from '@taxo/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  BuildScreen,
  Button,
  FoundationPanel,
  Gallery,
  MapTrial,
  NativeTrial,
  type NativeTrialActions,
  Opening,
  PageGround,
  QuietBoundary,
  TrialButton,
  Txt,
  Wordmark,
  useTaxoFonts,
  useUi,
} from '@taxo/ui';

// **المنقولُ كما هو** — عميلُ الخادم وعقدُه واللغة من التطبيق الحاليّ (`rn/packages/core/ported/captain`)
import { API_URL, hydrateTokens, tokens } from '@/api/client';
import { getConfig, getMe, login, logout } from '@/api/endpoints';
import type { CountryCode } from '@/api/types';
import { useDriver } from '@/lib/driver';
import { installCrashReports, reportBoundary } from '@/lib/crash-reports';
import { language, setLanguage } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';
import { listenForSource } from '@/lib/source';
import { keepSessionFresh } from '@/lib/launcher';
import { retrySplash, splashText } from '@/lib/splash';

import { AppearanceProvider } from './src/appearance';
import { Boundary } from './src/Boundary';
import { Login } from './src/auth/Login';
import { Pending } from './src/auth/Pending';
import { Register } from './src/auth/Register';
import { RegisterDocuments } from './src/auth/RegisterDocuments';
import { ConnectionBanner } from './src/ConnectionBanner';
import { Gates } from './src/Gates';
import { toggleSampleFile } from './src/files';
import { useHandoff } from './src/Handoff';
import { Shell } from './src/Shell';
import { openingSound } from './src/sound-greeting';
import { AppStateProvider, useAppState } from './src/state';

// **بيتُ رمز التجديد** يحقنه `lib/session` المنقولُ نفسُه لحظةَ تحميله (`setRefreshStore(nativeRefreshStore)`) — وتحته المخزنُ الآمن
// بالمفتاح نفسِه (`bridge/aparajita/secure-storage`)، فمن دخل قبل هذا البناء يبقى داخلاً.

const direction = applyDirection(language);
// رمزُ القبول يبقى صالحاً والتطبيقُ ممسوحٌ من القائمة والكابتنُ متّصل
keepSessionFresh();

// كما في `main.tsx` للتطبيق الحاليّ: تقاريرُ الأعطال، ورمزُ رابط التتبّع (مُحيلُ المتجر) — **مرّةً عند الإقلاع قبل أيِّ شاشة**
installCrashReports('driver');
listenForSource();

const probe: FoundationProbe = {
  language,
  apiUrl: API_URL,
  getConfig: () => getConfig(),
  setLanguage,
  hydrate: hydrateTokens,
  hasTokens: () => tokens.access() !== null || tokens.refresh() !== null,
  getMe: () => getMe(),
  login: (phone, password, country) => login(phone, password, country as CountryCode),
  saveTokens: (pair) => tokens.save(pair),
  logout: async () => {
    const refresh = tokens.refresh();
    try {
      // **الإبطالُ على الخادم قبل المحو** — رمزٌ يُمحى من الهاتف وحدَه يبقى صالحاً عند من نسخه
      if (refresh) await logout(refresh);
    } finally {
      tokens.clear();
    }
  },
};

// **الأصليُّ المنقول** (التجربةُ الثالثة): الأبوابُ بأسمائها في التطبيق الحاليّ — `OfferAlert` و`Launcher`
interface OfferAlertDoor {
  status(): Promise<{ overlay: boolean; notifications: boolean; fullScreenIntent: boolean; offerChannel: boolean }>;
  requestOverlay(): Promise<void>;
  hide(): Promise<void>;
}
interface LauncherDoor {
  setPrefs(prefs: Record<string, boolean | string | null>): Promise<void>;
}
const offerAlert = registerPlugin<OfferAlertDoor>('OfferAlert');
const launcher = registerPlugin<LauncherDoor>('Launcher');

let trialOffers = 0;
const nativeTrial: NativeTrialActions = {
  status: () => offerAlert.status(),
  openOverlaySettings: () => offerAlert.requestOverlay(),
  // المفتاحان اللذان يكتبهما التطبيقُ الحاليّ: مفتاحُ السوق، و«متّصل» الآن
  // و«ما أُخفي بالسحب يعود باتّصالٍ جديد» (`StatusBubble.resetDismissed`) — هنا التشغيلُ هو الاتّصالُ الجديد
  bubble: (on) => launcher.setPrefs({ status_bubble: on, online: on, ...(on ? { status_bubble_dismissed: null } : {}) }),
  offerLater: (delaySeconds) => {
    trialOffers += 1;
    // حمولةُ `OfferAlert.show` كما يرسلها التطبيقُ الحاليّ — **بياناتُ تجربةٍ مكتوبٌ عليها ذلك**، لا طلبَ في الخادم
    callShellPluginLater(
      'OfferAlert',
      'show',
      {
        rideId: `trial-${trialOffers}`,
        fare: '0.000',
        currency: language === 'fr' ? 'essai' : 'تجربة',
        method: '',
        category: language === 'fr' ? 'Carte d’essai' : 'بطاقة تجربة',
        distance: '',
        pickup: language === 'fr' ? 'Essai — départ' : 'تجربة — نقطة الانطلاق',
        drop: language === 'fr' ? 'Essai — arrivée' : 'تجربة — الوجهة',
        seconds: 25,
      },
      delaySeconds * 1000,
    );
  },
  hideOffer: () => offerAlert.hide(),
};

/** الجذر: الخطّان، وحوافُّ الشاشة، وسياقُ نظام التصميم، وحالُ التطبيق — ثمّ ما تحته */
export default function App() {
  const fontsReady = useTaxoFonts();
  if (!fontsReady) return null;
  perfMark('fonts');
  return (
    <SafeAreaProvider>
      <AppearanceProvider direction={direction.wanted} french={language === 'fr'}>
        <AppStateProvider>
          {/* **أرضُ التطبيق ونقشُها مرّةً واحدة**: جذورُ الشاشات شفّافةٌ فوقها (`PageTexture.tsx`) */}
          <PageGround style={styles.ground}>
            <Boundary>
              <Gates>
                <Root />
              </Gates>
            </Boundary>
          </PageGround>
        </AppStateProvider>
        {/* فوق كلِّ شيءٍ مرّةً لكلِّ إقلاعٍ بارد — **خارجَ حال التطبيق**: شجرةُ الكابتن تُعاد حين تُقرأ الجلسة (`LiveRide`) فكانت تقطعها (S21، 2279) */}
        <QuietBoundary onCaught={reportBoundary}>
          <Opening onStart={openingSound} />
        </QuietBoundary>
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}

/** داخلٌ ⇒ التطبيق (الرئيسيّةُ ج). خارجٌ ⇒ «الدخول» ومنه «كابتن جديد؟»؛ وشاشةُ القياس (وفيها دخولُ حساب التجربة بكلمته) بابٌ تحت
 *  شاشة الدخول **في النسخة التجريبيّة وحدَها** — حساباتُ التجربة تدخل بكلمتها لا برمز */
function Root() {
  const app = useAppState();
  const ui = useUi();
  // نافذةُ البداية برتقاليّة (`with-launch-color.js`) — وبعد أوّل رسمٍ تعود إلى أرض التطبيق، فلا تظهر خلف لوحة المفاتيح
  useEffect(() => {
    void setBackgroundColorAsync(ui.c.ground).catch(() => undefined);
  }, [ui.c.ground]);
  // شاشةُ القياس والتجارب تُفتح من «حسابي» — ما دامت التجاربُ تُقاس
  const [measure, setMeasure] = useState(false);
  // خارجاً: الدخولُ أوّلاً، ثمّ ما يختاره صاحبُه — ويعود إلى أوّله حين يُفتح الحساب
  const [gate, setGate] = useState<'login' | 'register' | 'measure'>('login');
  // من «قيد المراجعة» إلى «الوثائق» ليكمل ما ينقص — ويعود إليها
  const [documents, setDocuments] = useState(false);
  const driver = useDriver();
  const inside = app.phase === 'in';
  // جلسةٌ من تطبيق الراكب («كن سائقاً») — ومن لا ملفَّ له يُفتح دخولُه ورقمُه مكتوب
  const [loginRound, setLoginRound] = useState(0);
  useHandoff(
    useCallback(() => {
      setGate('login');
      setLoginRound((round) => round + 1);
    }, []),
  );
  const approved = driver.profile?.driver.status === 'approved';
  useEffect(() => {
    if (inside) setGate('login');
    if (!inside || approved) setDocuments(false);
  }, [inside, approved]);

  if (app.phase === 'boot') {
    return (
      <View style={[styles.boot, { backgroundColor: ui.c.bg }]} testID="app-boot">
        <StatusBar style={ui.scheme === 'dark' ? 'light' : 'dark'} />
        <Wordmark size={30} color={ui.c.text} back={ui.c.accent} front={ui.c.text} />
        <ActivityIndicator color={ui.c.accent} />
        {/* حالُ الوصول إلى الخادم بنصوص التطبيق الحاليّ الثلاثة — ومع «متوقّف» رمزٌ فنّيٌّ قصير، ولكلٍّ زرُّ إعادة */}
        {app.splash.status !== null ? (
          <View style={styles.bootTrouble} testID="boot-trouble">
            <Txt v="body" color={ui.c.muted} style={styles.bootText}>
              {splashText(app.splash.status)}
            </Txt>
            {app.splash.code ? (
              <Txt v="caption" color={ui.c.muted}>
                {app.splash.code}
              </Txt>
            ) : null}
            <Button testID="boot-retry" label={ui.pick('أعد المحاولة', 'Réessayer')} kind="soft" size="md" onPress={retrySplash} />
          </View>
        ) : null}
        <StatusBar style="auto" />
      </View>
    );
  }
  // **جذرُ الكابتن كما في الحاليّ** (`DriverHome`): المعتمَدُ يرى الرئيسيّة، ومن لا مركبةَ له يُساق إلى «المركبة والوثائق»، ومن قدّم يرى
  // سببَ انتظاره. والملفُّ الذي لم يصل بعدُ لا يُرسم تحته شيءٌ يُظنّ رئيسيّةً — وتعذُّرُه يترك الرئيسيّةَ ترسم حالَها كما كانت.
  if (inside && !measure && !driver.profile && driver.loading) {
    return (
      <View style={[styles.boot, { backgroundColor: ui.c.bg }]} testID="app-profile-loading">
        <ActivityIndicator color={ui.c.accent} />
        <StatusBar style={ui.scheme === 'dark' ? 'light' : 'dark'} />
      </View>
    );
  }
  if (inside && !measure && driver.profile && !approved) {
    const hasVehicle = driver.profile.vehicles.length > 0;
    return (
      <>
        {!hasVehicle || documents ? (
          <RegisterDocuments onBack={hasVehicle ? () => setDocuments(false) : undefined} />
        ) : (
          <Pending onDocuments={() => setDocuments(true)} onSignOut={app.signOut} />
        )}
        <StatusBar style={ui.scheme === 'dark' ? 'light' : 'dark'} />
      </>
    );
  }
  if (app.phase === 'out' && gate !== 'measure') {
    return (
      <>
        {gate === 'register' ? (
          <Register onLogin={() => setGate('login')} />
        ) : (
          <Login
            key={loginRound}
            onRegister={() => setGate('register')}
            footer={IS_TRIAL && <TrialButton testID="measure-open" label={language === 'fr' ? 'Version d’essai — écran de mesure' : 'نسخة تجريبيّة — شاشة القياس'} onPress={() => setGate('measure')} />}
          />
        )}
        <StatusBar style={ui.scheme === 'dark' ? 'light' : 'dark'} />
      </>
    );
  }
  if (app.phase === 'in' && !measure) {
    return (
      <>
        <Shell onMeasure={() => setMeasure(true)} />
        <ConnectionBanner />
        {/* أيقوناتُ شريط الحالة تتبع مظهرَ التطبيق المختار لا مظهرَ الهاتف */}
        <StatusBar style={ui.scheme === 'dark' ? 'light' : 'dark'} />
      </>
    );
  }
  return (
    <Foundation
      inside={app.phase === 'in'}
      onAuth={() => setGate('login')}
      onLeave={() => {
        setMeasure(false);
        setGate('login');
        // ما تغيّر في شاشة القياس (دخولٌ أو خروج) يُقرأ من جديد
        void app.reload();
      }}
    />
  );
}

function Foundation({ inside, onLeave, onAuth }: { inside: boolean; onLeave: () => void; onAuth: () => void }) {
  const foundation = useFoundation(probe);
  // **معرضُ نظام التصميم** — شاشةُ قياس: كلُّ لبنةٍ في الفاتح والداكن قبل أن تُبنى منها الشاشات
  const [gallery, setGallery] = useState(false);
  const lines = [
    ...foundation.lines,
    language === 'fr'
      ? `Sens : gauche→droite · système ${direction.systemMatches ? 'aligné' : 'au prochain démarrage'}`
      : `الاتّجاه: يمين←يسار · النظام ${direction.systemMatches ? 'مطابق' : 'من التشغيل التالي'}`,
  ];
  // **تجربةُ الخريطة** (الثانيةُ من الثلاث) تُفتح من هنا — شاشةُ قياسٍ لا تصميم
  const [map, setMap] = useState(false);
  const [sample, setSample] = useState(false);
  // **تجربةُ الأصليّ المنقول** (الثالثة): الزرُّ العائم وبطاقةُ الطلب فوق القفل
  const [native, setNative] = useState(false);

  // دخل حسابُ التجربة من هذه الشاشة ⇒ يُفتح التطبيقُ وحدَه
  const signedIn = foundation.session === 'in';
  useEffect(() => {
    if (signedIn && !inside) onLeave();
    // `onLeave` يتغيّر مع كلِّ رسم — الحكمُ بالحالَين وحدَهما
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, inside]);

  if (gallery) {
    return (
      <>
        <Gallery app="captain" onClose={() => setGallery(false)} />
        <StatusBar style="auto" />
      </>
    );
  }
  if (map) {
    return (
      <>
        <MapTrial buildStyle={buildOpenStyle} direction={direction.wanted} onClose={() => setMap(false)} />
        <StatusBar style="auto" />
      </>
    );
  }
  if (native) {
    return (
      <>
        <NativeTrial actions={nativeTrial} direction={direction.wanted} french={language === 'fr'} onClose={() => setNative(false)} />
        <StatusBar style="auto" />
      </>
    );
  }
  return (
    <>
      <BuildScreen app="captain" lines={lines} direction={direction.wanted}>
        {inside ? (
          <TrialButton testID="measure-close" label={language === 'fr' ? 'Retour à l’application' : 'رجوع إلى التطبيق'} onPress={onLeave} />
        ) : (
          <TrialButton testID="measure-login" label={language === 'fr' ? 'Retour à la connexion' : 'رجوع إلى الدخول'} onPress={onAuth} />
        )}
        <FoundationPanel foundation={foundation} />
        <TrialButton
          testID="trial-sample-file"
          label={sample ? 'صورةُ التجربة: مشغَّلة' : 'تجربة: صورةٌ جاهزة بدل ملفّات الهاتف'}
          onPress={() => setSample(toggleSampleFile())}
        />
        <TrialButton testID="trial-map-open" label={language === 'fr' ? 'Essai : la carte' : 'تجربة: الخريطة'} onPress={() => setMap(true)} />
        <TrialButton
          testID="trial-native-open"
          label={language === 'fr' ? 'Essai : bouton flottant et carte' : 'تجربة: الزرّ العائم وبطاقة الطلب'}
          onPress={() => setNative(true)}
        />
        <TrialButton testID="design-open" label={language === 'fr' ? 'Système de design' : 'نظام التصميم'} onPress={() => setGallery(true)} />
      </BuildScreen>
      <StatusBar style="auto" />
    </>
  );
}

const styles = StyleSheet.create({
  ground: { flex: 1 },
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
  bootTrouble: { alignItems: 'center', gap: 12, paddingHorizontal: 32 },
  bootText: { textAlign: 'center' },
});
