import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { applyDirection } from '@taxo/core';
import { PageGround, useTaxoFonts, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { Auth } from '@taxo/delivery/auth/Auth';
import { AskProvider } from '@taxo/delivery/kit/Ask';
import { FeedbackProvider } from '@taxo/delivery/kit/feedback';
import { WELCOME } from '@taxo/delivery/kit/icons';
import { KeyboardRoom } from '@taxo/delivery/kit/KeyboardRoom';
import { useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { Brand, Middle } from '@taxo/delivery/kit/parts';
import { AppearanceProvider } from '@taxo/delivery/state/appearance';
import { SessionProvider, useAccount } from '@taxo/delivery/state/session';

import { Cashier } from './src/cashier/Cashier';
import { MenuTab } from './src/menu/MenuTab';
import { orientation } from './src/native/cashier';
import { Navigator } from './src/nav';
import { Shell, render } from './src/Shell';
import { Docs, Signup, Wait } from './src/signup/Signup';
import { OrdersProvider } from './src/state/orders';
import { StoreProvider, useStores } from './src/state/store';

const direction = applyDirection('ar');
/** أصغرُ ضلعٍ في الشاشة: من هنا فصاعداً جهازُ كاشيرٍ لا هاتف */
const WIDE = 600;

export default function App() {
  const ready = useTaxoFonts();
  const { width, height } = useWindowDimensions();
  // يُحسم مرّةً عند الفتح: لوحةُ مفاتيحٍ تُقصّر الشاشةَ لا تجعل الكاشيرَ هاتفاً
  const [cashier] = useState(() => Math.min(width, height) >= WIDE);
  useEffect(() => orientation(cashier), [cashier]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <AppearanceProvider direction={direction.wanted}>
        {cashier ? (
          <Frame>
            <Cashier />
          </Frame>
        ) : (
          <SessionProvider>
            <StoreProvider>
              <OrdersProvider>
                <Frame>
                  <Gate />
                </Frame>
              </OrdersProvider>
            </StoreProvider>
          </SessionProvider>
        )}
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { scheme } = useUi();
  return (
    <FeedbackProvider>
      <PageGround style={styles.fill}>
        <KeyboardRoom>
          <AskProvider>{children}</AskProvider>
        </KeyboardRoom>
      </PageGround>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </FeedbackProvider>
  );
}

/** خارجٌ ⇒ الدخول. بلا متجر ⇒ التسجيل. ينقصه شيء ⇒ وثائقُه. تحت المراجعة ⇒ ينتظر ويجهّز قائمتَه. ثمّ التطبيق */
function Gate() {
  const { phase } = useAccount();
  const { stores, store, error, refresh } = useStores();
  /** المتجرُ الذي أُرسلت وثائقُه من هذه الشاشة */
  const [sent, setSent] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  if (phase === 'out')
    return (
      <Auth
        picture={WELCOME}
        slogan={'متجرك أمام\nكلّ الحيّ'}
        own="لا علاقة له بحسابك راكباً أو زبوناً، ولو كان الرقم نفسه"
        nameHint="كما يناديك الناس"
        start="سجّل متجرك"
        phoneTitle="رقم صاحب المتجر"
        known="عندك متجر؟ أدخل الرقم نفسه وتدخل مباشرة"
      />
    );
  if (phase === 'boot' || stores === null) {
    if (phase === 'in' && error !== null)
      return (
        <Middle>
          <Notice mark="wifi" cut title="لم نستطع فتح متجرك" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: refresh }} />
        </Middle>
      );
    return <Boot />;
  }
  if (store === null) return <Signup />;
  if (store.status === 'rejected' || (store.status === 'pending_review' && store.to_upload.length > 0)) return <Docs key={store.id} store={store} done={() => setSent(store.id)} />;
  if (store.status === 'pending_review') {
    // الاختياريّةُ تُرفع في الشاشة نفسِها: لا يُنقل منها حتى يضغط «أرسل»، إلا من عاد إلى التطبيق بعد أن أرسل
    if (sent !== store.id && fresh(store.created_at) && store.documents.length > 0 && !preparing) return <Docs key={store.id} store={store} done={() => setSent(store.id)} />;
    return preparing ? <Prepare done={() => setPreparing(false)} /> : <Wait store={store} menu={() => setPreparing(true)} />;
  }
  return <Shell />;
}

const OPENED = Date.now();
/** سُجّل في هذه الفتحة للتطبيق */
const fresh = (at: string) => new Date(at).getTime() > OPENED;

/** القائمةُ قبل الاعتماد: الشاشةُ نفسُها بلا شريط التبويبات */
function Prepare({ done }: { done: () => void }) {
  return (
    <Navigator
      tabs={() => (
        <>
          <Back run={done} />
          <MenuTab onBack={done} />
        </>
      )}
      page={render}
      over={null}
    />
  );
}

function Back({ run }: { run: () => void }) {
  useEffect(() => {
    const held = BackHandler.addEventListener('hardwareBackPress', () => {
      run();
      return true;
    });
    return () => held.remove();
  }, [run]);
  return null;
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
