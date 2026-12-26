// **تسجيلُ المتجر** — ثلاثُ خطوات: من هو، وأين، ووثائقُه. ثمّ ينتظر المراجعةَ ويجهّز قائمتَه.
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press, useUi } from '@taxo/ui';

import { useAsk } from '@taxo/delivery/kit/Ask';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { Field, Hint, Pick } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { ART, type ArtName } from '@taxo/delivery/kit/icons';
import { useTyping } from '@taxo/delivery/kit/KeyboardRoom';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { Cta, CtaDock, DOCK, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { CITY, PinMap } from '@taxo/delivery/kit/PinMap';
import { Head } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';
import { useAccount } from '@taxo/delivery/state/session';

import { createStore, resubmit } from '../api/endpoints';
import type { Category, Hours, Store } from '../api/types';
import { AskMerchantPush } from '../orders/Orders';
import { STANDARD, WEEK, hourText } from '../shop/hours';
import { PaperRows } from '../shop/Papers';
import { TimeSheet } from '../shop/TimeSheet';
import { useStores, useTry } from '../state/store';

/** والصيدليةُ لا تُعرض: القسمُ مطفأٌ بقرار المالك حتى تُعرف شروطُه */
const KINDS: { key: Category; name: string; art: ArtName }[] = [
  { key: 'restaurant', name: 'مطعم', art: 'burger' },
  { key: 'grocery', name: 'بقالة', art: 'basket' },
  { key: 'cafe', name: 'قهوة', art: 'cup' },
  { key: 'bakery', name: 'مخبز', art: 'loaf' },
  { key: 'sweets', name: 'حلويات', art: 'cake' },
  { key: 'produce', name: 'خضار', art: 'apple' },
  { key: 'other', name: 'متجر', art: 'shop' },
];

export function useLeaveAsk(): () => Promise<void> {
  const ask = useAsk();
  const { leave } = useAccount();
  return async () => {
    if (await ask({ title: 'خروج من حسابك؟', body: 'ما أرسلته محفوظ، وتكمله حين تعود.', yes: 'خروج', no: 'ابقَ' })) await leave();
  };
}

/** زرُّ الرجوع في الهاتف كزرّ الصفحة */
function useBack(back: () => void): void {
  const run = useRef(back);
  run.current = back;
  useEffect(() => {
    const held = BackHandler.addEventListener('hardwareBackPress', () => {
      run.current();
      return true;
    });
    return () => held.remove();
  }, []);
}

interface Draft {
  name: string;
  owner: string;
  kind: Category | null;
}

export function Signup() {
  const [draft, setDraft] = useState<Draft>({ name: '', owner: '', kind: null });
  const [step, setStep] = useState<'info' | 'place'>('info');
  return step === 'info' ? <Info draft={draft} setDraft={setDraft} next={() => setStep('place')} /> : <Place draft={draft} back={() => setStep('info')} />;
}

function Info({ draft, setDraft, next }: { draft: Draft; setDraft: (draft: Draft) => void; next: () => void }) {
  const ui = useUi();
  const look = useLook();
  const quit = useLeaveAsk();
  useBack(quit);
  const ready = draft.name.trim().length >= 2 && draft.owner.trim().length >= 2 && draft.kind !== null;
  return (
    <View style={styles.grow}>
      <PageHeader title="سجّل متجرك، 1 من 3" onBack={quit} />
      <FormScroll contentContainerStyle={styles.body}>
        <Field label="اسم المتجر كما يراه الزبون" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} max={80} />
        <Field label="اسم صاحب المتجر" value={draft.owner} onChange={(owner) => setDraft({ ...draft, owner })} max={120} />
        <Head>ماذا تبيع؟</Head>
        <View style={styles.kinds}>
          {KINDS.map(({ key, name, art }) => {
            const on = draft.kind === key;
            return (
              <Press
                key={key}
                role="tab"
                selected={on}
                label={name}
                onPress={() => setDraft({ ...draft, kind: key })}
                outerStyle={styles.kind}
                style={[styles.tile, { backgroundColor: on ? ui.c.accent : ui.c.surface, boxShadow: look.lowShadow }]}
              >
                <Image source={ART[art]} style={styles.art} accessible={false} />
                <T as={on ? 'chipOn' : 'chip'} color={on ? ui.c.onAccent : ui.c.text} numberOfLines={1}>
                  {name}
                </T>
              </Press>
            );
          })}
        </View>
      </FormScroll>
      <CtaDock>
        <Cta label="التالي" onPress={next} disabled={!ready} testID="signup-next" />
      </CtaDock>
    </View>
  );
}

function Place({ draft, back }: { draft: Draft; back: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const typing = useTyping();
  const attempt = useTry();
  const { say } = useFeedback();
  const { learn } = useStores();
  const point = useRef<[number, number]>(CITY);
  const [moved, setMoved] = useState(false);
  const [address, setAddress] = useState('');
  const [span, setSpan] = useState<[string, string]>(STANDARD);
  const [asking, setAsking] = useState<0 | 1 | null>(null);
  useBack(back);
  const send = async () => {
    if (!moved) {
      Keyboard.dismiss();
      return say('حرّك الخريطة حتى يقف الدبوس على متجرك');
    }
    if (address.trim().length < 3) return say('اكتب الشارع والمنطقة');
    if (draft.kind === null) return back();
    const kind = draft.kind;
    const hours = Object.fromEntries(WEEK.map(({ key }) => [key, [span]])) as Hours;
    await attempt(async () =>
      learn(
        await createStore({
          name: draft.name.trim(),
          category: kind,
          owner_name: draft.owner.trim(),
          branch: { name: 'الرئيسي', address_text: address.trim(), lat: point.current[1], lng: point.current[0], opening_hours: hours },
        }),
      ),
    );
  };
  return (
    <View style={styles.grow}>
      <View style={styles.grow}>
        <PinMap start={CITY} zoom={12.5} point={point} moved={moved} onMoved={() => setMoved(true)} tip="حرّك الخريطة إلى متجرك" onBack={back} />
      </View>
      <View style={[styles.sheet, { backgroundColor: ui.c.ground }, typing ? styles.sheetTall : null]}>
        <FormScroll docked={false} contentContainerStyle={[styles.form, { paddingBottom: typing ? 12 : Math.max(insets.bottom, 12) + 6 }]} style={styles.scroll}>
          <T as="group" accessibilityRole="header">
            أين متجرك؟ 2 من 3
          </T>
          <Field label="العنوان" value={address} onChange={setAddress} max={300} hint="الشارع والمنطقة وعلامة قريبة" />
          <View style={styles.two}>
            <View style={styles.grow}>
              <Pick label="يفتح" value={hourText(span[0])} onPress={() => setAsking(0)} />
            </View>
            <View style={styles.grow}>
              <Pick label="يغلق" value={hourText(span[1])} onPress={() => setAsking(1)} />
            </View>
          </View>
          <Hint icon={{ mark: 'clock' }}>كل الأيام الآن، وتغيّر أي يوم لاحقاً</Hint>
          <Cta label="التالي" onPress={send} testID="signup-place" />
        </FormScroll>
      </View>
      <TimeSheet
        title={asking === 0 ? 'يفتح' : asking === 1 ? 'يغلق' : null}
        value={asking === 1 ? span[1] : span[0]}
        onPick={(time) => setSpan((was) => (asking === 0 ? [time, was[1]] : [was[0], time]))}
        onClose={() => setAsking(null)}
      />
    </View>
  );
}

/** الخطوةُ الثالثة — وهي نفسُها صفحةُ «صورةٌ تنقصنا» حين يردّ المشرفُ وثيقة */
export function Docs({ store, done }: { store: Store; done: () => void }) {
  const ui = useUi();
  const attempt = useTry();
  const quit = useLeaveAsk();
  const { learn } = useStores();
  useBack(quit);
  const back = store.status === 'rejected' || store.documents.some((row) => row.review_status === 'rejected');
  const missing = store.to_upload.length;
  const send = async () => {
    if (store.status !== 'rejected') return done();
    if (await attempt(async () => learn(await resubmit(store.id)))) done();
  };
  return (
    <View style={styles.grow}>
      <PageHeader title={back ? 'نحتاج منك شيئاً' : 'وثائق المتجر، 3 من 3'} onBack={quit} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {store.review_note ? (
          <View style={[styles.note, { backgroundColor: ui.c.surface }]}>
            <T as="small" color={ui.c.muted}>
              من فريق TAXO
            </T>
            <T as="row">{store.review_note}</T>
          </View>
        ) : null}
        <PaperRows store={store} />
        <Hint icon={{ mark: 'shield' }}>لا يراها إلا فريق TAXO</Hint>
      </ScrollView>
      <CtaDock>
        <Cta label="أرسل للمراجعة" onPress={send} disabled={missing > 0} testID="signup-send" />
      </CtaDock>
    </View>
  );
}

/** ينتظر الاعتماد — والقائمةُ تُجهَّز الآن */
export function Wait({ store, menu }: { store: Store; menu: () => void }) {
  const quit = useLeaveAsk();
  useBack(quit);
  return (
    <View style={styles.grow}>
      <PageHeader title={store.name} onBack={quit} />
      <Middle>
        <Notice
          mark="clock"
          title="نراجع متجرك"
          body="نخبرك حين يُعتمد. وحتى ذلك الوقت، جهّز قائمتك وصور أصنافك."
          action={{ label: 'جهّز القائمة', onPress: menu }}
        />
        <View style={styles.push}>
          <AskMerchantPush />
        </View>
      </Middle>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 4, paddingBottom: DOCK, gap: 12 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: 8 },
  kind: { width: '25%', paddingHorizontal: 4 },
  tile: { height: 96, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 4 },
  art: { width: 48, height: 48, resizeMode: 'contain' },
  sheet: { maxHeight: '62%', marginTop: -34, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingTop: 18 },
  sheetTall: { maxHeight: '82%' },
  scroll: { flexGrow: 0 },
  form: { gap: 10, paddingHorizontal: SIZE.page },
  two: { flexDirection: 'row', gap: 10 },
  note: { borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12 },
  push: { paddingHorizontal: SIZE.page, paddingTop: 18 },
});
