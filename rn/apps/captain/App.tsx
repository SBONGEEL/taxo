import { StatusBar } from 'expo-status-bar';
import { useFoundationLines } from '@taxo/core';
import { BuildScreen } from '@taxo/ui';

// **المنقولُ كما هو** — عميلُ الخادم وعقدُه واللغة من التطبيق الحاليّ (`rn/packages/core/ported/captain`)
import { API_URL } from '@/api/client';
import { getConfig } from '@/api/endpoints';
import { language } from '@/lib/i18n';

const probe = { language, apiUrl: API_URL, getConfig: () => getConfig() };

export default function App() {
  const lines = useFoundationLines(probe);
  return (
    <>
      <BuildScreen app="captain" lines={lines} />
      <StatusBar style="auto" />
    </>
  );
}
