// **«أضف مكاناً» للكابتن** (أمرُ المالك ٢٨/١٢) — لوحُ الراكب نفسُه (`apps/rider/src/order/PlaceSuggest.tsx`) وبابُه ومفتاحُه، من موضع الكابتن الآن.
// ولم يكن في الكابتن القديم؛ ونصوصُه هنا باللغتين لأنها ليست في قاموسه المنقول.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, Chip, Field, Sheet, Txt, useUi } from '@taxo/ui';

import { api } from '@/api/client';
import type { Coordinates } from '@/api/types';

const CATEGORIES: readonly (readonly [string, string, string])[] = [
  ['shop', 'محلّ', 'Commerce'],
  ['market', 'سوق', 'Marché'],
  ['mall', 'مركز تسوّق', 'Centre commercial'],
  ['restaurant', 'مطعم', 'Restaurant'],
  ['mosque', 'مسجد', 'Mosquée'],
  ['hospital', 'مستشفى', 'Hôpital'],
  ['clinic', 'عيادة / صيدلية', 'Clinique / pharmacie'],
  ['school', 'مدرسة', 'École'],
  ['university', 'جامعة', 'Université'],
  ['hotel', 'فندق', 'Hôtel'],
  ['government', 'دائرة حكومية', 'Administration'],
  ['landmark', 'معلم', 'Monument'],
  ['station', 'محطة', 'Station'],
  ['other', 'غير ذلك', 'Autre'],
];

export function PlaceSuggest({ at, onClose }: { at: Coordinates | null; onClose: () => void }) {
  const ui = useUi();
  return (
    <Sheet open={at !== null} onClose={onClose} title={ui.pick('أضف مكاناً', 'Ajouter un lieu')} testID="place-suggest">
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
        <Txt v="heading">{ui.pick('وصل اقتراحك، شكراً', 'Suggestion reçue, merci')}</Txt>
        <Txt color={ui.c.muted}>{ui.pick('يراجعه فريقُ TAXO، ويظهر على الخريطة بعد الموافقة.', 'L’équipe TAXO l’examine ; il apparaîtra sur la carte après approbation.')}</Txt>
        <Button testID="place-suggest-done" label={ui.pick('تمّ', 'Terminé')} kind="primary" size="lg" onPress={onClose} />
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
      <Field testID="place-suggest-name" label={ui.pick('الاسمُ الصحيح بالعربيّة', 'Nom correct en arabe')} value={name} onChangeText={setName} maxLength={80} />
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={ui.pick('النوع', 'Type')}>
        {CATEGORIES.map(([value, label, labelFr]) => (
          <Chip key={value} testID={`place-suggest-${value}`} label={ui.pick(label, labelFr)} selected={category === value} onPress={() => setCategory(value)} />
        ))}
      </View>
      <Field testID="place-suggest-note" label={ui.pick('ملاحظة (اختياري)', 'Note (facultatif)')} value={note} onChangeText={setNote} maxLength={300} />
      {state === 'failed' ? (
        <Txt v="label" color={ui.c.danger} testID="place-suggest-error">
          {ui.pick('تعذّر الإرسال، حاول ثانيةً', 'Échec de l’envoi, réessayez')}
        </Txt>
      ) : null}
      <Button testID="place-suggest-send" label={ui.pick('أرسل للمراجعة', 'Envoyer pour vérification')} kind="primary" size="lg" disabled={short || state === 'sending'} onPress={() => void send()} />
      <Txt v="label" color={ui.c.muted}>
        {ui.pick('لا يظهر شيءٌ على الخريطة قبل موافقة فريق TAXO، ولا يظهر اسمُك.', 'Rien n’apparaît sur la carte avant l’approbation de l’équipe TAXO, et votre nom n’est pas affiché.')}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg, paddingBottom: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
