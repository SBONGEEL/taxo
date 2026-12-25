// **حسابي** و**عروضي**. لا زرَّ هنا بلا بابٍ يعمل: تعديلُ الاسم وحذفُ الحساب يظهران حين يُبنى باباهما.
import { ScrollView, StyleSheet, View } from 'react-native';
import { Press, useBarClearance, useUi } from '@taxo/ui';

import { useAsk } from '@taxo/delivery/kit/Ask';
import { ltr } from '@taxo/delivery/kit/format';
import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { Line, Panel } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';
import { useNav } from '../nav';
import { useThemeSwitch } from '@taxo/delivery/state/appearance';
import { useCart } from '../state/cart';
import { useLive } from '@taxo/delivery/state/live';
import { useSession } from '../state/place';

export function Account() {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const clearance = useBarClearance();
  const { user, place, leave } = useSession();
  const { dark, flip } = useThemeSwitch();
  const { count } = useCart();
  const { unread } = useLive();
  const ask = useAsk();
  const out = async () => {
    const body = count > 0 ? 'سلتك تُفرغ مع الخروج. وطلبك الجاري يكمل طريقه.' : 'وطلبك الجاري يكمل طريقه.';
    if (await ask({ title: 'خروج من حسابك؟', body, yes: 'خروج', no: 'ابقَ' })) await leave();
  };
  const name = user?.name.trim() ?? '';
  return (
    <View style={styles.grow}>
      <PageHeader title="حسابي" />
      <BlackBar style={styles.bar}>
        <View style={styles.face}>
          <T as="group" color={ui.c.onAccent}>
            {name.slice(0, 1)}
          </T>
        </View>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {name}
          </T>
          <T as="tiny" color={look.onBarSoft}>
            {ltr(user?.phone ?? '')}
          </T>
        </View>
      </BlackBar>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: clearance + 16 }]} showsVerticalScrollIndicator={false}>
        <Panel>
          <Line icon={{ line: 'place' }} title="عناويني" note={place?.label} onPress={() => nav.open({ name: 'addresses' })} />
          <Line icon={{ line: 'wallet' }} title="المحفظة" onPress={() => nav.setTab('wallet')} />
          <Line icon={{ mark: 'bag' }} title="طلباتي" onPress={() => nav.setTab('orders')} />
          <Line icon={{ line: 'bell' }} title="الإشعارات" note={unread > 0 ? `${unread} جديدة` : undefined} onPress={() => nav.open({ name: 'notes' })} />
        </Panel>
        <Panel>
          <Line icon={{ line: dark ? 'sun' : 'moon' }} title="المظهر" note={dark ? 'داكن' : 'فاتح'} onPress={flip} />
        </Panel>
        <Press label="خروج" onPress={out} outerStyle={styles.center} style={styles.out}>
          <Mark name="out" size={18} color={ui.c.muted} />
          <T as="chip" color={ui.c.muted}>
            خروج
          </T>
        </Press>
      </ScrollView>
    </View>
  );
}

export function Offers() {
  const nav = useNav();
  const clearance = useBarClearance();
  return (
    <View style={styles.grow}>
      <PageHeader title="عروضي" />
      <Middle bottom={clearance + 20}>
        <Notice art="shop" title="لا عروض الآن" body="حين يضع متجر قربك عرضاً، تجده هنا." action={{ label: 'تصفّح المتاجر', onPress: () => nav.reset('home') }} />
      </Middle>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { paddingStart: 7, paddingEnd: 22 },
  face: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#F05A28', alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, gap: 12 },
  center: { alignSelf: 'center' },
  out: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18 },
});
