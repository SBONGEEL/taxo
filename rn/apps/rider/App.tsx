import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { type FoundationProbe, applyDirection, secureRefreshStore, useFoundation } from '@taxo/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BuildScreen, FoundationPanel, Gallery, MapTrial, TrialButton, UiProvider, useTaxoFonts } from '@taxo/ui';

// **المنقولُ كما هو** — عميلُ الخادم وعقدُه واللغة من التطبيق الحاليّ (`rn/packages/core/ported/rider`)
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
