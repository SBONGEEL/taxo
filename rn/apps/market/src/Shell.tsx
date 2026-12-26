// **غلافُ التطبيق بعد الدخول** — خمسةُ تبويباتٍ في الشريط العائم، وفوقها الصفحاتُ والسلّةُ وسؤالُ تبديلها.
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { type BarTab, FloatBar } from '@taxo/ui';

import { Account, Offers } from './account/Account';
import { Cart } from './cart/Cart';
import { CartBar } from './cart/CartBar';
import { Pay } from './cart/Pay';
import { SwitchSheet } from './cart/SwitchSheet';
import { Home } from './home/Home';
import { useTyping } from '@taxo/delivery/kit/KeyboardRoom';
import { ReachRoom } from '@taxo/delivery/kit/Reach';
import { type Page, type Tab, Navigator, useNav, useNoticeRoute } from './nav';
import { CallsProvider } from '@taxo/delivery/call/Calls';
import { door, sayError } from '@taxo/delivery/call/own';
import { Notes } from '@taxo/delivery/notes/Notes';
import { Orders } from './orders/Orders';
import { OrderView } from './orders/OrderView';
import { Report } from './orders/Report';
import { Addresses, NewAddress } from './places/Places';
import { onOpened } from '@taxo/delivery/push/push';
import { LiveProvider } from '@taxo/delivery/state/live';
import { useOrders } from './state/orders';
import { ItemView } from './store/ItemView';
import { StoreView } from './store/StoreView';
import { Topup } from './wallet/Topup';
import { Wallet } from './wallet/Wallet';

function render(page: Page) {
  switch (page.name) {
    case 'store':
      return <StoreView seed={page.store} />;
    case 'item':
      return <ItemView store={page.store} item={page.item} />;
    case 'cart':
      return <Cart />;
    case 'pay':
      return <Pay />;
    case 'order':
      return <OrderView id={page.id} />;
    case 'report':
      return <Report order={page.order} />;
    case 'notes':
      return <Notifications />;
    case 'topup':
      return <Topup />;
    case 'addresses':
      return <Addresses choose={page.choose} />;
    case 'address':
      return <NewAddress first={page.first} />;
  }
}

export function Shell() {
  const { refresh } = useOrders();
  return (
    <LiveProvider changed={refresh}>
    <CallsProvider door={door} sayError={sayError}>
    <ReachRoom>
      <Navigator
        tabs={(tab) => <Tabs tab={tab} />}
        page={render}
        over={
          <>
            <CartBar />
            <SwitchSheet />
            <Opened />
          </>
        }
      />
    </ReachRoom>
    </CallsProvider>
    </LiveProvider>
  );
}

function Notifications() {
  const { back } = useNav();
  const go = useNoticeRoute();
  return <Notes onBack={back} onOpen={go} opens={(data) => typeof data?.order_id === 'string' || data?.type === 'delivery_store_open'} empty="أخبار طلباتك تظهر هنا." />;
}

/** إشعارٌ ضُغط ⇒ طلبُه أو متجرُه */
function Opened() {
  const go = useNoticeRoute();
  useEffect(() => onOpened(go), [go]);
  return null;
}

const SCREEN: Record<Tab, (props: { active: boolean }) => React.ReactNode> = {
  orders: Orders,
  wallet: Wallet,
  home: Home,
  offers: Offers,
  account: Account,
};
const ORDER: Tab[] = ['orders', 'wallet', 'home', 'offers', 'account'];

function Tabs({ tab }: { tab: Tab }) {
  const nav = useNav();
  const typing = useTyping();
  const { active } = useOrders();
  const running = active?.length ?? 0;
  // ما فُتح يبقى كما تركه صاحبُه، وما لم يُفتح لا يُبنى
  const seen = useRef(new Set<Tab>()).current;
  seen.add(tab);
  const tabs = useMemo<BarTab[]>(
    () => [
      { key: 'orders', label: 'طلباتي', icon: 'rides', badge: running > 0 ? String(running) : null, spoken: running > 0 ? `طلباتي، ${running} جارية` : undefined },
      { key: 'wallet', label: 'المحفظة', icon: 'wallet' },
      { key: 'home', label: 'الرئيسية', icon: 'home', home: true },
      { key: 'offers', label: 'عروضي', icon: 'offers' },
      { key: 'account', label: 'حسابي', icon: 'account' },
    ],
    [running],
  );
  return (
    <View style={StyleSheet.absoluteFill}>
      {ORDER.filter((key) => seen.has(key)).map((key) => {
        const Screen = SCREEN[key];
        return (
          <View key={key} style={[StyleSheet.absoluteFill, key === tab ? null : styles.away]} pointerEvents={key === tab ? 'auto' : 'none'} accessibilityElementsHidden={key !== tab} importantForAccessibility={key === tab ? 'auto' : 'no-hide-descendants'}>
            <Screen active={key === tab} />
          </View>
        );
      })}
      {typing ? null : <FloatBar tabs={tabs} active={tab} onSelect={(key) => nav.setTab(key as Tab)} />}
    </View>
  );
}

const styles = StyleSheet.create({ away: { display: 'none' } });
