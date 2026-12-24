import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  type FoundationProbe,
  applyDirection,
  callShellPluginLater,
  registerPlugin,
  secureRefreshStore,
  useFoundation,
} from '@taxo/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  BuildScreen,
  FoundationPanel,
  Gallery,
  MapTrial,
  NativeTrial,
  type NativeTrialActions,
  TrialButton,
  UiProvider,
  useTaxoFonts,
} from '@taxo/ui';

// **المنقولُ كما هو** — عميلُ الخادم وعقدُه واللغة من التطبيق الحاليّ (`rn/packages/core/ported/captain`)
import { API_URL, hydrateTokens, setRefreshStore, tokens } from '@/api/client';
import { getConfig, getMe, login, logout } from '@/api/endpoints';
import type { CountryCode } from '@/api/types';
import { language, setLanguage } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';

// **بيتُ رمز التجديد يُحقن قبل أيِّ رسم** — كما يفعل `lib/session` في التطبيق الحاليّ: الإقلاعُ يقرؤه
setRefreshStore(secureRefreshStore);

const direction = applyDirection(language);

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

/** الجذر: الخطّان، وحوافُّ الشاشة، وسياقُ نظام التصميم — ثمّ ما تحته */
export default function App() {
  const fontsReady = useTaxoFonts();
  if (!fontsReady) return null;
  return (
    <SafeAreaProvider>
      <UiProvider direction={direction.wanted} french={language === 'fr'}>
        <Foundation />
      </UiProvider>
    </SafeAreaProvider>
  );
}

function Foundation() {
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
  // **تجربةُ الأصليّ المنقول** (الثالثة): الزرُّ العائم وبطاقةُ الطلب فوق القفل
  const [native, setNative] = useState(false);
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
        <NativeTrial
          actions={nativeTrial}
          direction={direction.wanted}
          french={language === 'fr'}
          onClose={() => setNative(false)}
        />
        <StatusBar style="auto" />
      </>
    );
  }
  return (
    <>
      <BuildScreen app="captain" lines={lines} direction={direction.wanted}>
        <FoundationPanel foundation={foundation} />
        <TrialButton
          testID="trial-map-open"
          label={language === 'fr' ? 'Essai : la carte' : 'تجربة: الخريطة'}
          onPress={() => setMap(true)}
        />
        <TrialButton
          testID="trial-native-open"
          label={language === 'fr' ? 'Essai : bouton flottant et carte' : 'تجربة: الزرّ العائم وبطاقة الطلب'}
          onPress={() => setNative(true)}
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
