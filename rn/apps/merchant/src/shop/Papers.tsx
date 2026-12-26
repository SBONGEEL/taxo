// **وثائقُ المتجر** — صفوفُها واحدةٌ في التسجيل وفي «متجري»: ما المطلوبُ، وما حالُه، وصورتُه بضغطة.
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { LineIcon, Press, Skeleton, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { Hint } from '@taxo/delivery/kit/fields';
import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { PageHeader } from '@taxo/delivery/kit/parts';
import { T } from '@taxo/delivery/kit/text';

import { documentTypes, putDocument } from '../api/endpoints';
import type { DocumentType, Store, StoreDocument } from '../api/types';
import { usePhoto } from '../menu/ItemEdit';
import { useNav } from '../nav';
import { useStore, useStores, useTry } from '../state/store';

const WHY: Record<string, string> = { owner_id: 'الوجه الأمامي، واضح ومقروء', storefront_photo: 'واجهة المتجر واسمه من الشارع', commercial_register: 'إن وُجد' };

function stateOf(type: DocumentType, held: StoreDocument | undefined): { text: string; tone: 'need' | 'bad' | 'ok' | 'calm' } {
  if (held === undefined) return { text: WHY[type.key] ?? (type.required ? 'مطلوبة' : 'إن وُجدت'), tone: type.required ? 'need' : 'calm' };
  if (held.review_status === 'rejected') return { text: held.review_note ?? 'لم تُقبل، صوّرها ثانية', tone: 'bad' };
  return { text: held.review_status === 'approved' ? 'مقبولة' : 'وصلتنا، نراجعها', tone: 'ok' };
}

export function PaperRows({ store }: { store: Store }) {
  const ui = useUi();
  const look = useLook();
  const attempt = useTry();
  const choosePhoto = usePhoto();
  const { refresh } = useStores();
  const [types, setTypes] = useState<DocumentType[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setTypes(await documentTypes());
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, []);
  useEffect(() => void load(), [load]);
  if (types === null)
    return error !== null ? (
      <Notice compact mark="wifi" cut title="تعذّر فتح الوثائق" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
    ) : (
      <Skeleton height={230} round={28} />
    );
  const working = store.status === 'active' || store.status === 'suspended';
  const send = async (type: DocumentType) => {
    const photo = await choosePhoto();
    if (!photo) return;
    setBusy(type.key);
    await attempt(async () => {
      await putDocument(store.id, type.key, photo);
      await refresh();
    }, 'وصلتنا الصورة');
    setBusy(null);
  };
  return (
    <>
      {types.map((type) => {
        const held = store.documents.find((row) => row.doc_type === type.key);
        const { text, tone } = stateOf(type, held);
        // المقبولةُ في متجرٍ عاملٍ لا تُبدَّل من هنا
        const locked = working && held?.review_status === 'approved';
        const hot = tone === 'need' || tone === 'bad';
        const body = (
          <View style={[styles.row, { backgroundColor: ui.c.surface, boxShadow: hot ? `0 0 0 2.5px ${tone === 'bad' ? ui.c.danger : ui.c.accent}, ${look.lowShadow}` : look.lowShadow }]}>
            <View style={[styles.disc, { backgroundColor: hot ? ui.c.accent : ui.c.sunken }]}>
              {tone === 'ok' ? <LineIcon name="check" size={21} color={ui.c.success} /> : <Mark name="camera" size={21} color={hot ? ui.c.onAccent : ui.c.text} />}
            </View>
            <View style={styles.grow}>
              <T as="row">{type.name}</T>
              <T as="small" color={tone === 'bad' ? ui.c.danger : ui.c.muted}>
                {busy === type.key ? 'تُرفع الآن…' : text}
              </T>
            </View>
            {locked ? null : <T as="chipOn" color={ui.c.accentText}>{held ? 'غيّرها' : 'أضفها'}</T>}
          </View>
        );
        return locked ? (
          <View key={type.key}>{body}</View>
        ) : (
          <Press key={type.key} label={`${type.name}، ${text}`} disabled={busy !== null} onPress={() => void send(type)}>
            {body}
          </Press>
        );
      })}
    </>
  );
}

export function Papers() {
  const nav = useNav();
  const { store } = useStore();
  return (
    <View style={styles.grow}>
      <PageHeader title="وثائق المتجر" onBack={nav.back} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <PaperRows store={store} />
        <Hint icon={{ mark: 'shield' }}>لا يراها إلا فريق TAXO</Hint>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0, alignItems: undefined },
  body: { paddingHorizontal: SIZE.page, paddingTop: 6, paddingBottom: 40, gap: 12 },
  row: { minHeight: 78, borderRadius: 28, paddingHorizontal: 15, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12 },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
