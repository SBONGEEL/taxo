import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { type FoundationProbe, applyDirection, secureRefreshStore, useFoundation } from '@taxo/core';
import { BuildScreen, FoundationPanel, MapTrial, TrialButton } from '@taxo/ui';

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

export default function App() {
  const foundation = useFoundation(probe);
  const lines = [
    ...foundation.lines,
    language === 'fr'
      ? `Sens : gauche→droite · système ${direction.systemMatches ? 'aligné' : 'au prochain démarrage'}`
      : `الاتّجاه: يمين←يسار · النظام ${direction.systemMatches ? 'مطابق' : 'من التشغيل التالي'}`,
  ];
  // **تجربةُ الخريطة** (الثانيةُ من الثلاث) تُفتح من هنا — شاشةُ قياسٍ لا تصميم
  const [map, setMap] = useState(false);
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
      <BuildScreen app="captain" lines={lines} direction={direction.wanted}>
        <FoundationPanel foundation={foundation} />
        <TrialButton
          testID="trial-map-open"
          label={language === 'fr' ? 'Essai : la carte' : 'تجربة: الخريطة'}
          onPress={() => setMap(true)}
        />
      </BuildScreen>
      <StatusBar style="auto" />
    </>
  );
}
