// **الصنف** — صورتُه واسمُه وسعرُه وقسمُه ومتى يُباع. ولا يُحفظ شيءٌ حتى يضغط «احفظ».
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Press, Sheet, useUi } from '@taxo/ui';

import { useAsk } from '@taxo/delivery/kit/Ask';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { Choice, Field, Pick, SwitchRow } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { type Photo, pickPhoto } from '@taxo/delivery/kit/photo';
import { Line, Panel } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';
import { Plate } from '@taxo/delivery/kit/X';

import { addItem, putItemImage, removeItem, setSoldOut, updateItem } from '../api/endpoints';
import type { MenuItem, NewItem } from '../api/types';
import { useNav } from '../nav';
import { hourText } from '../shop/hours';
import { TimeSheet } from '../shop/TimeSheet';
import { useMenu, useStore, useTry } from '../state/store';
import { isOut } from './MenuTab';
import { shown, toMoney, typed, wholeNumber } from './price';

/** يفتح منتقي الصور، ويقول إن لم تُفتح الصورة */
export function usePhoto(): () => Promise<Photo | null> {
  const { say } = useFeedback();
  return async () => {
    try {
      return await pickPhoto();
    } catch {
      say('لم نستطع فتح هذه الصورة. اختر صورة أخرى.');
      return null;
    }
  };
}

function optionText(item: MenuItem): string {
  const groups = item.option_groups;
  return groups.length === 0 ? 'حجم أو إضافات يختارها الزبون' : groups.map((group) => group.name).join('، ');
}

export function ItemEdit({ item: given, category }: { item: MenuItem | null; category?: string }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const ask = useAsk();
  const attempt = useTry();
  const choosePhoto = usePhoto();
  const { store } = useStore();
  const { menu, learnItem, setMenu } = useMenu();
  // المحفوظُ من القائمة لا من نسخة الصفحة: الخياراتُ تُعدَّل من فوقها
  const [id, setId] = useState(given?.id ?? null);
  const item = menu?.items.find((row) => row.id === id) ?? given;
  const sections = menu?.categories ?? [];
  const [name, setName] = useState(given?.name ?? '');
  const [about, setAbout] = useState(given?.description ?? '');
  const [price, setPrice] = useState(given ? shown(given.base_price) || '0' : '');
  const [prep, setPrep] = useState(given?.prep_time_min ? String(given.prep_time_min) : '');
  const [section, setSection] = useState(given?.category_id ?? category ?? sections[0]?.id ?? '');
  const [window, setWindow] = useState<[string, string] | null>(given?.available_from && given.available_to ? [given.available_from.slice(0, 5), given.available_to.slice(0, 5)] : null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [sheet, setSheet] = useState<'section' | 'window' | 'from' | 'to' | null>(null);
  const made = useRef(id);
  const money = toMoney(price);
  const ready = name.trim().length > 0 && money !== null && section !== '' && (window === null || window[0] !== window[1]);

  const save = async () => {
    if (money === null) return;
    const wanted: NewItem = {
      category_id: section,
      name: name.trim(),
      description: about.trim() || null,
      base_price: money,
      prep_time_min: Number(prep) > 0 ? Math.min(240, Number(prep)) : null,
      available_from: window?.[0] ?? null,
      available_to: window?.[1] ?? null,
    };
    const saved = await attempt(async () => {
      // صنفٌ أُضيف ثم تعثّرت صورتُه: الضغطةُ الثانيةُ تعدّله ولا تضيفه ثانيةً
      const fresh = made.current === null ? await addItem(store.id, wanted) : await updateItem(store.id, made.current, wanted);
      made.current = fresh.id;
      setId(fresh.id);
      learnItem(fresh);
      if (photo) {
        learnItem(await putItemImage(store.id, fresh.id, photo));
        setPhoto(null);
      }
    }, given === null ? 'أُضيف إلى قائمتك' : 'حُفظ');
    if (saved) nav.back();
  };
  const drop = async () => {
    if (item === null) return;
    if (!(await ask({ title: `تحذف «${item.name}»؟`, body: 'يختفي من قائمتك نهائياً. وإن كان قد نفد فقط، أطفئ «متوفر» ويعود غداً.', yes: 'احذفه', no: 'أبقه' }))) return;
    const gone = await attempt(async () => {
      await removeItem(store.id, item.id);
      setMenu((was) => ({ ...was, items: was.items.filter((row) => row.id !== item.id) }));
    }, 'حُذف من قائمتك');
    if (gone) nav.back();
  };
  return (
    <View style={styles.grow}>
      <PageHeader title={given === null ? 'صنف جديد' : 'عدّل الصنف'} onBack={nav.back} />
      <FormScroll contentContainerStyle={styles.body}>
        <Press
          label={item?.image_url || photo ? 'غيّر صورة الصنف' : 'أضف صورة الصنف'}
          onPress={async () => {
            const next = await choosePhoto();
            if (next) setPhoto(next);
          }}
          style={[styles.photo, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}
        >
          <Plate uri={photo?.uri ?? item?.image_url ?? null} art={artOf(store.category)} size={96} line={ui.c.line} />
          <View style={styles.grow}>
            <T as="row">صورة الصنف</T>
            <T as="small" color={ui.c.muted}>
              مربّعة، والطبق وحده فيها
            </T>
          </View>
          <View style={[styles.change, { backgroundColor: ui.c.sunken }]}>
            <T as="chipOn">{item?.image_url || photo ? 'غيّرها' : 'أضفها'}</T>
          </View>
        </Press>
        <Field label="الاسم" value={name} onChange={setName} max={80} />
        <Field label="الوصف، إن أردت" value={about} onChange={setAbout} max={300} lines hint="ما فيه، بسطر واحد" />
        <View style={styles.two}>
          <View style={styles.grow}>
            <Field label="السعر، د.أ" value={price} onChange={(text) => setPrice(typed(text))} max={10} digits keyboard="decimal-pad" />
          </View>
          <View style={styles.grow}>
            <Field label="التحضير، دقيقة" value={prep} onChange={(text) => setPrep(wholeNumber(text))} max={3} digits keyboard="number-pad" />
          </View>
        </View>
        <View style={styles.two}>
          <View style={styles.grow}>
            <Pick label="القسم" value={sections.find((row) => row.id === section)?.name ?? 'اختر'} onPress={() => setSheet('section')} />
          </View>
          <View style={styles.grow}>
            <Pick label="يُباع" value={window ? 'في وقت محدد' : 'طول اليوم'} onPress={() => setSheet('window')} />
          </View>
        </View>
        {window ? (
          <View style={styles.two}>
            <View style={styles.grow}>
              <Pick label="من" value={hourText(window[0])} onPress={() => setSheet('from')} />
            </View>
            <View style={styles.grow}>
              <Pick label="إلى" value={hourText(window[1])} onPress={() => setSheet('to')} />
            </View>
          </View>
        ) : null}
        {item ? (
          <Panel>
            <Line icon={{ mark: 'range' }} title="الخيارات" note={optionText(item)} onPress={() => nav.open({ name: 'options', item })} />
            <SwitchRow
              icon={{ line: 'check' }}
              title="متوفر الآن"
              note={isOut(item) ? 'نفد حتى الغد' : undefined}
              on={!isOut(item)}
              onChange={(on) => void attempt(async () => learnItem(await setSoldOut(store.id, item.id, !on)))}
            />
            <Line icon={{ line: 'trash' }} title="احذف الصنف" onPress={drop} />
          </Panel>
        ) : (
          <T as="small" color={ui.c.muted} style={styles.hint}>
            بعد الحفظ تستطيع إضافة الأحجام والإضافات.
          </T>
        )}
      </FormScroll>
      <CtaDock>
        <Cta label="احفظ" onPress={save} disabled={!ready} testID="item-save" />
      </CtaDock>
      <Sheet open={sheet === 'section'} onClose={() => setSheet(null)} title="القسم" scroll>
        {sections.map((row) => (
          <Choice
            key={row.id}
            title={row.name}
            on={row.id === section}
            onPress={() => {
              setSection(row.id);
              setSheet(null);
            }}
          />
        ))}
      </Sheet>
      <Sheet open={sheet === 'window'} onClose={() => setSheet(null)} title="متى يُباع؟">
        <Choice
          title="طول اليوم"
          note="ما دام المتجر مفتوحاً"
          on={window === null}
          onPress={() => {
            setWindow(null);
            setSheet(null);
          }}
        />
        <Choice
          title="في وقت محدد"
          note="مثل: الفطور صباحاً فقط"
          on={window !== null}
          onPress={() => {
            setWindow((was) => was ?? ['07:00', '12:00']);
            setSheet(null);
          }}
        />
      </Sheet>
      <TimeSheet
        title={sheet === 'from' ? 'يُباع من' : sheet === 'to' ? 'يُباع إلى' : null}
        value={(sheet === 'to' ? window?.[1] : window?.[0]) ?? ''}
        onPick={(time) => setWindow((was) => (was === null ? was : sheet === 'from' ? [time, was[1]] : [was[0], time]))}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 4, paddingBottom: DOCK, gap: 12 },
  photo: { minHeight: 122, borderRadius: 28, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 13 },
  change: { height: 42, borderRadius: 21, paddingHorizontal: 16, justifyContent: 'center' },
  two: { flexDirection: 'row', gap: 10 },
  hint: { paddingHorizontal: 6 },
});
