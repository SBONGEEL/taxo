// **العناوين** — قائمتُها ووضعُ عنوانٍ جديد. **بلا إذن الموقع** حتى يأذن المالك: الدبّوسُ ثابتٌ والخريطةُ تُحرَّك تحته.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@taxo/core';
import { type LineName, LineIcon, LiveMap, type MapStatus, Press, Skeleton, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { addAddress, addresses as fetchAddresses, makeDefault, removeAddress } from '../api/endpoints';
import type { Address } from '../api/types';
import { useAsk } from '@taxo/delivery/kit/Ask';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { Mark } from '@taxo/delivery/kit/icons';
import { useTyping } from '@taxo/delivery/kit/KeyboardRoom';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { mapStyle } from '@taxo/delivery/kit/map';
import { Notice } from '@taxo/delivery/kit/Notice';
import { Cta, CtaDock, DOCK, Middle, PageHeader, Round } from '@taxo/delivery/kit/parts';
import { T } from '@taxo/delivery/kit/text';
import { XMark } from '@taxo/delivery/kit/X';
import { useNav } from '../nav';
import { useSession } from '../state/place';

const iconOf = (label: string): LineName => (label === 'المنزل' ? 'place' : label === 'العمل' ? 'work' : 'pin');

export function Addresses({ choose = false }: { choose?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const { place, setPlace } = useSession();
  const ask = useAsk();
  const { say } = useFeedback();
  const [rows, setRows] = useState<Address[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await fetchAddresses());
    } catch (failed) {
      setError(failed);
    }
  }, []);
  // عنوانٌ أُضيف من صفحته يظهر هنا حين تُغلق
  const front = nav.top?.name === 'addresses';
  useEffect(() => {
    if (front) void load();
  }, [front, load]);
  const pick = async (row: Address) => {
    setBusy(row.id);
    try {
      if (!row.is_default) setRows(await makeDefault(row.id));
      setPlace({ ...row, is_default: true });
      if (choose) nav.back();
    } catch (failed) {
      say(sayError(failed));
    } finally {
      setBusy(null);
    }
  };
  const remove = async (row: Address) => {
    if (!(await ask({ title: `حذف «${row.label}»؟`, body: 'يُحذف العنوان من قائمتك.', yes: 'احذفه', no: 'أبقِه' }))) return;
    try {
      await removeAddress(row.id);
      const left = await fetchAddresses();
      setRows(left);
      if (place?.id === row.id) setPlace(left.find((held) => held.is_default) ?? left[0] ?? null);
    } catch (failed) {
      say(sayError(failed));
    }
  };
  const add = () => nav.open({ name: 'address' });
  return (
    <View style={styles.grow}>
      <PageHeader title="عناويني" onBack={nav.back} />
      {rows !== null && rows.length === 0 ? (
        <Middle bottom={DOCK}>
          <Notice mark="shop" title="لا عناوين بعد" body="ضع عنوانك، وترى المتاجر التي توصل إليه." />
        </Middle>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {rows === null ? (
            error !== null ? (
              <Notice mark="wifi" cut title="تعذّر فتح عناوينك" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
            ) : (
              [0, 1, 2].map((n) => <Skeleton key={n} height={84} round={28} />)
            )
          ) : (
            rows.map((row) => {
              const on = row.id === place?.id;
              return (
                <View
                  key={row.id}
                  style={[styles.card, { backgroundColor: ui.c.surface, boxShadow: on ? `0 0 0 2.5px ${ui.c.accent}, 0 8px 18px rgba(240,90,40,0.18)` : look.lowShadow, opacity: busy === row.id ? 0.6 : 1 }]}
                >
                  <Press role="tab" selected={on} disabled={busy !== null} label={`${row.label}، ${row.address_text}`} onPress={() => pick(row)} outerStyle={styles.grow} style={styles.pick}>
                    <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
                      <LineIcon name={iconOf(row.label)} size={21} />
                    </View>
                    <View style={styles.text}>
                      <T as="row" numberOfLines={1}>
                        {row.label}
                      </T>
                      <T as="small" color={ui.c.muted} numberOfLines={2}>
                        {row.address_text}
                      </T>
                    </View>
                    <View style={[styles.check, on ? { backgroundColor: ui.c.accent } : { borderWidth: 2, borderColor: ui.c.line }]}>{on ? <LineIcon name="check" size={15} color={ui.c.onAccent} /> : null}</View>
                  </Press>
                  {on ? null : (
                    <Press label={`احذف ${row.label}`} onPress={() => remove(row)} style={styles.bin}>
                      <LineIcon name="trash" size={19} color={ui.c.muted} />
                    </Press>
                  )}
                </View>
              );
            })
          )}
          {rows !== null ? (
            <View style={styles.hint}>
              <Mark name="shop" size={17} color={ui.c.muted} />
              <T as="small" color={ui.c.muted} style={styles.grow}>
                ترى المتاجر التي توصل إلى العنوان المختار
              </T>
            </View>
          ) : null}
        </ScrollView>
      )}
      <CtaDock>
        <Cta label="عنوان جديد" onPress={add} testID="address-new" />
      </CtaDock>
    </View>
  );
}

/** وسطُ عمّان — منه تبدأ الخريطةُ لمن لا عنوانَ له بعد */
const START: [number, number] = [35.9106, 31.9539];
const LABELS: { key: string; icon: LineName }[] = [
  { key: 'المنزل', icon: 'place' },
  { key: 'العمل', icon: 'work' },
];

export function NewAddress({ first = false }: { first?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const { place, setPlace, leave } = useSession();
  const ask = useAsk();
  const quit = async () => {
    if (await ask({ title: 'خروج من حسابك؟', body: 'تعود إلى شاشة الدخول.', yes: 'خروج', no: 'ابقَ' })) await leave();
  };
  const { say } = useFeedback();
  const start = useMemo<[number, number]>(() => (place ? [place.lng, place.lat] : START), [place]);
  const point = useRef(start);
  const [moved, setMoved] = useState(false);
  const [status, setStatus] = useState<MapStatus>('loading');
  const [street, setStreet] = useState('');
  const [building, setBuilding] = useState('');
  const [flat, setFlat] = useState('');
  const [label, setLabel] = useState('المنزل');
  const [other, setOther] = useState('');
  const typing = useTyping();
  const pin = ui.scheme === 'dark' ? '#FFFFFF' : '#14161A';
  const custom = label === '';
  const save = async () => {
    if (!moved) {
      Keyboard.dismiss();
      say('حرّك الخريطة حتى يقف الدبوس على بيتك');
      return;
    }
    const name = (custom ? other : label).trim();
    if (street.trim().length < 3 || name.length === 0) {
      say(name.length === 0 ? 'اكتب اسماً للعنوان' : 'اكتب اسم الشارع أو وصف المكان');
      return;
    }
    const text = [street.trim(), building.trim(), flat.trim() ? `شقة ${flat.trim()}` : ''].filter(Boolean).join('، ');
    try {
      setPlace(await addAddress({ label: name, address_text: text, lat: point.current[1], lng: point.current[0], is_default: true }));
      if (!first) nav.back();
    } catch (error) {
      say(sayError(error));
    }
  };
  return (
    <View style={styles.grow}>
      <View style={styles.grow}>
        <LiveMap
          buildStyle={mapStyle}
          center={start}
          zoom={place ? 16 : 12.5}
          cars={[]}
          full
          onStatus={setStatus}
          onCenter={(center, byUser) => {
            point.current = center;
            if (byUser) setMoved(true);
          }}
        />
        {/* وهو يكتب تصغر الخريطةُ حتى يقع الدبوسُ تحت الزرّ والتلميح */}
        {typing ? null : (
          <View pointerEvents="none" style={styles.pinLayer}>
            <View style={styles.pin}>
              <View style={[styles.pinHead, { borderColor: pin }, { boxShadow: '0 8px 18px rgba(20,22,26,0.35)' }]}>
                <XMark size={26} />
              </View>
              <View style={[styles.stem, { backgroundColor: pin }]} />
            </View>
          </View>
        )}
        <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Round icon="back" label={first ? 'خروج' : 'رجوع'} onMap onPress={first ? quit : nav.back} />
          {moved || typing || status === 'failed' ? null : (
            <View style={[styles.tip, { backgroundColor: look.bar }]} pointerEvents="none">
              <T as="chip" color={look.onBar}>
                حرّك الخريطة إلى بيتك
              </T>
            </View>
          )}
        </View>
      </View>
      <View style={[styles.sheet, { backgroundColor: ui.c.ground }, typing ? styles.sheetTall : null]}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingBottom: typing ? 12 : Math.max(insets.bottom, 12) + 6 }} showsVerticalScrollIndicator={false} style={styles.sheetScroll}>
          <T as="group" accessibilityRole="header">
            أين نوصل طلبك؟
          </T>
          <Input label="الشارع أو وصف المكان" value={street} onChange={setStreet} max={140} />
          <View style={styles.two}>
            <View style={styles.wide}>
              <Input label="البناية والطابق" value={building} onChange={setBuilding} max={80} />
            </View>
            <View style={styles.grow}>
              <Input label="الشقة" value={flat} onChange={setFlat} max={20} />
            </View>
          </View>
          <View style={styles.labels}>
            {LABELS.map(({ key, icon }) => (
              <Choice key={key} icon={icon} text={key} on={label === key} onPress={() => setLabel(key)} />
            ))}
            <Choice icon="plus" text="اسم آخر" on={custom} onPress={() => setLabel('')} />
          </View>
          {custom ? <Input label="اسم العنوان" value={other} onChange={setOther} max={40} /> : null}
          <Cta label="وصّلوا إلى هنا" onPress={save} testID="address-save" />
        </ScrollView>
      </View>
    </View>
  );
}

function Choice({ icon, text, on, onPress }: { icon: LineName; text: string; on: boolean; onPress: () => void }) {
  const ui = useUi();
  const look = useLook();
  return (
    <Press role="tab" selected={on} label={text} onPress={onPress} style={[styles.choice, { backgroundColor: on ? ui.c.accent : ui.c.surface, boxShadow: look.lowShadow }]}>
      <LineIcon name={icon} size={17} color={on ? ui.c.onAccent : ui.c.text} />
      <T as={on ? 'chipOn' : 'chip'} color={on ? ui.c.onAccent : ui.c.text}>
        {text}
      </T>
    </Press>
  );
}

function Input({ label, value, onChange, max }: { label: string; value: string; onChange: (value: string) => void; max: number }) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={[styles.field, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <T as="tiny" color={ui.c.muted}>
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={max}
        accessibilityLabel={label}
        cursorColor={ui.c.accent}
        style={[styles.input, { color: ui.c.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  list: { paddingHorizontal: SIZE.page, paddingTop: 16, paddingBottom: DOCK, gap: 12 },
  card: { minHeight: 84, borderRadius: 28, flexDirection: 'row', alignItems: 'center' },
  pick: { minHeight: 84, paddingHorizontal: 15, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  check: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  bin: { width: 46, height: 60, alignItems: 'center', justifyContent: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  pinLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  pin: { alignItems: 'center', marginBottom: 72 },
  pinHead: { width: 56, height: 56, borderRadius: 28, borderWidth: 3, backgroundColor: '#F05A28', alignItems: 'center', justifyContent: 'center' },
  stem: { width: 4, height: 20, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  top: { position: 'absolute', start: SIZE.page, end: SIZE.page, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tip: { height: 42, borderRadius: 21, paddingHorizontal: 18, justifyContent: 'center' },
  sheet: { maxHeight: '64%', marginTop: -34, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingTop: 18 },
  sheetTall: { maxHeight: '82%' },
  sheetScroll: { flexGrow: 0 },
  two: { flexDirection: 'row', gap: 10 },
  wide: { flex: 1.8 },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  choice: { height: 44, borderRadius: 22, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 7 },
  field: { borderRadius: 22, paddingHorizontal: 16, paddingTop: 7 },
  input: { height: 36, padding: 0, fontFamily: fonts.semibold, fontSize: 15, textAlign: 'right' },
});
