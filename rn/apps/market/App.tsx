import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { applyDirection } from '@taxo/core';
import { PageGround, useTaxoFonts, useUi } from '@taxo/ui';

import { Auth } from './src/auth/Auth';
import { Middle } from './src/cart/Cart';
import { FeedbackProvider } from './src/kit/feedback';
import { AskProvider } from './src/kit/Ask';
import { KeyboardRoom } from './src/kit/KeyboardRoom';
import { useLook } from './src/kit/look';
import { Notice } from './src/kit/Notice';
import { Brand } from './src/kit/parts';
import { NewAddress } from './src/places/Places';
import { Shell } from './src/Shell';
import { Navigator } from './src/nav';
import { AppearanceProvider } from './src/state/appearance';
import { CartProvider } from './src/state/cart';
import { OrdersProvider } from './src/state/orders';
import { SessionProvider, useSession } from './src/state/session';

const direction = applyDirection('ar');

export default function App() {
  const ready = useTaxoFonts();
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <AppearanceProvider direction={direction.wanted}>
        <SessionProvider>
          <OrdersProvider>
            <CartProvider>
              <FeedbackProvider>
                <PageGround style={styles.fill}>
                  <KeyboardRoom>
                    <AskProvider>
                      <Gate />
                    </AskProvider>
                  </KeyboardRoom>
                </PageGround>
                <Clock />
              </FeedbackProvider>
            </CartProvider>
          </OrdersProvider>
        </SessionProvider>
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}

/** ساعةُ الهاتف وأيقوناتُه بلون نصِّ الرأس: داكنةٌ نهاراً وفاتحةٌ ليلاً */
function Clock() {
  const { scheme } = useUi();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

/** خارجٌ ⇒ الدخول. داخلٌ بلا عنوان ⇒ أوّلُ عنوان. ثمّ التطبيق */
function Gate() {
  const { phase, place, placed, findPlace } = useSession();
  if (phase === 'out') return <Auth />;
  if (phase === 'boot' || (place === null && placed === 'asking')) return <Boot />;
  if (place === null && placed === 'failed')
    return (
      <Middle>
        <Notice mark="wifi" cut title="انقطع الإنترنت" body="لم نستطع فتح عناوينك." action={{ label: 'أعد المحاولة', onPress: findPlace }} />
      </Middle>
    );
  if (place === null) return <Navigator tabs={() => <NewAddress first />} page={() => null} over={null} />;
  return <Shell />;
}

function Boot() {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={[styles.boot, { backgroundImage: look.header }]}>
      <Brand size={34} />
      <ActivityIndicator color={ui.c.onHeader} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
});
