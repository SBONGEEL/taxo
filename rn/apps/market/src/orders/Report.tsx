// **«مشكلة في الطلب»** — ما الذي حدث، وأيُّ صنف، وصورةٌ حين تلزم. والقرارُ يقرؤه في شاشة الطلب نفسِها.
import { useState } from 'react';
import { Image, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { fonts } from '@taxo/core';
import { LineIcon, Press, usePending, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { reportOrder } from '../api/endpoints';
import type { Order, ReportReason } from '../api/types';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { amount, isZero, ltr, sign } from '@taxo/delivery/kit/format';
import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { type Photo, pickPhoto } from '@taxo/delivery/kit/photo';
import { BlackBar, Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { Head, Line, Panel } from '@taxo/delivery/kit/rows';
import { N, T } from '@taxo/delivery/kit/text';
import { Plate } from '@taxo/delivery/kit/X';
import { useNav } from '../nav';
import { useOrders } from '../state/orders';

const REASONS: { key: ReportReason; name: string }[] = [
  { key: 'missing', name: 'صنف ناقص' },
  { key: 'wrong_item', name: 'صنف خاطئ' },
  { key: 'damaged', name: 'تالف أو مسكوب' },
  { key: 'other', name: 'مشكلة أخرى' },
];
/** كما يطلبها الخادم — والناقصُ لا يُصوَّر */
const NEEDS_PHOTO: ReadonlySet<ReportReason> = new Set(['damaged', 'wrong_item']);
const PHOTOS = 3;

export function Report({ order }: { order: Order }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const { say } = useFeedback();
  const { changed } = useOrders();
  const [reason, setReason] = useState<ReportReason>('missing');
  // صنفٌ واحدٌ في الطلب هو المقصود
  const [picked, setPicked] = useState<number[]>(order.items.length === 1 ? [0] : []);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const ofItem = reason !== 'other';
  const needsPhoto = NEEDS_PHOTO.has(reason);
  const [adding, add] = usePending(async () => {
    try {
      const photo = await pickPhoto();
      if (photo) setPhotos((was) => [...was, photo].slice(0, PHOTOS));
    } catch {
      say('تعذّر فتح هذه الصورة. جرّب صورة أخرى.');
    }
  });
  const missing = ofItem && picked.length === 0 ? 'اختر الصنف' : needsPhoto && photos.length === 0 ? 'أضف صورة لما وصلك' : !ofItem && note.trim().length < 3 ? 'اكتب ما حدث' : null;
  const send = async () => {
    if (missing) {
      say(missing);
      return;
    }
    const names = ofItem ? picked.map((i) => order.items[i]?.item_name).filter(Boolean).join('، ') : '';
    const text = [names, note.trim()].filter(Boolean).join(' — ');
    try {
      changed(await reportOrder(order.id, reason, text, photos));
      say('وصل بلاغك، وسيراجعه مشرف TAXO');
      nav.back();
    } catch (error) {
      say(sayError(error));
    }
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="مشكلة في الطلب" onBack={nav.back} />
      <BlackBar style={styles.shop}>
        <Plate uri={null} art="bag" size={46} />
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {order.merchant_name}
          </T>
          <T as="tiny" color={look.onBarSoft}>{`طلب ${ltr(`#${order.order_no}`)}`}</T>
        </View>
      </BlackBar>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.reasons} accessibilityRole="tablist">
          {REASONS.map(({ key, name }) => {
            const on = key === reason;
            return (
              <Press
                key={key}
                role="tab"
                selected={on}
                label={name}
                onPress={() => setReason(key)}
                outerStyle={styles.half}
                style={[styles.reason, { backgroundColor: ui.c.surface, boxShadow: on ? `0 0 0 2.5px ${ui.c.accent}, 0 8px 18px rgba(240,90,40,0.18)` : look.lowShadow }]}
              >
                <T as={on ? 'chipOn' : 'chip'}>{name}</T>
              </Press>
            );
          })}
        </View>
        {ofItem ? (
          <>
            <Head>أي صنف؟</Head>
            <Panel>
              {order.items.map((line, i) => {
                const on = picked.includes(i);
                return (
                  <Press key={i} checked={on} label={line.item_name} onPress={() => setPicked(on ? picked.filter((n) => n !== i) : [...picked, i])} style={styles.item}>
                    <N size={13} color={ui.c.accentText}>{`${line.qty}×`}</N>
                    <T as="row" style={styles.grow} numberOfLines={2}>
                      {line.item_name}
                    </T>
                    <View style={[styles.check, on ? { backgroundColor: ui.c.accent } : { borderWidth: 2, borderColor: ui.c.line }]}>{on ? <LineIcon name="check" size={15} color={ui.c.onAccent} /> : null}</View>
                  </Press>
                );
              })}
            </Panel>
          </>
        ) : null}
        <Head>{ofItem ? 'تفاصيل، إن أردت' : 'ما الذي حدث؟'}</Head>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={400}
          accessibilityLabel="ما الذي حدث"
          placeholder="اكتب هنا"
          placeholderTextColor={ui.c.muted}
          cursorColor={ui.c.accent}
          style={[styles.note, { color: ui.c.text, backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}
        />
        <View style={styles.photos}>
          {photos.map((photo, i) => (
            <Press key={photo.uri} label={`احذف الصورة ${i + 1}`} onPress={() => setPhotos(photos.filter((held) => held !== photo))}>
              <Image source={{ uri: photo.uri }} style={styles.photo} accessible={false} />
              <View style={[styles.drop, { backgroundColor: ui.c.text }]}>
                <LineIcon name="close" size={13} color={ui.c.ground} />
              </View>
            </Press>
          ))}
          {photos.length < PHOTOS ? (
            <Press label="أضف صورة" disabled={adding} onPress={add} style={[styles.add, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
              <Mark name="camera" size={21} color={needsPhoto && photos.length === 0 ? ui.c.accentText : ui.c.text} />
              <T as="chip">{needsPhoto || photos.length > 0 ? 'أضف صورة' : 'أضف صورة، إن أردت'}</T>
            </Press>
          ) : null}
        </View>
      </ScrollView>
      <CtaDock>
        <Cta label="أرسل البلاغ" onPress={send} testID="report-send" />
      </CtaDock>
    </View>
  );
}

/** ما صار للبلاغ — في شاشة الطلب: ما كتبه، وقرارُ المشرف بكلماته، وما عاد إلى محفظته */
export function ReportCard({ order }: { order: Order }) {
  const ui = useUi();
  const nav = useNav();
  const report = order.report;
  if (report === null)
    return order.can_report ? <Line alone icon={{ line: 'help' }} title="مشكلة في الطلب؟" note="بلّغنا خلال 24 ساعة من وصوله" onPress={() => nav.open({ name: 'report', order })} /> : null;
  const back = !isZero(report.refund_amount);
  const title = report.decision === null ? 'بلاغك قيد المراجعة' : back ? `عاد إليك ${ltr(amount(report.refund_amount))} ${sign(order.currency)}` : 'ردّ مشرف TAXO على بلاغك';
  return (
    <Panel>
      <Line
        icon={back ? { line: 'wallet' } : { mark: 'shield' }}
        title={title}
        note={report.decision === null ? 'يسمع المشرف من الطرفين، ويصلك قراره هنا' : (report.decision_note ?? undefined)}
        onPress={back ? () => nav.reset('wallet') : undefined}
      />
      <View style={styles.mine}>
        <T as="small" color={ui.c.muted}>
          {[report.reason_text, report.note].filter(Boolean).join(': ')}
        </T>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  shop: { paddingStart: 7, paddingEnd: 22 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 16, paddingBottom: DOCK },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  half: { flexBasis: '47%', flexGrow: 1 },
  reason: { minHeight: 54, borderRadius: 27, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  item: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 4 },
  check: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  note: { minHeight: 92, borderRadius: 26, paddingHorizontal: 18, paddingVertical: 13, fontFamily: fonts.medium, fontSize: 15, lineHeight: 24, textAlign: 'right', textAlignVertical: 'top' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 14 },
  photo: { width: 74, height: 74, borderRadius: 22 },
  drop: { position: 'absolute', top: -5, end: -5, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  add: { minHeight: 54, borderRadius: 27, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 9 },
  mine: { paddingVertical: 10, paddingHorizontal: 4 },
});
