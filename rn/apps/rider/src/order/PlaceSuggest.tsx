// **«أضف مكاناً»** — اقتراحٌ على الخريطة يصل طابورَ المراجعة في اللوحة (`components/map/PlaceSuggestSheet.tsx` وبنصوصه وبابه).
// الموضعُ ما يقف عليه الدبّوسُ في «حدّد على الخريطة». **ولا يظهر شيءٌ قبل موافقة فريق TAXO، ولا اسمُ من اقترح** — ويُقال ذلك هنا.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, Chip, Field, Sheet, Txt, useUi } from '@taxo/ui';

import { api } from '@/api/client';
import type { Coordinates } from '@/api/types';
import { tr } from '@/lib/i18n';

const CATEGORIES: readonly (readonly [string, string])[] = [
  ['shop', 'محلّ'],
  ['market', 'سوق'],
  ['mall', 'مركز تسوّق'],
  ['restaurant', 'مطعم'],
  ['mosque', 'مسجد'],
  ['hospital', 'مستشفى'],
  ['clinic', 'عيادة / صيدلية'],
  ['school', 'مدرسة'],
  ['university', 'جامعة'],
  ['hotel', 'فندق'],
  ['government', 'دائرة حكومية'],
  ['landmark', 'معلم'],
  ['station', 'محطة'],
  ['other', 'غير ذلك'],
];

export function PlaceSuggest({ at, onClose }: { at: Coordinates | null; onClose: () => void }) {
  return (
    <Sheet open={at !== null} onClose={onClose} title={tr('أضف مكاناً')} testID="place-suggest">
      {at ? <Body at={at} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Body({ at, onClose }: { at: Coordinates; onClose: () => void }) {
  const ui = useUi();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('shop');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'edit' | 'sending' | 'sent' | 'failed'>('edit');

  if (state === 'sent') {
    return (
      <View style={styles.body} testID="place-suggest-sent">
        <Txt v="heading">{tr('وصل اقتراحك، شكراً')}</Txt>
        <Txt color={ui.c.muted}>{tr('يراجعه فريقُ TAXO، ويظهر على الخريطة بعد الموافقة.')}</Txt>
        <Button testID="place-suggest-done" label={tr('تمّ')} kind="primary" size="lg" onPress={onClose} />
      </View>
    );
  }

  const short = name.trim().length < 2;
  const send = async () => {
    if (short) return;
    setState('sending');
    try {
      await api.post('/map/suggestions', { kind: 'add', name_ar: name.trim(), category, lat: at.lat, lng: at.lng, current_name: null, note: note.trim() || null });
      setState('sent');
    } catch {
      setState('failed');
    }
  };
  return (
    <View style={styles.body}>
      <Field testID="place-suggest-name" label={tr('الاسمُ الصحيح بالعربيّة')} value={name} onChangeText={setName} maxLength={80} />
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={tr('النوع')}>
        {CATEGORIES.map(([value, label]) => (
          <Chip key={value} testID={`place-suggest-${value}`} label={tr(label)} selected={category === value} onPress={() => setCategory(value)} />
        ))}
      </View>
      <Field testID="place-suggest-note" label={tr('ملاحظة (اختياري)')} value={note} onChangeText={setNote} maxLength={300} />
      {state === 'failed' ? (
        <Txt v="label" color={ui.c.danger} testID="place-suggest-error">
          {tr('تعذّر الإرسال، حاول ثانيةً')}
        </Txt>
      ) : null}
      <Button testID="place-suggest-send" label={tr('أرسل للمراجعة')} kind="primary" size="lg" disabled={short || state === 'sending'} onPress={() => void send()} />
      <Txt v="label" color={ui.c.muted}>
        {tr('لا يظهر شيءٌ على الخريطة قبل موافقة فريق TAXO، ولا يظهر اسمُك.')}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg, paddingBottom: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
