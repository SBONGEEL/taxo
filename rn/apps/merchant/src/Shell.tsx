// **غلافُ المتجر بعد اعتماده** — خمسةُ تبويبات، والطلباتُ في الوسط لأنها ما يُنظر إليه طولَ اليوم.
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { type BarTab, FloatBar } from '@taxo/ui';

import { useTyping } from '@taxo/delivery/kit/KeyboardRoom';
import { ReachRoom } from '@taxo/delivery/kit/Reach';
import { CallsProvider } from '@taxo/delivery/call/Calls';
import { door, sayError } from '@taxo/delivery/call/own';
import { Notes } from '@taxo/delivery/notes/Notes';
import { onOpened } from '@taxo/delivery/push/push';
import { LiveProvider } from '@taxo/delivery/state/live';

import { ItemEdit } from './menu/ItemEdit';
import { MenuTab } from './menu/MenuTab';
import { Options } from './menu/Options';
import { Sections } from './menu/Sections';
import { DayReport, Money } from './money/Money';
import { Statement } from './money/Statement';
import { type Page, type Tab, Navigator, useNav, useNoticeRoute } from './nav';
import { History } from './orders/History';
import { Orders } from './orders/Orders';
import { OrderView } from './orders/OrderView';
import { Pause } from './orders/Pause';
import { Refuse } from './orders/Refuse';
import { Hours } from './shop/WeekHours';
import { MyStore } from './shop/MyStore';
import { Papers } from './shop/Papers';
import { Device, Limits, Profile } from './shop/Settings';
import { useOrders } from './state/orders';

export function render(page: Page) {
  switch (page.name) {
    case 'order':
      return <OrderView id={page.id} />;
    case 'refuse':
      return <Refuse id={page.id} />;
    case 'pause':
      return <Pause />;
    case 'notes':
      return <Notifications />;
    case 'item':
      return <ItemEdit item={page.item} category={page.category} />;
    case 'options':
      return <Options item={page.item} />;
    case 'sections':
      return <Sections />;
    case 'statement':
      return <Statement id={page.id} />;
    case 'report':
      return <DayReport />;
    case 'profile':
      return <Profile />;
    case 'limits':
      return <Limits />;
    case 'hours':
      return <Hours />;
    case 'device':
      return <Device />;
    case 'papers':
      return <Papers />;
  }
}

export function Shell() {
  const { refresh } = useOrders();
  return (
    <LiveProvider changed={refresh}>
      <CallsProvider door={door} sayError={sayError}>
        <ReachRoom>
          <Navigator tabs={(tab) => <Tabs tab={tab} />} page={render} over={<Opened />} />
        </ReachRoom>
      </CallsProvider>
    </LiveProvider>
  );
}

function Notifications() {
  const { back } = useNav();
  const go = useNoticeRoute();
  return <Notes onBack={back} onOpen={go} opens={(data) => typeof data?.order_id === 'string'} empty="أخبار طلباتك وتسوياتك تظهر هنا." />;
}

function Opened() {
  const go = useNoticeRoute();
  useEffect(() => onOpened(go), [go]);
  return null;
}

const SCREEN: Record<Tab, (props: { active: boolean }) => React.ReactNode> = { menu: MenuTab, past: History, orders: Orders, money: Money, store: MyStore };
const ORDER: Tab[] = ['menu', 'past', 'orders', 'money', 'store'];

function Tabs({ tab }: { tab: Tab }) {
  const nav = useNav();
  const typing = useTyping();
  const { here } = useOrders();
  const running = here.length;
  const seen = useRef(new Set<Tab>()).current;
  seen.add(tab);
  const tabs = useMemo<BarTab[]>(
    () => [
      { key: 'menu', label: 'القائمة', icon: 'grid' },
      { key: 'past', label: 'السجل', icon: 'history' },
      { key: 'orders', label: 'الطلبات', icon: 'rides', home: true, badge: running > 0 ? String(running) : null, spoken: running > 0 ? `الطلبات، ${running} جارية` : undefined },
      { key: 'money', label: 'المال', icon: 'wallet' },
      { key: 'store', label: 'متجري', icon: 'account' },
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
