// **متجري** — حالُه وإعداداتُه. ولا زرَّ هنا بلا بابٍ يعمل.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Sheet, useBarClearance } from '@taxo/ui';

import { useAsk } from '@taxo/delivery/kit/Ask';
import { Choice, SwitchRow } from '@taxo/delivery/kit/fields';
import { amount, isZero, ltr } from '@taxo/delivery/kit/format';
import { artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { BlackBar, PageHeader } from '@taxo/delivery/kit/parts';
import { Line, Panel } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';
import { Plate } from '@taxo/delivery/kit/X';
import { useThemeSwitch } from '@taxo/delivery/state/appearance';
import { useAccount } from '@taxo/delivery/state/session';

import { updateStore } from '../api/endpoints';
import type { StoreChanges } from '../api/types';
import { useNav } from '../nav';
import { useOrders } from '../state/orders';
import { useStore, useStores, useTry } from '../state/store';
import { dayText, today } from './hours';

export function MyStore() {
  const look = useLook();
  const nav = useNav();
  const ask = useAsk();
  const attempt = useTry();
  const clearance = useBarClearance();
  const { store, branch, learn } = useStore();
  const { stores, choose, devices } = useStores();
  const { here } = useOrders();
  const { leave } = useAccount();
  const { dark, flip } = useThemeSwitch();
  const [picking, setPicking] = useState(false);
  const paired = devices.filter((row) => row.is_paired);
  const trouble = paired.some((row) => row.is_silent || row.printer_ok === false);
  const change = (changes: StoreChanges) => void attempt(async () => learn(await updateStore(store.id, changes)), 'حُفظ');
  const out = async () => {
    const body = here.length > 0 ? 'لن يرنّ هذا الهاتف لطلباتك. وعندك طلبات جارية الآن.' : 'لن يرنّ هذا الهاتف لطلباتك حتى تدخل ثانية.';
    if (await ask({ title: 'خروج من متجرك؟', body, yes: 'خروج', no: 'ابقَ' })) await leave();
  };
  const radius = branch.delivery_radius_km;
  const limits = [radius ? `حتى ${ltr(String(Number(radius)))} كم` : null, isZero(store.min_order_amount) ? 'بلا حد أدنى' : `أقل طلب ${ltr(amount(store.min_order_amount))} د.أ`].filter(Boolean).join('، ');
  return (
    <View style={styles.grow}>
      <PageHeader title="متجري" />
      <BlackBar style={styles.bar}>
        <Plate uri={store.cover_url ?? store.logo_url} art={artOf(store.category)} size={46} />
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {store.name}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {branch.address_text}
          </T>
        </View>
      </BlackBar>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: clearance + 16 }]} showsVerticalScrollIndicator={false}>
        <Panel>
          <Line icon={{ mark: 'shop' }} title="بيانات المتجر" note="الصورة والعنوان والهاتف" onPress={() => nav.open({ name: 'profile' })} />
          <Line icon={{ mark: 'clock' }} title="أوقات العمل" note={`اليوم ${dayText(branch.opening_hours[today()])}`} onPress={() => nav.open({ name: 'hours' })} />
          <Line icon={{ mark: 'range' }} title="التوصيل وأقل طلب" note={limits} onPress={() => nav.open({ name: 'limits' })} />
          <Line
            icon={{ mark: 'print' }}
            title="الجهاز والطابعة"
            note={paired.length === 0 ? 'لا جهاز كاشير بعد' : trouble ? 'يحتاج نظرة منك' : 'يعمل'}
            bad={trouble}
            onPress={() => nav.open({ name: 'device' })}
          />
        </Panel>
        <Panel>
          <SwitchRow icon={{ line: 'cash' }} title="أقبل النقد" note="يدفعه لك الكابتن حين يستلم" on={store.cash_accepted} onChange={(cash_accepted) => change({ cash_accepted })} />
          <SwitchRow icon={{ line: 'wallet' }} title="أقبل المحفظة" note="يصلك مع كشف التسوية" on={store.wallet_accepted} onChange={(wallet_accepted) => change({ wallet_accepted })} />
        </Panel>
        <Panel>
          <Line icon={{ mark: 'id' }} title="وثائق المتجر" onPress={() => nav.open({ name: 'papers' })} />
          <SwitchRow icon={{ line: dark ? 'moon' : 'sun' }} title="المظهر الليلي" on={dark} onChange={flip} />
          {(stores?.length ?? 0) > 1 ? <Line icon={{ line: 'swap' }} title="متجر آخر" note="بدّل بين متاجرك" onPress={() => setPicking(true)} /> : null}
          <Line icon={{ mark: 'out' }} title="خروج" onPress={out} />
        </Panel>
      </ScrollView>
      <Sheet open={picking} onClose={() => setPicking(false)} title="متاجرك" scroll>
        {(stores ?? []).map((row) => (
          <Choice
            key={row.id}
            title={row.name}
            note={row.branches[0]?.address_text}
            on={row.id === store.id}
            onPress={() => {
              setPicking(false);
              choose(row.id);
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { paddingStart: 7, paddingEnd: 22 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, gap: 12 },
});
