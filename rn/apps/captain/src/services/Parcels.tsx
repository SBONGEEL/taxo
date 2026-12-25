// **«الطرود» للكابتن** (`/services/parcel` و`/services/fetch`) بمنطق `screens/t2/ParcelsT2.tsx` ونصوصِها حرفاً: كيف تصله، وما سلّمه منها.
// القائمةُ من «رحلاتي» نفسِها (`GET /rides/me?side=driver`) مصفّاةً بنوع الطرد — لا بابٌ ثانٍ ولا رقمُ مالٍ يُحسب هنا.
// والعنوانُ والمستلمُ لا يظهران هنا: بياناتُ المستلم تُنشر من القبول حتى الانتهاء وحدَه وتُحذف بعده (سياسةُ الخصوصيّة).

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { listMyRides } from '@/api/endpoints';
import type { RideListItem } from '@/api/types';
import { tr } from '@/lib/i18n';
import { RIDE_STATUS_LABEL } from '@/lib/rideFormat';
import { digits } from '@/lib/utils';
import { startOfToday, whenParts } from '@/screens/t2/when';

import { Board, Empty, Note, Section, Waiting } from '../scheduled/parts';

/** «سُلِّم» للطرد بدل «مكتملة» — وما سواه حالُ الرحلة كما يقوله «رحلاتي» */
const DELIVERED = tr('سُلِّم');

export function Parcels({ onBack, onRide }: { onBack: () => void; onRide: (rideId: string) => void }) {
  const ui = useUi();
  const [rows, setRows] = useState<RideListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const today = startOfToday();

  useEffect(() => {
    listMyRides(50, 0)
      .then((items) => setRows(items.filter((item) => item.ride.ride_type === 'parcel')))
      .catch(() => setFailed(true));
  }, []);

  return (
    <Board testID="captain-parcels" title={tr('الطرود')} onBack={onBack}>
      <View style={[styles.note, { backgroundColor: ui.c.sunken }]} testID="parcels-note">
        <LineIcon name="note" size={20} color={ui.c.accent} />
        <Txt v="label" color={ui.c.text} style={styles.grow}>
          {tr('تصلك الطرودُ عرضاً كأيِّ رحلةٍ وعليها شارةُ «طرد». بعد القبول ترى اسمَ المستلم وعنوانَه وتتصل به، وتسلّمه الطردَ في الوجهة. وإن وجدتَ عند الاستلام ما لا تقبل نقلَه فارفض الطردَ من شاشة الرحلة — بلا مالٍ على أحد.')}
        </Txt>
      </View>

      <Section title={tr('ما نقلتَه')} />
      {rows === null ? (
        failed ? (
          <Note tone="danger" text={tr('تعذّر قراءة رحلاتك')} testID="parcels-error" />
        ) : (
          <Waiting testID="parcels-loading" />
        )
      ) : rows.length === 0 ? (
        <Empty testID="parcels-empty" text={tr('لم تنقل طرداً بعد.')} />
      ) : (
        <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="parcels-list">
          {rows.map(({ ride }, index) => {
            const when = whenParts(ride.created_at, today);
            // «أحضر غرضي» معلَّمٌ بين طروده
            const title = `${ride.parcel_fetch ? tr('أحضر غرضي · ') : ''}${ride.status === 'completed' ? DELIVERED : (RIDE_STATUS_LABEL[ride.status] ?? tr('طرد'))}`;
            const hint = `${digits(when.day)} · ${digits(when.time)}`;
            return (
              <Press
                key={ride.id}
                testID={`parcel-${ride.id}`}
                label={`${title}، ${hint}`}
                onPress={() => onRide(ride.id)}
                style={[styles.row, index > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: ui.c.line } : null]}
              >
                <LineIcon name={ride.parcel_fetch ? 'grid' : 'note'} size={20} color={ui.c.muted} />
                <View style={styles.grow}>
                  <Txt v="bodyStrong" numberOfLines={1}>
                    {title}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {hint}
                  </Txt>
                </View>
                <LineIcon name="forward" size={18} color={ui.c.muted} />
              </Press>
            );
          })}
        </View>
      )}
    </Board>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.lg, paddingHorizontal: space.lg, minHeight: 56 },
});
