import { StatusBar } from 'expo-status-bar';
import { setBackgroundColorAsync } from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { type FoundationProbe, GO_EVENT, IS_TRIAL, applyDirection, useFoundation, perfMark } from '@taxo/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BuildScreen, Button, FoundationPanel, Gallery, MapTrial, Opening, PageGround, QuietBoundary, TrialButton, Txt, Wordmark, useTaxoFonts, useUi } from '@taxo/ui';

// **المنقولُ كما هو** — عميلُ الخادم وعقدُه واللغة من التطبيق الحاليّ (`rn/packages/core/ported/rider`)
import { API_URL, hydrateTokens, tokens } from '@/api/client';
import { getConfig, getMe, login, logout } from '@/api/endpoints';
import type { CountryCode } from '@/api/types';
import { installCrashReports, reportBoundary } from '@/lib/crash-reports';
import { language, setLanguage } from '@/lib/i18n';
import { listenForInvite } from '@/lib/invite';
import { buildOpenStyle } from '@/lib/open-map-style';
import { retrySplash, splashText } from '@/lib/splash';

import { AppearanceProvider } from './src/appearance';
import { Boundary } from './src/Boundary';
import { Login } from './src/auth/Login';
import { Register } from './src/auth/Register';
import { ConnectionBanner } from './src/ConnectionBanner';
import { Restore } from './src/account/Restore';
import { Gates } from './src/Gates';
import { useHandoff } from './src/Handoff';
import { Shell } from './src/Shell';
import { openingSound } from './src/sound-greeting';
import { AppStateProvider, useAppState } from './src/state';

// **بيتُ رمز التجديد** يحقنه `lib/session` المنقولُ نفسُه لحظةَ تحميله (`setRefreshStore(nativeRefreshStore)`) — وتحته المخزنُ الآمن
// بالمفتاح نفسِه (`bridge/aparajita/secure-storage`)، فمن دخل قبل هذا البناء يبقى داخلاً.

const direction = applyDirection(language);

// كما في `main.tsx` للتطبيق الحاليّ: تقاريرُ الأعطال، ورمزُ الدعوة (رابطٌ أو مُحيلُ المتجر) — **مرّةً عند الإقلاع قبل أيِّ شاشة**
installCrashReports('rider');
listenForInvite();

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

/** داخلٌ ⇒ التطبيق (الرئيسيّةُ ج). خارجٌ ⇒ «الدخول» ومنه «أنشئ حسابك»؛ وشاشةُ القياس (وفيها دخولُ حساب التجربة بكلمته) بابٌ تحت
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
  // خارجاً: الدخولُ أوّلاً، ثمّ ما يختاره صاحبُه
  const [gate, setGate] = useState<'login' | 'register' | 'measure'>('login');
  // جلسةٌ من تطبيق الكابتن («كن راكباً») — ومن لا ملفَّ له يُفتح دخولُه ورقمُه مكتوب
  const [loginRound, setLoginRound] = useState(0);
  useHandoff(
    useCallback(() => {
      setGate('login');
      setLoginRound((round) => round + 1);
    }, []),
  );
  // رابطُ دعوةٍ فتح التطبيقَ ولا جلسة ⇒ «أنشئ حسابك» والرمزُ مكتوبٌ فيه (`lib/invite`)
  useEffect(() => {
    const go = (event: Event) => {
      if ((event as Event & { path?: string }).path?.startsWith('/register')) setGate('register');
    };
    globalThis.addEventListener(GO_EVENT, go);
    return () => globalThis.removeEventListener(GO_EVENT, go);
  }, []);
  // دخل ⇒ البوّابةُ تعود إلى أوّلها: من خرج بعد تسجيلٍ يجد «الدخول» لا «أنشئ حساباً» (قِيس على S21 في 2140)
  useEffect(() => {
    if (app.phase === 'in') setGate('login');
  }, [app.phase]);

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
  // **حسابٌ مجدولٌ للحذف**: شاشةُ الاستعادة مكانَ كلِّ شاشة (`Guarded` في التطبيق الحاليّ)
  if (app.phase === 'in' && !measure && app.user?.deletion_due_at) {
    return (
      <>
        <Restore dueAt={app.user.deletion_due_at} />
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
  return (
    <Foundation
      inside={app.phase === 'in'}
      onAuth={app.phase === 'out' ? () => setGate('login') : undefined}
      onLeave={() => {
        setMeasure(false);
        setGate('login');
        // ما تغيّر في شاشة القياس (دخولٌ أو خروج) يُقرأ من جديد
        void app.reload();
      }}
    />
  );
}

function Foundation({ inside, onLeave, onAuth }: { inside: boolean; onLeave: () => void; onAuth?: () => void }) {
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
        <Gallery app="rider" onClose={() => setGallery(false)} />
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
  return (
    <>
      <BuildScreen app="rider" lines={lines} direction={direction.wanted}>
        {inside ? (
          <TrialButton
            testID="measure-close"
            label={language === 'fr' ? 'Retour à l’application' : 'رجوع إلى التطبيق'}
            onPress={onLeave}
          />
        ) : null}
        {onAuth ? <TrialButton testID="measure-to-login" label={language === 'fr' ? 'Écran de connexion' : 'شاشة الدخول'} onPress={onAuth} /> : null}
        <FoundationPanel foundation={foundation} />
        <TrialButton
          testID="trial-map-open"
          label={language === 'fr' ? 'Essai : la carte' : 'تجربة: الخريطة'}
          onPress={() => setMap(true)}
        />
        <TrialButton
          testID="design-open"
          label={language === 'fr' ? 'Système de design' : 'نظام التصميم'}
          onPress={() => setGallery(true)}
        />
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
