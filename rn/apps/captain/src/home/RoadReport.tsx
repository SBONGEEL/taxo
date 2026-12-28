// **«بلّغ عن الطريق»** — `components/map/RoadReportButton.tsx` الحاليّ لوحاً: صيانة · طريق مغلق · حادث · ازدحام، من موضع الكابتن الآن.
// ولا يظهر للناس حتى يؤكّده كابتنٌ آخر أو يوافق المشرف — ويُقال له ذلك.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, Sheet, Txt, useUi } from '@taxo/ui';

import { api } from '@/api/client';
import type { Coordinates } from '@/api/types';
import { tr } from '@/lib/i18n';

/** تسمياتُ `lib/open-layers.ts → REPORT_LABEL` حرفاً */
const KINDS = [
  { key: 'works', label: tr('صيانة') },
  { key: 'closed', label: tr('طريق مغلق') },
  { key: 'accident', label: tr('حادث') },
  { key: 'jam', label: tr('ازدحام') },
] as const;

/** `onSuggest`: «أضف مكاناً على الخريطة» — يغيب حيث مفتاحُه مطفأ */
export function RoadReport({ open, position, onClose, onSuggest }: { open: boolean; position: Coordinates | null; onClose: () => void; onSuggest?: () => void }) {
  const ui = useUi();
  const [note, setNote] = useState<string | null>(null);
  const close = () => {
    setNote(null);
    onClose();
  };
  const send = async (kind: string) => {
    if (!position) return;
    try {
      const ack = await api.post<{ visible: boolean; counted: boolean }>('/map/road-reports', { kind, lat: position.lat, lng: position.lng });
      setNote(!ack.counted ? tr('بلّغتَ عن هذا من قبل') : ack.visible ? tr('شكراً — البلاغُ ظاهرٌ الآن على الخريطة') : tr('شكراً — يظهر حين يؤكّده كابتنٌ آخر'));
    } catch {
      setNote(tr('تعذّر الإرسال'));
    }
  };
  return (
    <Sheet open={open} onClose={close} title={tr('بلّغ عن الطريق')} testID="road-report-sheet">
      <View style={styles.body}>
        {note !== null ? (
          <>
            <Txt testID="road-report-note">{note}</Txt>
            <Button testID="road-report-done" label={tr('إغلاق')} kind="primary" size="md" onPress={close} />
          </>
        ) : position === null ? (
          <Txt color={ui.c.muted}>{ui.pick('بانتظار إشارة الموقع…', 'En attente du GPS…')}</Txt>
        ) : (
          <>
            {KINDS.map((kind) => (
              <Button key={kind.key} testID={`road-report-${kind.key}`} label={kind.label} kind="soft" size="md" onPress={() => send(kind.key)} />
            ))}
            {onSuggest ? (
              <Button
                testID="road-report-suggest"
                label={ui.pick('أضف مكاناً على الخريطة', 'Ajouter un lieu sur la carte')}
                kind="ghost"
                size="md"
                icon="plus"
                onPress={() => {
                  close();
                  onSuggest();
                }}
              />
            ) : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: space.md, paddingBottom: space.md } });
