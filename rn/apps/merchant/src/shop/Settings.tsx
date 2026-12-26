// **بياناتُ المتجر، وحدودُ التوصيل، وجهازُ الكاشير.**
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Press, useUi } from '@taxo/ui';

import { Field, Hint, Stepper } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { clock, day, ltr } from '@taxo/delivery/kit/format';
import { artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Cta, CtaDock, DOCK, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { Line, Panel } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';
import { Plate } from '@taxo/delivery/kit/X';

import { putStoreImage, updateBranch, updateStore } from '../api/endpoints';
import type { BranchChanges, StoreChanges, StoreDevice } from '../api/types';
import { usePhoto } from '../menu/ItemEdit';
import { useNav } from '../nav';
import { useStore, useStores, useTry } from '../state/store';

export function Profile() {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const attempt = useTry();
  const choosePhoto = usePhoto();
  const { store, branch, learn, learnBranch } = useStore();
  const [address, setAddress] = useState(branch.address_text);
  const [phone, setPhone] = useState(store.public_phone ?? '');
  const [busy, setBusy] = useState(false);
  const picture = async () => {
    const next = await choosePhoto();
    if (!next) return;
    setBusy(true);
    await attempt(async () => learn(await putStoreImage(store.id, 'cover', next)), 'تغيّرت الصورة');
    setBusy(false);
  };
  const number = phone.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/[\s-]/g, '');
  const moved = address.trim() !== branch.address_text;
  const called = number !== (store.public_phone ?? '');
  const save = async () => {
    const done = await attempt(async () => {
      if (called) learn(await updateStore(store.id, { public_phone: number || null }));
      if (moved) learnBranch(await updateBranch(store.id, branch.id, { address_text: address.trim() }));
    }, 'حُفظ');
    if (done) nav.back();
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="بيانات المتجر" onBack={nav.back} />
      <FormScroll contentContainerStyle={styles.form}>
        <Press label="غيّر صورة المتجر" disabled={busy} onPress={picture} style={[styles.photo, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
          <Plate uri={store.cover_url ?? store.logo_url} art={artOf(store.category)} size={96} line={ui.c.line} />
          <View style={styles.grow}>
            <T as="row">صورة المتجر</T>
            <T as="small" color={ui.c.muted}>
              يراها الزبون في الرئيسية
            </T>
          </View>
          <View style={[styles.change, { backgroundColor: ui.c.sunken }]}>
            <T as="chipOn">{busy ? 'تُرفع…' : store.cover_url ? 'غيّرها' : 'أضفها'}</T>
          </View>
        </Press>
        <Field label="اسم المتجر" value={store.name} onChange={() => undefined} max={80} locked />
        <Field label="العنوان كما يراه الكابتن" value={address} onChange={setAddress} max={300} lines />
        <Field label="هاتف المتجر، إن أردت" value={phone} onChange={setPhone} max={16} digits keyboard="phone-pad" />
        <Hint icon={{ mark: 'shield' }}>اسم المتجر ونوعه يغيّرهما فريق TAXO.</Hint>
      </FormScroll>
      <CtaDock>
        <Cta label="احفظ" onPress={save} disabled={address.trim().length < 3 || !(moved || called)} testID="profile-save" />
      </CtaDock>
    </View>
  );
}

/** حدودٌ يضغطها المتجرُ زائداً وناقصاً — والحفظُ بزرّه */
export function Limits() {
  const nav = useNav();
  const attempt = useTry();
  const { store, branch, learn, learnBranch } = useStore();
  const [radius, setRadius] = useState(branch.delivery_radius_km === null ? null : Math.max(1, Math.round(Number(branch.delivery_radius_km))));
  /** بأنصاف الدنانير، عدداً صحيحاً */
  const [halves, setHalves] = useState(Math.round(Number(store.min_order_amount) * 2));
  const [prep, setPrep] = useState(branch.prep_time_default_min);
  const least = (halves / 2).toFixed(2);
  const save = async () => {
    const place: BranchChanges = {};
    if (radius !== null && radius !== Number(branch.delivery_radius_km)) place.delivery_radius_km = String(radius);
    if (prep !== branch.prep_time_default_min) place.prep_time_default_min = prep;
    const shop: StoreChanges = Number(least) === Number(store.min_order_amount) ? {} : { min_order_amount: least };
    const done = await attempt(async () => {
      if (Object.keys(place).length > 0) learnBranch(await updateBranch(store.id, branch.id, place));
      if (Object.keys(shop).length > 0) learn(await updateStore(store.id, shop));
    }, 'حُفظ');
    if (done) nav.back();
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="التوصيل وأقل طلب" onBack={nav.back} />
      <ScrollView contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
        <Stepper
          title="نطاق التوصيل"
          note={radius === null ? 'كما حدده فريق TAXO لبلدك' : 'يراك من هو أقرب من هذا'}
          value={radius === null ? '—' : String(radius)}
          unit="كم"
          onLess={() => setRadius((was) => Math.max(1, (was ?? 6) - 1))}
          onMore={() => setRadius((was) => Math.min(50, (was ?? 4) + 1))}
        />
        <Stepper title="أقل طلب" note="مجموع الأصناف قبل التوصيل" value={halves === 0 ? '0' : least} unit="د.أ" onLess={() => setHalves((was) => Math.max(0, was - 1))} onMore={() => setHalves((was) => Math.min(200, was + 1))} />
        <Stepper title="وقت التحضير المعتاد" note="يراه الزبون قبل أن يطلب" value={String(prep)} unit="دقيقة" onLess={() => setPrep((was) => Math.max(5, was - 5))} onMore={() => setPrep((was) => Math.min(120, was + 5))} />
      </ScrollView>
      <CtaDock>
        <Cta label="احفظ" onPress={save} testID="limits-save" />
      </CtaDock>
    </View>
  );
}

const when = (value: string | null) => (value === null ? 'لا شيء بعد' : `${day(value)} ${ltr(clock(value))}`);

export function Device() {
  const nav = useNav();
  const { devices } = useStores();
  const paired = devices.filter((row) => row.is_paired);
  return (
    <View style={styles.grow}>
      <PageHeader title="الجهاز والطابعة" onBack={nav.back} />
      {paired.length === 0 ? (
        <Middle>
          <Notice mark="print" title="لا جهاز كاشير بعد" body="يربطه فريق TAXO بمتجرك، ثم يطبع كل طلب لحظة وصوله. وحتى ذلك الوقت، يرنّ هذا الهاتف لكل طلب." />
        </Middle>
      ) : (
        <>
          <Health devices={paired} />
          <ScrollView contentContainerStyle={[styles.form, styles.top]} showsVerticalScrollIndicator={false}>
            {paired.map((row) => (
              <Panel key={row.id}>
                <Line icon={{ mark: 'wifi' }} title={row.is_silent ? 'الجهاز لا يردّ' : 'الجهاز متصل'} note={`${row.model}، آخر ظهور ${when(row.last_seen_at)}`} bad={row.is_silent} />
                <Line
                  icon={{ mark: 'print' }}
                  title={row.printer_ok === false ? 'الطابعة لا تعمل' : row.printer_ok === null ? 'لم يخبرنا عن الطابعة بعد' : 'الطابعة تعمل'}
                  note={row.printer_ok === false ? 'افتح غطاءها وبدّل الورق، ثم أعد تشغيلها' : `آخر ورقة ${when(row.last_printed_at)}`}
                  bad={row.printer_ok === false}
                />
              </Panel>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}

function Health({ devices }: { devices: StoreDevice[] }) {
  const look = useLook();
  const bad = devices.some((row) => row.is_silent || row.printer_ok === false);
  return (
    <BlackBar style={styles.bar}>
      <View style={styles.grow}>
        <T as="store" color={look.onBar} numberOfLines={1}>
          {bad ? 'يحتاج نظرة منك' : 'كل شيء يعمل'}
        </T>
        <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
          {bad ? 'الطلبات تصل هاتفك كالمعتاد' : 'كل طلب يُطبع لحظة وصوله'}
        </T>
      </View>
    </BlackBar>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  form: { paddingHorizontal: SIZE.page, paddingTop: 4, paddingBottom: DOCK, gap: 12 },
  top: { paddingTop: 14 },
  bar: { paddingHorizontal: 24 },
  photo: { minHeight: 122, borderRadius: 28, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 13 },
  change: { height: 42, borderRadius: 21, paddingHorizontal: 16, justifyContent: 'center' },
});
